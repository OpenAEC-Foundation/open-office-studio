param([Parameter(Mandatory)][ValidateSet('NEW_UNSAVED_INITIAL_SAVEAS')][string]$Mode,
 [Parameter(Mandatory)][int]$OwnedPid,[Parameter(Mandatory)][string]$ExpectedExe,
 [Parameter(Mandatory)][string]$Target,[Parameter(Mandatory)][string]$ExpectedName,
 [Parameter(Mandatory)][long]$DeadlineMs,[Parameter(Mandatory)][string]$ReportPath)
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'windows-c2-save-discovery-policy-20261130.ps1')
if($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted'){throw 'Disposable own CI host only'}
function Check-Time {if([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -ge $DeadlineMs){throw 'Absolute interaction budget expired'}}
Check-Time
if(Test-Path -LiteralPath $Target){throw 'Initial new output must not exist'}
if([IO.Path]::GetFileName($Target) -cne $ExpectedName){throw 'New output name mismatch'}
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @'
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class C2NewSaveNative {
 public delegate bool EnumWindowsProc(IntPtr hwnd, IntPtr lParam);
 [DllImport("user32.dll", SetLastError=true)] static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd, StringBuilder value, int count);
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd, StringBuilder value, int count);
 [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hwnd);
 [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr hwnd,uint command);
 public static long[] OwnedWindows(uint ownedPid) { var result=new List<long>(); bool success=EnumWindows((hwnd,unused)=>{ uint pid; GetWindowThreadProcessId(hwnd,out pid); if(pid==ownedPid)result.Add(hwnd.ToInt64()); return true; },IntPtr.Zero); if(!success)throw new InvalidOperationException("ENUMWINDOWS_FAILED:"+Marshal.GetLastWin32Error()); return result.ToArray(); }
 public static string Title(IntPtr hwnd) { var value=new StringBuilder(1024);GetWindowText(hwnd,value,value.Capacity);return value.ToString(); }
 public static string Class(IntPtr hwnd) { var value=new StringBuilder(256);GetClassName(hwnd,value,value.Capacity);return value.ToString(); }
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
}
'@
$report=@{mode=$Mode;ownedPid=$OwnedPid;status='failed';startedAt=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()}
$report.focusChecks=@()
$report.discovery=@{status='NOT_STARTED';audits=@();physicalInputAllowed=$false}
function Save-AuditReport { $report|ConvertTo-Json -Depth 16|Set-Content -LiteralPath $ReportPath -Encoding utf8 }
function Get-OwnedWindowAudit {
 Check-Time
 $foreground=[C2NewSaveNative]::GetForegroundWindow();[uint32]$foregroundPid=0;$null=[C2NewSaveNative]::GetWindowThreadProcessId($foreground,[ref]$foregroundPid)
 $windows=@()
 foreach($handle in [C2NewSaveNative]::OwnedWindows([uint32]$OwnedPid)){
  $window=[IntPtr]::new($handle);[uint32]$windowPid=0;$null=[C2NewSaveNative]::GetWindowThreadProcessId($window,[ref]$windowPid)
  $chain=@();$seen=@{};$owner=[C2NewSaveNative]::GetWindow($window,4)
  while($owner -ne [IntPtr]::Zero){
   Check-Time
   $ownerHandle=$owner.ToInt64();if($seen.ContainsKey($ownerHandle) -or $chain.Count -ge 16){throw 'OWNER_CHAIN_CYCLE_OR_OVERFLOW'};$seen[$ownerHandle]=$true
   [uint32]$ownerPid=0;$null=[C2NewSaveNative]::GetWindowThreadProcessId($owner,[ref]$ownerPid)
   $chain+=@{hwnd=$ownerHandle;pid=$ownerPid};$owner=[C2NewSaveNative]::GetWindow($owner,4)
  }
  $item=@{hwnd=$handle;pid=$windowPid;class=[C2NewSaveNative]::Class($window);title=[C2NewSaveNative]::Title($window);visible=[C2NewSaveNative]::IsWindowVisible($window);ownerChain=$chain;uia=@{status='PENDING'}}
  # Preserve Win32 identity before UIA; never type from Win32 identity alone.
  $report.discovery.currentWin32Window=$item;Save-AuditReport
  try {
   $element=[Windows.Automation.AutomationElement]::FromHandle($window)
   $item.uia=@{pid=$element.Current.ProcessId;hwnd=$element.Current.NativeWindowHandle;class=$element.Current.ClassName;name=$element.Current.Name;offscreen=$element.Current.IsOffscreen;enabled=$element.Current.IsEnabled;focus=$element.Current.HasKeyboardFocus;controlType=$element.Current.ControlType.ProgrammaticName}
  }catch{$item.uia=@{error=$_.Exception.Message}}
  $windows+=$item
 }
 return @{at=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();foreground=@{hwnd=$foreground.ToInt64();pid=$foregroundPid};windows=$windows}
}
function Assert-OwnedFieldFocus([string]$Phase,[bool]$RequireTypedPath=$false){
 Check-Time
 $owned=Get-Process -Id $OwnedPid
 if([IO.Path]::GetFullPath($owned.Path) -ine [IO.Path]::GetFullPath($ExpectedExe)){throw 'Owned executable changed'}
 [uint32]$foregroundPid=0;$foreground=[C2NewSaveNative]::GetForegroundWindow();$null=[C2NewSaveNative]::GetWindowThreadProcessId($foreground,[ref]$foregroundPid)
 [uint32]$dialogPid=0;$null=[C2NewSaveNative]::GetWindowThreadProcessId([IntPtr]::new($dialog.Current.NativeWindowHandle),[ref]$dialogPid)
 if($dialog.Current.ClassName -cne '#32770' -or $dialog.Current.Name -cne $candidate.title -or [C2NewSaveNative]::Class($foreground) -cne '#32770' -or [C2NewSaveNative]::Title($foreground) -cne $candidate.title){throw 'Owned native dialog title/class changed before '+$Phase}
 if($foregroundPid -ne $OwnedPid -or $dialogPid -ne $OwnedPid -or $foreground.ToInt64() -ne $dialog.Current.NativeWindowHandle -or $dialog.Current.ProcessId -ne $OwnedPid -or $field.Current.ProcessId -ne $OwnedPid -or $field.Current.AutomationId -ne '1001' -or !$field.Current.HasKeyboardFocus){throw 'Owned native filename/foreground focus lost before '+$Phase}
 if($RequireTypedPath -and $value.Current.Value -cne $Target){throw 'Native target changed before Save'}
 $report.focusChecks+=@{phase=$Phase;at=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();foregroundPid=$foregroundPid;dialogPid=$dialogPid;fieldPid=$field.Current.ProcessId;fieldId=$field.Current.AutomationId;hasKeyboardFocus=$true}
}

try {
 $process=Get-Process -Id $OwnedPid
 if([IO.Path]::GetFullPath($process.Path) -ine [IO.Path]::GetFullPath($ExpectedExe)){throw 'Wrong owned executable'}
 $end=[Math]::Min($DeadlineMs,[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()+15000)
 $dialog=$null;$audit=$null;$candidate=$null;$previousAudit=''
 $report.discovery.status='DISCOVERING';Save-AuditReport
 while(!$candidate -and [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -lt $end){
  Check-Time
  $audit=Get-OwnedWindowAudit
  $identity=@{foreground=$audit.foreground;windows=$audit.windows}|ConvertTo-Json -Depth 15 -Compress
  if($identity -cne $previousAudit){$report.discovery.audits+=@($audit);$previousAudit=$identity;Save-AuditReport}
  try{$candidate=Select-C3OwnedSaveDialog $audit $OwnedPid}catch{$report.discovery.status=$_.Exception.Message;Save-AuditReport;throw}
  if(!$candidate){Start-Sleep -Milliseconds 100}
 }
 if(!$candidate){$report.discovery.status=Get-C3MissingDialogStatus $audit $OwnedPid;Save-AuditReport;throw $report.discovery.status}
 $report.discovery.selected=$candidate;$report.discovery.status='QUALIFIED_OWNED_DIALOG';Save-AuditReport
 $dialog=[Windows.Automation.AutomationElement]::FromHandle([IntPtr]::new([long]$candidate.hwnd))
 if($dialog.Current.ProcessId -ne $OwnedPid -or $dialog.Current.NativeWindowHandle -ne $candidate.hwnd -or $dialog.Current.ClassName -cne '#32770' -or $dialog.Current.Name -cne $candidate.title){throw 'Selected native identity changed before field discovery'}
 $fields=$dialog.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.Condition]::TrueCondition)
 $report.discovery.controls=@($fields|Where-Object {$_.Current.ProcessId -eq $OwnedPid -and ($_.Current.ControlType -eq [Windows.Automation.ControlType]::Edit -or $_.Current.ControlType -eq [Windows.Automation.ControlType]::Button)}|ForEach-Object {@{pid=$_.Current.ProcessId;hwnd=$_.Current.NativeWindowHandle;automationId=$_.Current.AutomationId;name=$_.Current.Name;controlType=$_.Current.ControlType.ProgrammaticName;enabled=$_.Current.IsEnabled;offscreen=$_.Current.IsOffscreen;focus=$_.Current.HasKeyboardFocus}});Save-AuditReport
 $names=@($fields|Where-Object {$_.Current.ProcessId -eq $OwnedPid -and $_.Current.AutomationId -eq '1001' -and $_.Current.ControlType -eq [Windows.Automation.ControlType]::Edit})
 if($names.Count -ne 1){throw 'Unique owned native filename field unavailable'}
 $field=$names[0];$value=$field.GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern)
 $before=$value.Current.Value
 if($before -cne $ExpectedName -and $before -cne [IO.Path]::GetFileNameWithoutExtension($ExpectedName)){throw 'Initial Save filename does not match explicit new document'}
 $report.discovery.filenameField=@{pid=$field.Current.ProcessId;hwnd=$field.Current.NativeWindowHandle;automationId=$field.Current.AutomationId;controlType=$field.Current.ControlType.ProgrammaticName;isEnabled=$field.Current.IsEnabled;offscreen=$field.Current.IsOffscreen;filenameBefore=$before};Save-AuditReport
 $field.SetFocus();Check-Time
 Assert-OwnedFieldFocus 'before-select-all'
 [Windows.Forms.SendKeys]::SendWait('^a');Check-Time
 $literal=($Target.ToCharArray()|ForEach-Object{if('+^%~(){}[]'.Contains([string]$_)){'{'+$_+'}'}else{[string]$_}})-join ''
 Assert-OwnedFieldFocus 'before-physical-path-typing'
 $report.discovery.physicalInputAllowed=$true;Save-AuditReport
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
finally {$report.finishedAt=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();Save-AuditReport}
