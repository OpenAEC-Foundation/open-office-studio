param([string]$RequestPath,[string]$OutputDirectory)
$ErrorActionPreference='Stop'
$request=Get-Content -Raw -LiteralPath $RequestPath | ConvertFrom-Json
if ($request.enabled -ne $true -or $request.mode -ne 'derive-import-library-only' -or $env:OOS_381_INPUT_NONCE -ne $request.nonce) { throw 'DISABLED/nonce/mode' }
$lib=(Get-Item -LiteralPath $request.libToolPath).FullName
if ((Get-FileHash -Algorithm SHA256 -LiteralPath $lib).Hash.ToLower() -ne 'fde148a275981855689c45f932dda56b10dc9289a0290826a0fb93478da34929') { throw 'LIB bytes' }
$seconds=$request.toolDeadlineEpoch-[DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
if ($seconds -le 0) { throw 'Tool deadline' }
$info=[Diagnostics.ProcessStartInfo]::new();$info.FileName=$lib;$info.WorkingDirectory=$OutputDirectory
$info.UseShellExecute=$false;$info.CreateNoWindow=$true;$info.RedirectStandardOutput=$true;$info.RedirectStandardError=$true
foreach ($argument in @('/NOLOGO','/MACHINE:X64',('/DEF:'+(Join-Path $OutputDirectory 'revenge.def')),('/OUT:'+(Join-Path $OutputDirectory 'revenge.lib')))) { $info.ArgumentList.Add($argument) }
$process=[Diagnostics.Process]::new();$process.StartInfo=$info
$started=$false
try {
    [void]$process.Start();$started=$true;$stdout=$process.StandardOutput.ReadToEndAsync();$stderr=$process.StandardError.ReadToEndAsync()
    if (-not $process.WaitForExit([int]($seconds*1000))) { $process.Kill($true);$process.WaitForExit();throw 'Own LIB tree timed out; no retry' }
    [IO.File]::WriteAllText((Join-Path $OutputDirectory 'lib.stdout'),$stdout.GetAwaiter().GetResult())
    [IO.File]::WriteAllText((Join-Path $OutputDirectory 'lib.stderr'),$stderr.GetAwaiter().GetResult())
    exit $process.ExitCode
} finally {
    if ($started -and -not $process.HasExited) { $process.Kill($true);$process.WaitForExit() }
    $process.Dispose()
}
