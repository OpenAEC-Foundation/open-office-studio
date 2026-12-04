param([Parameter(Mandatory)][string]$Nonce,[Parameter(Mandatory)][string]$OutputRoot,[Parameter(Mandatory)][string]$ReportPath,[Parameter(Mandatory)][long]$DeadlineMs,[ValidateSet('RAW_OLD_OPAQUE_V1','CANONICAL_AND_ORIGINAL_OPAQUE_HARD_V2')][string]$DpiRestorationContract='RAW_OLD_OPAQUE_V1',[int]$ExpectedParentPid=0)
$ErrorActionPreference='Stop';Set-StrictMode -Version Latest
if($DpiRestorationContract -cnotin @('RAW_OLD_OPAQUE_V1','CANONICAL_AND_ORIGINAL_OPAQUE_HARD_V2')){throw 'Unknown case-sensitive DPI contract'}
if($env:GITHUB_ACTIONS -cne 'true' -or $env:RUNNER_ENVIRONMENT -cne 'github-hosted' -or $env:OOS_SAVEAS496_NONCE -cne $Nonce -or $Nonce -notmatch '^[a-f0-9]{32}$'){throw 'No-input DPI entry disabled outside explicitly allocated own host'}
$start=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();if($DeadlineMs -le $start -or $DeadlineMs -gt $start+5000){throw 'No-input probe requires remaining absolute <=5sec deadline'}
if([IntPtr]::Size -ne 8 -or $PSVersionTable.PSEdition -cne 'Desktop'){throw 'Same x64 powershell.exe/.NET Framework context required'}
$OutputRoot=[IO.Path]::GetFullPath($OutputRoot);$ReportPath=[IO.Path]::GetFullPath($ReportPath)
if(!$ReportPath.StartsWith($OutputRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase) -or !(Test-Path -LiteralPath $OutputRoot -PathType Container) -or (Test-Path -LiteralPath $ReportPath)){throw 'Only absent own output report allowed'}
. "$PSScriptRoot/dpi-policy.ps1"
$r=@{status='running';passed=$false;noInput=$true;scope='DPI_BASELINE_ONLY_NOT_POST_SAVE';started=$start;deadline=$DeadlineMs;assemblyOrder=@();primaryError=$null;cleanupErrors=@()};$scope=$null;$primary=$null;$cleanup=@()
$canonicalMode=$DpiRestorationContract -ceq 'CANONICAL_AND_ORIGINAL_OPAQUE_HARD_V2';$anchor=$null;$canonicalSetupReady=$false
function Persist-Dpi496 {$r|ConvertTo-Json -Depth 30|Set-Content -LiteralPath $ReportPath -Encoding utf8}
function Check-Dpi496 {if([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -ge $DeadlineMs){throw 'Absolute no-input DPI probe deadline'}}
try{
 Persist-Dpi496;Check-Dpi496
 # Same assembly/declaration order as native helper. Compilation only; no UIA/window/input methods called.
 foreach($assembly in @('UIAutomationClient','UIAutomationTypes','System.Windows.Forms')){Check-Dpi496;Add-Type -AssemblyName $assembly;$r.assemblyOrder+=,$assembly}
 foreach($name in @('native-saveas.ps1','win32-lane.ps1')){Check-Dpi496;$source=[IO.File]::ReadAllText((Join-Path $PSScriptRoot $name));$declarations=[regex]::Matches($source,"(?s)Add-Type @'\r?\n(.*?)\r?\n'@");if($declarations.Count -ne 1){throw 'Exactly one frozen native declaration block required'};Add-Type -TypeDefinition $declarations[0].Groups[1].Value;$r.assemblyOrder+=,$name}
 . "$PSScriptRoot/dpi-scope.ps1";$r.assemblyOrder+=,'dpi-scope.ps1';$r.host=Dpi-Host496;Persist-Dpi496;Check-Dpi496
 $r.entryProcess=[SaveAs496Dpi]::ReadProcess('entry');Persist-Dpi496;Assert-ProcessDpi496 $r.entryProcess 0 ([uint32]$PID)
 $r.frameworkIdentity=Read-FrameworkIdentity496 $DeadlineMs;Persist-Dpi496;Assert-FrameworkIdentity496 $r.frameworkIdentity;Check-Dpi496
 if($canonicalMode){. "$PSScriptRoot/canonical-dpi.ps1";$r.assemblyOrder+=,'canonical-dpi.ps1';$r.dpiRestorationContract=$DpiRestorationContract;$r.canonical=@{setupReady=$false;scopeVerified=$false};$r.helperOwnership=Read-CanonicalChild496 $ExpectedParentPid;$anchor=New-CanonicalAnchor496 'no-input-pre-initial';$r.canonical.selection=$anchor.Record;Persist-Dpi496;Assert-CanonicalSelection496 $anchor.Record;Check-Dpi496;$initialResult=Invoke-CanonicalInitial496 $anchor 'no-input-initial' ([ref]$scope);$scope=$initialResult.scope;$r.canonical.initial=$initialResult.binding}else{$scope=[SaveAs496Dpi]::CaptureSet([IntPtr](-4),'no-input-initial',0)}
 $r.initial=$scope.Record;Assert-DpiTransition496 $scope.Record;Assert-ProcessDpi496 $scope.Record.processBefore $scope.Record.nativeThreadBefore ([uint32]$PID);Assert-ProcessDpi496 $scope.Record.processAfter $scope.Record.nativeThreadBefore ([uint32]$PID)
 if($canonicalMode){Assert-CanonicalInitial496 $initialResult.binding $scope.Record $anchor.Record;$canonicalSetupReady=$true;$r.canonical.setupReady=$true};Check-Dpi496
}catch{$primary=$_;$r.primaryError=$_.Exception.ToString()}finally{
 # Restore even after an expired deadline/body error. No new thread, no retry and no alternative token.
 try{if($scope -and $scope.PreviousRaw -ne [IntPtr]::Zero){
  if($canonicalMode -and $canonicalSetupReady){$restoreResult=Invoke-CanonicalRestore496 $anchor $scope.PreviousRaw 'no-input-restore';$restored=$restoreResult.scope;$r.canonical.restore=$restoreResult.binding}else{$restored=[SaveAs496Dpi]::CaptureSet($scope.PreviousRaw,'no-input-restore',$scope.Record.nativeThreadBefore);if($canonicalMode){$r.canonical.failedSetupRawCleanupOnly=$true}}
  $r.restore=$restored.Record;$r.afterRestoreRead=[SaveAs496Dpi]::Read();$r.originalGuardEquivalent=[SaveAs496Win32]::AreDpiAwarenessContextsEqual([SaveAs496Win32]::GetThreadDpiAwarenessContext(),$scope.PreviousRaw)
  if($canonicalMode -and $canonicalSetupReady){$r.canonical.outsideCanonicalEquality=[SaveAs496CanonicalDpi]::CurrentEqualsAnchor($anchor);$r.canonical.finalRead=[SaveAs496Dpi]::Read()}
  Assert-DpiTransition496 $restored.Record $scope.Record.nativeThreadBefore;Assert-ProcessDpi496 $restored.Record.processBefore $scope.Record.nativeThreadBefore ([uint32]$PID);Assert-ProcessDpi496 $restored.Record.processAfter $scope.Record.nativeThreadBefore ([uint32]$PID);if($r.afterRestoreRead.nativeThread -ne $scope.Record.nativeThreadBefore -or !$r.originalGuardEquivalent){throw 'No-input original strict restore guard/thread failed'}
  if($canonicalMode -and $canonicalSetupReady){$f=$r.canonical.finalRead;if(!$f.current.valid){throw 'V2 final context invalid'};Assert-CanonicalRestore496 $restoreResult.binding $restored.Record $anchor.Record $canonicalSetupReady $r.originalGuardEquivalent $r.canonical.outsideCanonicalEquality $f.current.awareness $f.nativeThread;$r.canonical.scopeVerified=$true}
 }else{throw 'No valid initial returned context; baseline not established'}}catch{$cleanup+=,$_.Exception.ToString()}
 $r.cleanupErrors=$cleanup;$r.errorOrder=Resolve-DpiErrors496 $(if($primary){$primary.Exception.ToString()}else{''}) $cleanup
 if(!$primary -and !$cleanup.Count){try{if($canonicalMode -and (!$canonicalSetupReady -or !$r.canonical.scopeVerified)){throw 'Failed setup/raw cleanup cannot pass V2'};Check-Dpi496;$r.passed=$true;$r.status='PASS_DPI_BASELINE_ONLY'}catch{$primary=$_;$r.primaryError=$_.Exception.ToString();$r.errorOrder=Resolve-DpiErrors496 $r.primaryError $cleanup}}
 if(!$r.passed){$r.status='FAIL_DPI_BASELINE';$r.passed=$false};$r.finished=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
 try{Persist-Dpi496}catch{$cleanup+=,$_.Exception.ToString();$r.passed=$false;$r.status='FAIL_DPI_BASELINE';$r.cleanupErrors=$cleanup;$r.errorOrder=Resolve-DpiErrors496 $(if($primary){$primary.Exception.ToString()}else{''}) $cleanup;try{[Console]::Error.WriteLine(($r.errorOrder|ConvertTo-Json -Depth 10 -Compress))}catch{}}
}
if($primary){throw $primary};if($cleanup.Count){throw $cleanup[0]};if(!$r.passed){throw 'No-input baseline incomplete'}
