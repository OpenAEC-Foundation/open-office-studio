$ErrorActionPreference='Stop'
if($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted'){throw 'Only isolated hosted CI'}
if($env:GITHUB_RUN_ID -notmatch '^\d+$'){throw 'Run identity required'}
$root=Join-Path $env:RUNNER_TEMP ('writer435-'+$env:GITHUB_RUN_ID)
$base=[IO.Path]::GetFullPath($env:RUNNER_TEMP).TrimEnd('\')+'\'
if(-not [IO.Path]::GetFullPath($root).StartsWith($base,[StringComparison]::OrdinalIgnoreCase)){throw 'Unsafe root'}
$reportPath=Join-Path $env:GITHUB_WORKSPACE '.local/writer435-native-windows/report.json'
$forced=@()
$cleanupErrors=@()
try { if(Test-Path -LiteralPath $reportPath){
 $report=Get-Content -LiteralPath $reportPath -Raw | ConvertFrom-Json
 foreach($s in @($report.starts)){
  if(-not $s.pid){continue};$p=Get-Process -Id $s.pid -ErrorAction SilentlyContinue
  if($null -eq $p){continue}
  if(-not $s.identity.birth -or $p.Path -cne $s.identity.path -or $p.StartTime.ToUniversalTime().ToString('o') -cne $s.identity.birth){throw 'Refuse cleanup without exact path/birth identity'}
  & "$env:SystemRoot\System32\taskkill.exe" /PID $s.pid /T /F | Out-Null
  if($LASTEXITCODE -ne 0){throw 'Owned cleanup failed'};$forced+= $s.pid
 }
} } catch { $cleanupErrors+= $_.Exception.Message }
$state=Join-Path $root 'policy.json'
try { if(Test-Path -LiteralPath $state){& ./qa/writer435-native-windows/restore-policy.ps1 -StateFile $state} } catch { $cleanupErrors+= $_.Exception.Message }
$out=Join-Path $env:GITHUB_WORKSPACE '.local/writer435-native-windows'
if(Test-Path -LiteralPath $out){@{finishedAt=[DateTime]::UtcNow.ToString('o');forcedPids=$forced;errors=$cleanupErrors;policyRestoreCompleted=($cleanupErrors.Count -eq 0)} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $out 'parent-cleanup.json') -Encoding utf8}
if($forced.Count){throw 'Run required parent forced cleanup; not a normal-lifecycle PASS'}
if($cleanupErrors.Count){throw ($cleanupErrors -join '; ')}
