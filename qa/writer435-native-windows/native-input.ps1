param([Parameter(Mandatory)][ValidateSet('prepare','preflight','canonical')][string]$Phase,[Parameter(Mandatory)][int]$AppPid,[Parameter(Mandatory)][string]$ExpectedPath,[Parameter(Mandatory)][string]$ExpectedBirth,[Parameter(Mandatory)][string]$Receipt,[long]$ExpectedHwnd=0)
$ErrorActionPreference='Stop'
if($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_REPOSITORY -ne 'OpenAEC-Foundation/open-office-studio' -or $env:GITHUB_EVENT_NAME -ne 'workflow_dispatch' -or $env:GITHUB_ACTOR -ne 'jungle-diff' -or $env:GITHUB_RUN_ATTEMPT -ne '1' -or $env:CONFIRM435 -ne 'RUN435' -or $env:GITHUB_REF -ne 'refs/heads/codex/writer435-native-ci-20261218' -or $env:QA_COMMIT -ne $env:GITHUB_SHA -or $env:REQUEST_NONCE -notmatch '^[a-f0-9]{64}$'){throw 'Only exact hosted manual allocation'}
if($env:GITHUB_RUN_ID -notmatch '^\d+$'){throw 'Run identity required'}
$stop=[long]$env:OOS435_DEADLINE
if($stop -le [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -or $stop -gt [DateTimeOffset]::Parse('2026-12-18T14:00:00Z').ToUnixTimeMilliseconds()){throw 'Outside absolute work clock'}
$ownRoot=Join-Path $env:RUNNER_TEMP ('writer435-'+$env:GITHUB_RUN_ID)
$required=[IO.Path]::GetFullPath((Join-Path $ownRoot 'installed/open-office-studio.exe'))
if(-not $required.Equals([IO.Path]::GetFullPath($ExpectedPath),[StringComparison]::OrdinalIgnoreCase)){throw 'Only the owned installed executable'}
$out=[IO.Path]::GetFullPath((Join-Path $env:GITHUB_WORKSPACE '.local/writer435-native-windows')).TrimEnd('\')+'\'
if(-not [IO.Path]::GetFullPath($Receipt).StartsWith($out,[StringComparison]::OrdinalIgnoreCase) -or [IO.Path]::GetFileName($Receipt) -notmatch '^native-\d+-\d+-(prepare|preflight|canonical)\.json$'){throw 'Only an owned fixture receipt path'}
if(Test-Path -LiteralPath $Receipt){throw 'Never overwrite input receipt'}
function Identity {
 $p=Get-Process -Id $AppPid -ErrorAction Stop
 if(-not $p.Path.Equals($required,[StringComparison]::OrdinalIgnoreCase) -or $p.StartTime.ToUniversalTime().ToString('o') -cne $ExpectedBirth){throw 'Actual PID/path/birth mismatch'}
 return @{pid=$AppPid;path=$p.Path;birth=$p.StartTime.ToUniversalTime().ToString('o')}
}
$r=@{phase=$Phase;startedAt=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();beforeIdentity=(Identity);status='running';softwareGenerated=$true;physicalHID=$false}
try {
 Add-Type -Path "$PSScriptRoot/native-input.cs"
 if($stop -le [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()){throw 'Work clock exhausted before native action'}
 $r.beforeActionIdentity=Identity
 $r.observationBefore=[Native435.Driver]::Observe($AppPid)
 $r.pressedKeysBefore=@([Native435.Driver]::Pressed())
 if($r.pressedKeysBefore.Count){throw 'Unexpected pressed input before action'}
 if($ExpectedHwnd -gt 0 -and $r.observationBefore.hwnd -ne $ExpectedHwnd){throw 'Previously qualified HWND changed before action'}
 if($Phase -eq 'prepare'){
  $before=$r.observationBefore
  [Native435.Driver]::CheckWindow($before,$ExpectedHwnd,$false)
  $target=[long]$before.hwnd
  $prep=@{before=$before; focusRequested=$false; apartment=[Threading.Thread]::CurrentThread.GetApartmentState().ToString()}
  $r.preparation=$prep
  if($prep.apartment -ne 'MTA'){throw 'UI Automation requires the dedicated MTA process'}
  try {
   if($before.foreground -ne $target){
    Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
    $element=[System.Windows.Automation.AutomationElement]::FromHandle([IntPtr]$target)
    $info=$element.Current
    $prep.provider=@{pid=$info.ProcessId;hwnd=$info.NativeWindowHandle;className=$info.ClassName;framework=$info.FrameworkId;focusable=$info.IsKeyboardFocusable}
    [Native435.Driver]::CheckProvider($AppPid,$target,$prep.provider.pid,$prep.provider.hwnd)
    $prep.requestIdentity=Identity
    [Native435.Driver]::CheckWindow([Native435.Driver]::Observe($AppPid),$target,$false)
    if([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -ge $stop){throw 'Deadline before focus request'}
    $prep.focusRequested=$true
    $element.SetFocus()
    $prep.returned=$true
   }
  } catch {
   $prep.exceptionHResult=$_.Exception.GetBaseException().HResult
   throw
  } finally {
   $prep.after=[Native435.Driver]::Observe($AppPid)
   $prep.postIdentity=Identity
  }
  [Native435.Driver]::CheckWindow($prep.after,$target,$true)
 }
 else {
  if($ExpectedHwnd -le 0){throw 'Previously qualified HWND required'}
  $r.delivery=[Native435.Driver]::SendFixed($AppPid,$ExpectedHwnd,$Phase)
  if($r.delivery.inserted -ne $r.delivery.requested){throw 'Short SendInput count; no replay'}
  $a=$r.delivery.after
  if($a.qualifiedTargets.Length -ne 1 -or $a.hwnd -ne $ExpectedHwnd -or $a.foreground -ne $ExpectedHwnd -or $a.foregroundPid -ne $AppPid -or -not $a.guiInfoRead -or $a.focusedRoot -ne $ExpectedHwnd){throw 'Native identity/focus changed during input'}
 }
 $r.afterIdentity=Identity;$r.status='passed'
} catch { $r.status='failed';$r.error=$_.Exception.Message;throw }
finally { $r.finishedAt=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();$r | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $Receipt -Encoding utf8 }
