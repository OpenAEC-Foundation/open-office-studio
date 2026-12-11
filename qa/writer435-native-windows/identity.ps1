param([Parameter(Mandatory)][string]$File,[int]$AppPid=0)
$ErrorActionPreference='Stop'
if($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted'){throw 'Only isolated hosted CI'}
$root=[IO.Path]::GetFullPath($env:OOS435_ROOT).TrimEnd('\')+'\'
$full=[IO.Path]::GetFullPath($File)
if(-not $full.StartsWith($root,[StringComparison]::OrdinalIgnoreCase)){throw 'Not an owned test path'}
$item=Get-Item -LiteralPath $full
$r=@{path=$item.FullName;bytes=$item.Length;sha256=(Get-FileHash -LiteralPath $full -Algorithm SHA256).Hash.ToLowerInvariant();signature=(Get-AuthenticodeSignature -LiteralPath $full).Status.ToString();version=$item.VersionInfo.FileVersion}
if($AppPid -gt 0){$p=Get-Process -Id $AppPid -ErrorAction Stop;if(-not $p.Path.Equals($full,[StringComparison]::OrdinalIgnoreCase)){throw 'Spawned process image differs'};$r.pid=$p.Id;$r.birth=$p.StartTime.ToUniversalTime().ToString('o')}
$r | ConvertTo-Json -Compress
