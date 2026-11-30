param([Parameter(Mandatory)][ValidateSet('NEW_UNSAVED_INITIAL_SAVEAS')][string]$Mode,
 [Parameter(Mandatory)][int]$OwnedPid,[Parameter(Mandatory)][string]$ExpectedExe,
 [Parameter(Mandatory)][string]$Target,[Parameter(Mandatory)][string]$ExpectedName,
 [Parameter(Mandatory)][long]$DeadlineMs,[Parameter(Mandatory)][string]$ReportPath)
$ErrorActionPreference='Stop'
if($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted'){throw 'Disposable own CI host only'}
function Check-Time {if([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -ge $DeadlineMs){throw 'Absolute interaction budget expired'}}
Check-Time
if(Test-Path -LiteralPath $Target){throw 'Initial new output must not exist'}
if([IO.Path]::GetFileName($Target) -cne $ExpectedName){throw 'New output name mismatch'}
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class C2NewSaveNative {
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
}
'@
$report=@{mode=$Mode;ownedPid=$OwnedPid;status='failed';startedAt=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()}
$report.focusChecks=@()
function Assert-OwnedFieldFocus([string]$Phase,[bool]$RequireTypedPath=$false){
 Check-Time
 $owned=Get-Process -Id $OwnedPid
 if([IO.Path]::GetFullPath($owned.Path) -ine [IO.Path]::GetFullPath($ExpectedExe)){throw 'Owned executable changed'}
 [uint32]$foregroundPid=0;$foreground=[C2NewSaveNative]::GetForegroundWindow();$null=[C2NewSaveNative]::GetWindowThreadProcessId($foreground,[ref]$foregroundPid)
 [uint32]$dialogPid=0;$null=[C2NewSaveNative]::GetWindowThreadProcessId([IntPtr]::new($dialog.Current.NativeWindowHandle),[ref]$dialogPid)
 if($foregroundPid -ne $OwnedPid -or $dialogPid -ne $OwnedPid -or $foreground.ToInt64() -ne $dialog.Current.NativeWindowHandle -or $dialog.Current.ProcessId -ne $OwnedPid -or $field.Current.ProcessId -ne $OwnedPid -or $field.Current.AutomationId -ne '1001' -or !$field.Current.HasKeyboardFocus){throw 'Owned native filename/foreground focus lost before '+$Phase}
 if($RequireTypedPath -and $value.Current.Value -cne $Target){throw 'Native target changed before Save'}
 $report.focusChecks+=@{phase=$Phase;at=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();foregroundPid=$foregroundPid;dialogPid=$dialogPid;fieldPid=$field.Current.ProcessId;fieldId=$field.Current.AutomationId;hasKeyboardFocus=$true}
}

try {
 $process=Get-Process -Id $OwnedPid
 if([IO.Path]::GetFullPath($process.Path) -ine [IO.Path]::GetFullPath($ExpectedExe)){throw 'Wrong owned executable'}
 $end=[Math]::Min($DeadlineMs,[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()+15000)
 $dialog=$null
 while(!$dialog -and [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -lt $end){
  Check-Time
  $top=[Windows.Automation.AutomationElement]::RootElement.FindAll([Windows.Automation.TreeScope]::Children,[Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::ProcessIdProperty,$OwnedPid))
  $found=@($top|Where-Object {$_.Current.ProcessId -eq $OwnedPid -and $_.Current.ClassName -eq '#32770'})
  if($found.Count -gt 1){throw 'Multiple owned native dialogs'}
  if($found.Count -eq 1){$dialog=$found[0]}else{Start-Sleep -Milliseconds 100}
 }
 if(!$dialog -or $dialog.Current.Name -notmatch '^(Save as|Save As|Opslaan als)$'){throw 'Expected owned initial Save dialog not exposed'}
 $fields=$dialog.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.Condition]::TrueCondition)
 $names=@($fields|Where-Object {$_.Current.ProcessId -eq $OwnedPid -and $_.Current.AutomationId -eq '1001' -and $_.Current.ControlType -eq [Windows.Automation.ControlType]::Edit})
 if($names.Count -ne 1){throw 'Unique owned native filename field unavailable'}
 $field=$names[0];$value=$field.GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern)
 $before=$value.Current.Value
 if($before -cne $ExpectedName -and $before -cne [IO.Path]::GetFileNameWithoutExtension($ExpectedName)){throw 'Initial Save filename does not match explicit new document'}
 $field.SetFocus();Check-Time
 Assert-OwnedFieldFocus 'before-select-all'
 [Windows.Forms.SendKeys]::SendWait('^a');Check-Time
 $literal=($Target.ToCharArray()|ForEach-Object{if('+^%~(){}[]'.Contains([string]$_)){'{'+$_+'}'}else{[string]$_}})-join ''
 Assert-OwnedFieldFocus 'before-physical-path-typing'
 [Windows.Forms.SendKeys]::SendWait($literal);Check-Time
 if($value.Current.Value -cne $Target){throw 'Native typed path readback mismatch'}
 $buttons=@($fields|Where-Object {$_.Current.ProcessId -eq $OwnedPid -and $_.Current.AutomationId -eq '1' -and $_.Current.Name -match '^(Save|Opslaan)$' -and $_.Current.IsEnabled})
 if($buttons.Count -ne 1){throw 'Unique owned Save action missing'}
 Check-Time
 $dialogTitle=$dialog.Current.Name
 $saveAction=$buttons[0].GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern)
 if($buttons[0].Current.ProcessId -ne $OwnedPid -or !$buttons[0].Current.IsEnabled){throw 'Native Save ownership or enabled state changed'}
 Assert-OwnedFieldFocus 'before-native-save' $true
 $saveAction.Invoke()
 $report.status='passed';$report.dialogTitle=$dialogTitle;$report.filenameBefore=$before;$report.pathReadbackMatches=$true;$report.physicalTyping=$true;$report.nativeSaveInvoked=$true
} catch {$report.error=$_.Exception.Message;throw}
finally {$report.finishedAt=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();$report|ConvertTo-Json -Depth 5|Set-Content -LiteralPath $ReportPath -Encoding utf8}
