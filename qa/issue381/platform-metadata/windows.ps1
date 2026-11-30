param([Parameter(Mandatory=$true)][string]$RequestPath,
      [Parameter(Mandatory=$true)][string]$OutputDirectory)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$request = Get-Content -Raw -LiteralPath $RequestPath | ConvertFrom-Json
if ($request.enabled -ne $true -or $request.target -ne 'win32-x64') { throw 'DISABLED/wrong target' }
if ($env:OOS_381_METADATA_NONCE -ne $request.nonce) { throw 'nonce mismatch' }
$gate = Get-Content -Raw -LiteralPath (Join-Path $OutputDirectory 'gate.json') | ConvertFrom-Json
if ((Get-FileHash -Algorithm SHA256 -LiteralPath $RequestPath).Hash.ToLower() -ne $gate.requestSha256) { throw 'gate/request mismatch' }
$report = [ordered]@{ scope='READ_ONLY_METADATA_NOT_ABI_OR_NATIVE_ACCEPTANCE'; commands=@(); files=@(); sources=@(); gaps=@(); cleanup=[ordered]@{} }
function Record-File([string]$Path) {
    $item = Get-Item -LiteralPath $Path
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Unqualified file symlink: $Path" }
    $signature = Get-AuthenticodeSignature -LiteralPath $item.FullName
    return [ordered]@{path=$item.FullName;bytes=$item.Length;sha256=(Get-FileHash -Algorithm SHA256 -LiteralPath $Path).Hash.ToLower();
        fileVersion=$item.VersionInfo.FileVersion;signatureStatus=[string]$signature.Status;
        signerThumbprint=if($signature.SignerCertificate){$signature.SignerCertificate.Thumbprint}else{$null}}
}
function Invoke-Metadata([string]$Label, [string]$Executable, [string[]]$Arguments) {
    $seconds = [Math]::Min(180, $request.metadataDeadlineEpoch - [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() - 60)
    if ($seconds -le 0) { throw 'Metadata deadline reached' }
    $info = [Diagnostics.ProcessStartInfo]::new()
    $info.FileName=$Executable; $info.UseShellExecute=$false; $info.CreateNoWindow=$true
    $info.RedirectStandardOutput=$true; $info.RedirectStandardError=$true
    foreach ($argument in $Arguments) { $info.ArgumentList.Add($argument) }
    $process = [Diagnostics.Process]::new(); $process.StartInfo=$info
    try {
        [void]$process.Start()
        $stdout=$process.StandardOutput.ReadToEndAsync(); $stderr=$process.StandardError.ReadToEndAsync()
        if (-not $process.WaitForExit([int]($seconds*1000))) { $process.Kill($true); $process.WaitForExit(); throw "$Label timed out" }
        [IO.File]::WriteAllText((Join-Path $OutputDirectory "$Label.stdout"), $stdout.GetAwaiter().GetResult())
        [IO.File]::WriteAllText((Join-Path $OutputDirectory "$Label.stderr"), $stderr.GetAwaiter().GetResult())
        $report.commands += [ordered]@{label=$Label;executable=$Executable;arguments=$Arguments;returncode=$process.ExitCode}
        if ($process.ExitCode -ne 0) { throw "$Label failed: $($process.ExitCode)" }
    } finally { $process.Dispose() }
}
$installer=$null; $database=$null; $view=$null
try {
    $archive = Get-Item -LiteralPath $request.archivePath
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $archive.FullName).Hash.ToLower() -ne $request.archiveSha256) { throw 'MSI hash mismatch' }
    $installer = New-Object -ComObject WindowsInstaller.Installer
    $database = $installer.OpenDatabase($archive.FullName, 0)
    $view = $database.OpenView('SELECT File, FileName, FileSize, Version FROM File')
    $view.Execute(); $rows=@()
    while ($row = $view.Fetch()) {
        try {
            $name=$row.StringData(2)
            if ($name -match '(^|\|)(wps|revenge)\.dll$') {
                $rows += [ordered]@{fileId=$row.StringData(1);fileName=$name;bytes=$row.IntegerData(3);version=$row.StringData(4)}
            }
        } finally { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($row) }
    }
    if ($rows.Count -ne 2) { throw 'Expected exactly two selected MSI File rows' }
    $report.msiFileRows=$rows
    $vswhere=Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio/Installer/vswhere.exe'
    if (Test-Path -LiteralPath $vswhere -PathType Leaf) {
        $report.files += Record-File $vswhere
        Invoke-Metadata 'vswhere' $vswhere @('-latest','-products','*','-requires','Microsoft.VisualStudio.Component.VC.Tools.x86.x64','-format','json')
        $instances=@(Get-Content -Raw -LiteralPath (Join-Path $OutputDirectory 'vswhere.stdout') | ConvertFrom-Json)
        if ($instances.Count -ne 1) { throw 'No unique selected installed MSVC instance' }
        $vc=Join-Path $instances[0].installationPath 'VC/Tools/MSVC'
        $versions=@(Get-ChildItem -LiteralPath $vc -Directory | Where-Object { $_.Name -match '^\d+\.\d+\.\d+$' } | Sort-Object { [version]$_.Name } -Descending)
        if ($versions.Count -eq 0) { throw 'No installed MSVC toolset' }
        foreach ($name in @('cl.exe','link.exe','lib.exe','c1xx.dll','c2.dll')) {
            $report.files += Record-File (Join-Path $versions[0].FullName "bin/Hostx64/x64/$name")
        }
        $report.selectedToolset=$versions[0].Name
        # FileVersionInfo/hash only: no cl/link/lib invocation or object generation.
    } else { $report.gaps += 'Installed vswhere/MSVC metadata unavailable' }
    $sdkRoot=(Get-ItemProperty -LiteralPath 'HKLM:/SOFTWARE/Microsoft/Windows Kits/Installed Roots' -ErrorAction SilentlyContinue).KitsRoot10
    if ($sdkRoot) {
        $sdks=@(Get-ChildItem -LiteralPath (Join-Path $sdkRoot 'Include') -Directory | Where-Object { $_.Name -match '^10\.0\.\d+\.0$' } | Sort-Object { [version]$_.Name } -Descending)
        if ($sdks.Count -eq 0) { throw 'No installed Windows SDK headers' }
        $sdk=$sdks[0].Name; $report.selectedSdk=$sdk
        foreach ($relative in @("Include/$sdk/um/Windows.h","Include/$sdk/shared/sdkddkver.h","Include/$sdk/ucrt/corecrt.h","Lib/$sdk/um/x64/kernel32.lib","Lib/$sdk/ucrt/x64/ucrt.lib")) {
            $report.files += Record-File (Join-Path $sdkRoot $relative)
        }
    } else { $report.gaps += 'Windows SDK Installed Roots metadata unavailable' }
    foreach ($entry in $request.sourceWitness.files) {
        $record=Record-File $entry.path
        if ($record.sha256 -ne $entry.sha256) { throw 'LO wrapper/source hash mismatch' }
        if ($record.bytes -gt 2MB -or $report.sources.Count -ge 8) { throw 'Source metadata sample bound exceeded' }
        $sample=Join-Path $OutputDirectory "source-$($report.sources.Count).bin"
        Copy-Item -LiteralPath $entry.path -Destination $sample
        if ((Get-FileHash -Algorithm SHA256 -LiteralPath $sample).Hash.ToLower() -ne $record.sha256) { throw 'Source sample copy mismatch' }
        $record.retainedSample=[IO.Path]::GetFileName($sample)
        $record.upstreamPath=$entry.upstreamPath; $report.sources += $record
    }
    if ($request.sourceWitness.files.Count -eq 0) { $report.gaps += 'Pinned LO WNT wrapper/compiler flag inputs not supplied' }
    foreach ($entry in $request.importLibraryPaths) {
        $record=Record-File $entry.path
        if ($record.sha256 -ne $entry.sha256) { throw 'Import library hash mismatch' }
        if ($record.bytes -gt 16MB -or $request.importLibraryPaths.Count -gt 2) { throw 'Import library sample bound exceeded' }
        $sample=Join-Path $OutputDirectory "import-$($report.files.Count).lib"
        Copy-Item -LiteralPath $entry.path -Destination $sample
        if ((Get-FileHash -Algorithm SHA256 -LiteralPath $sample).Hash.ToLower() -ne $record.sha256) { throw 'Import library sample copy mismatch' }
        $record.retainedSample=[IO.Path]::GetFileName($sample)
        $report.files += $record
    }
    if ($request.importLibraryPaths.Count -eq 0) { $report.gaps += 'Paired librevenge import library not supplied; no synthetic import library created' }
    if (-not $request.lessMsiDirectory) { throw 'CACHE_MISS: pinned lessmsi unavailable; no download' }
    $toolRoot=(Get-Item -LiteralPath $request.lessMsiDirectory).FullName
    $toolFiles=@(Get-ChildItem -LiteralPath $toolRoot -File -Recurse)
    $pins=$request.lessMsiFilesSha256
    if ($toolFiles.Count -ne @($pins.PSObject.Properties).Count -or $toolFiles.Count -eq 0) { throw 'lessmsi complete input inventory mismatch' }
    foreach ($file in $toolFiles) {
        $relative=[IO.Path]::GetRelativePath($toolRoot,$file.FullName).Replace('\','/')
        $expected=$pins.PSObject.Properties[$relative]
        if (-not $expected -or (Record-File $file.FullName).sha256 -ne $expected.Value) { throw "Unpinned lessmsi input: $relative" }
    }
    foreach ($name in @('wps.dll','revenge.dll')) {
        $destination=Join-Path $OutputDirectory "msi-$name"
        if (Test-Path -LiteralPath $destination) { throw 'Extraction destination exists' }
        [void](New-Item -ItemType Directory -Path $destination)
        # Exactly one filename filter per process, never a whole-runtime extraction request.
        Invoke-Metadata "extract-$name" (Join-Path $toolRoot 'lessmsi.exe') @('x',$archive.FullName,($destination+[IO.Path]::DirectorySeparatorChar),$name)
        $members=@(Get-ChildItem -LiteralPath $destination -File -Recurse)
        if ($members.Count -ne 1 -or $members[0].Name -ne $name) { throw 'Extractor selection was not exact; no retry/normalization' }
        $record=Record-File $members[0].FullName
        $expectedHash=if($name -eq 'wps.dll'){'c3603249b805dc8476d4a233adccd1bcf944d6bbd242fb8ee862e08dbb28acd4'}else{'1dde32bfcba3223295a71e337b86d649dfd2fb30e7a917cbb400e8314e973b83'}
        if ($record.sha256 -ne $expectedHash) { throw 'Selected original MSI member differs from retained byte observation' }
        $expectedRow=@($rows | Where-Object { $_.fileName -match "(^|\|)$([regex]::Escape($name))$" })
        if ($expectedRow.Count -ne 1 -or $record.bytes -ne $expectedRow[0].bytes) { throw 'MSI member size mismatch' }
        $report.files += $record
    }
    $report.status=if($report.gaps.Count){'METADATA_WITH_GAPS'}else{'METADATA_COLLECTED'}
} catch {
    $report.status='INPUT_OR_METADATA_FAILURE'; $report.error=$_.Exception.Message
} finally {
    if ($null -ne $view) { $view.Close(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($view) }
    if ($null -ne $database) { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($database) }
    if ($null -ne $installer) { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($installer) }
    $report.cleanup.msiComReleased=$true
    $report.cleanup.noApplicationOrCaptureStarted=$true
    $report | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath (Join-Path $OutputDirectory 'report.json') -Encoding utf8
}
if ($report.status -ne 'METADATA_COLLECTED') { exit 2 }
