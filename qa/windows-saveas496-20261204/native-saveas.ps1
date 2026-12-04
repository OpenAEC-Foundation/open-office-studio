param([Parameter(Mandatory)][int]$OwnedPid,[Parameter(Mandatory)][string]$ExpectedExe,[Parameter(Mandatory)][string]$Target,[Parameter(Mandatory)][string]$OutputRoot,[Parameter(Mandatory)][string]$ExpectedName,[Parameter(Mandatory)][string]$Nonce,[Parameter(Mandatory)][long]$DeadlineMs,[Parameter(Mandatory)][string]$ReportPath,[Parameter(Mandatory)][ValidateSet('UIA_VALUE_INVOKE_V1','WIN32_COMMON_FILE_DIALOG_V1')][string]$NativeDialogLane,[Parameter(Mandatory)][string]$ExpectedCreationTimeUtc,[ValidateSet('RAW_OLD_OPAQUE_V1','CANONICAL_AND_ORIGINAL_OPAQUE_HARD_V2')][string]$DpiRestorationContract='RAW_OLD_OPAQUE_V1',[int]$ExpectedParentPid=0)
$ErrorActionPreference='Stop';Set-StrictMode -Version Latest
if($DpiRestorationContract -cnotin @('RAW_OLD_OPAQUE_V1','CANONICAL_AND_ORIGINAL_OPAQUE_HARD_V2')){throw 'Unknown case-sensitive DPI contract'}
if ($env:GITHUB_ACTIONS -cne 'true' -or $env:RUNNER_ENVIRONMENT -cne 'github-hosted' -or $env:OOS_SAVEAS496_NONCE -cne $Nonce -or $Nonce -notmatch '^[a-f0-9]{32}$') { throw 'Disabled outside the explicitly allocated own CI host' }
if($DpiRestorationContract -ceq 'CANONICAL_AND_ORIGINAL_OPAQUE_HARD_V2' -and $NativeDialogLane -cne 'WIN32_COMMON_FILE_DIALOG_V1'){throw 'V2 requires explicit Win32 lane; no alternate route'}
$Target=[IO.Path]::GetFullPath($Target);$OutputRoot=[IO.Path]::GetFullPath($OutputRoot)
$ReportPath=[IO.Path]::GetFullPath($ReportPath);if(!$ReportPath.StartsWith($OutputRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Report must stay inside the own output root'}
if (!$Target.StartsWith($OutputRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase) -or [IO.Path]::GetFileName($Target) -cne $ExpectedName -or (Test-Path -LiteralPath $Target)) { throw 'Only the absent own new-template target is permitted' }
. "$PSScriptRoot/control-policy.ps1"
Add-Type -AssemblyName UIAutomationClient;Add-Type -AssemblyName UIAutomationTypes;Add-Type -AssemblyName System.Windows.Forms
Add-Type @'
using System;using System.Text;using System.Runtime.InteropServices;using System.Collections.Generic;
public static class SaveAs496Native {
 public delegate bool EnumProc(IntPtr h, IntPtr p);
 [DllImport("user32.dll")]static extern bool EnumWindows(EnumProc f,IntPtr p);
 [DllImport("user32.dll")]static extern bool EnumChildWindows(IntPtr h,EnumProc f,IntPtr p);
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
 [DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")]public static extern bool IsWindowEnabled(IntPtr h);
 [DllImport("user32.dll")]public static extern bool IsChild(IntPtr p,IntPtr c);
 [DllImport("user32.dll")]public static extern IntPtr GetParent(IntPtr h);
 [DllImport("user32.dll")]public static extern IntPtr GetWindow(IntPtr h,uint command);
 [DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")]public static extern int GetDlgCtrlID(IntPtr h);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr h,StringBuilder b,int n);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr h,StringBuilder b,int n);
 [StructLayout(LayoutKind.Sequential)]public struct RECT{public int l,t,r,b;}
 [StructLayout(LayoutKind.Sequential)]public struct GUITHREADINFO{public int cbSize;public uint flags;public IntPtr active,focus,capture,menuOwner,moveSize,caret;public RECT caretRect;}
 [DllImport("user32.dll")]public static extern bool GetGUIThreadInfo(uint t,ref GUITHREADINFO g);
 public static int Pid(long h){uint p;GetWindowThreadProcessId(new IntPtr(h),out p);return (int)p;}
 public static uint Thread(long h){uint p;return GetWindowThreadProcessId(new IntPtr(h),out p);}
 public static string Text(long h){var b=new StringBuilder(2048);GetWindowText(new IntPtr(h),b,b.Capacity);return b.ToString();}
 public static string Class(long h){var b=new StringBuilder(512);GetClassName(new IntPtr(h),b,b.Capacity);return b.ToString();}
 public static long[] Roots(int pid){var l=new List<long>();EnumWindows((h,p)=>{if(Pid(h.ToInt64())==pid)l.Add(h.ToInt64());return true;},IntPtr.Zero);return l.ToArray();}
 public static long[] Children(long root){var l=new List<long>();EnumChildWindows(new IntPtr(root),(h,p)=>{if(l.Count>=4096)throw new Exception("Win32 child cap exceeded");l.Add(h.ToInt64());return true;},IntPtr.Zero);return l.ToArray();}
}
'@
$r=@{mode='NEW_TEMPLATE_SAVEAS_ONLY';lane=$NativeDialogLane;status='running';passed=$false;audits=@();steps=@();usedAltN=$false;physicalPathTyped=$false;saveInvoked=$false;nativeSaveInvoked=$false;pathReadbackMatches=$false;limits='Own modal subtree only; no desktop UIA traversal, SetValue, Enter fallback or fixed control ID.'}
function Persist { $r|ConvertTo-Json -Depth 50|Set-Content -LiteralPath $ReportPath -Encoding utf8 }
function Check {
 if ([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -ge $DeadlineMs) { throw 'Absolute native-helper deadline' }
 $p=Get-Process -Id $OwnedPid -ErrorAction Stop
 if (![string]::Equals($p.Path,$ExpectedExe,[StringComparison]::OrdinalIgnoreCase)) { throw 'Owned executable changed' }
}
function InModal([long]$h,[long]$root) { return $h -eq $root -or [SaveAs496Native]::IsChild([IntPtr]$root,[IntPtr]$h) }
function Owner-Chain496([long]$hwnd) {
 $chain=@();$seen=@{};$owner=[SaveAs496Native]::GetWindow([IntPtr]$hwnd,4).ToInt64()
 while($owner){if($chain.Count -ge 16 -or $seen.ContainsKey($owner)){throw 'Window owner-chain cap/cycle'};$seen[$owner]=$true;$chain+=@{hwnd=$owner;pid=[SaveAs496Native]::Pid($owner);class=[SaveAs496Native]::Class($owner)};$owner=[SaveAs496Native]::GetWindow([IntPtr]$owner,4).ToInt64()}
 return ,$chain
}
function Read-Element($e,[long]$root) {
 $c=$e.Current;$hw=[long]$c.NativeWindowHandle;$rid=($e.GetRuntimeId()-join ',');$anc=@();$x=$e
 for($depth=0;$depth -lt 65;$depth++){ $x=[System.Windows.Automation.TreeWalker]::RawViewWalker.GetParent($x);if(!$x){break};$id=($x.GetRuntimeId()-join ',');$anc+=,$id;if($id -ceq $script:rootId){break} }
 if($anc.Count -gt 64){throw 'UIA ancestor cap'}
 $labeled=$c.LabeledBy;$labelId=if($labeled){$labeled.GetRuntimeId()-join ','}else{''}
 $vp=$null;$ip=$null;$hasValue=$e.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern,[ref]$vp);$hasInvoke=$e.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$ip)
 return @{runtimeId=$rid;ancestors=$anc;providerPid=$c.ProcessId;nativeHwnd=$hw;nativePid=if($hw){[SaveAs496Native]::Pid($hw)}else{0};nativeInModal=if($hw){InModal $hw $root}else{$false};type=$c.ControlType.ProgrammaticName.Replace('ControlType.','');class=$c.ClassName;name=$c.Name;automationId=$c.AutomationId;enabled=$c.IsEnabled;offscreen=$c.IsOffscreen;hasFocus=$c.HasKeyboardFocus;password=$c.IsPassword;accessKey=$c.AccessKey;framework=$c.FrameworkId;labeledBy=$labelId;valuePattern=$hasValue;readonly=if($hasValue){$vp.Current.IsReadOnly}else{$null};readOnlyObservation=if($hasValue){'UIA_VALUE_PATTERN'}else{'UNAVAILABLE_NO_VALUE_PATTERN'};value=if($hasValue -and !$c.IsPassword){$vp.Current.Value}else{$null};invokePattern=$hasInvoke}
}
function Snapshot {
 Check
 $roots=@([SaveAs496Native]::Roots($OwnedPid)|ForEach-Object{@{hwnd=$_;pid=[SaveAs496Native]::Pid($_);ownerChain=(Owner-Chain496 $_);class=[SaveAs496Native]::Class($_);title=[SaveAs496Native]::Text($_);visible=[SaveAs496Native]::IsWindowVisible([IntPtr]$_)}})
 $a=@{at=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();ownTopLevel=$roots;complete=$false;nodes=@();win32=@();foreground=[SaveAs496Native]::GetForegroundWindow().ToInt64()};$r.audits+=,$a
 $modals=@($roots|Where-Object{$_.visible -and $_.class -ceq '#32770'})
 if($modals.Count -eq 0){$a.discovery='ABSENT';Persist;return $null}
 $exact=@($modals|Where-Object{$_.title -ceq 'Save as'})
 if($exact.Count -ne 1 -or $modals.Count -ne 1){$a.discovery='TITLE_MISMATCH_OR_AMBIGUOUS';Persist;throw 'Own native dialog exists with unexpected title or multiplicity'}
 $a.modal=$exact[0];$root=[long]$a.modal.hwnd
 if(@($a.modal.ownerChain|Where-Object{$_.pid -ne $OwnedPid}).Count){throw 'Modal has a foreign native owner'}
 $gi=New-Object SaveAs496Native+GUITHREADINFO;$gi.cbSize=[Runtime.InteropServices.Marshal]::SizeOf($gi)
 if(![SaveAs496Native]::GetGUIThreadInfo([SaveAs496Native]::Thread($root),[ref]$gi)){throw 'Native focus unreadable'}
 $focus=$gi.focus.ToInt64();$a.focus=@{hwnd=$focus;pid=[SaveAs496Native]::Pid($focus);inModal=(InModal $focus $root)}
 foreach($h in [SaveAs496Native]::Children($root)){
  $chain=@();$parent=[SaveAs496Native]::GetParent([IntPtr]$h).ToInt64()
  for($n=0;$parent -and $n -lt 64;$n++){$chain+=,$parent;if($parent -eq $root){break};$parent=[SaveAs496Native]::GetParent([IntPtr]$parent).ToInt64()}
  if($chain -notcontains $root){throw 'Native child parent chain did not reach own modal'}
  $a.win32+=@{hwnd=$h;pid=[SaveAs496Native]::Pid($h);parentChain=$chain;class=[SaveAs496Native]::Class($h);title=[SaveAs496Native]::Text($h);id=[SaveAs496Native]::GetDlgCtrlID([IntPtr]$h);visible=[SaveAs496Native]::IsWindowVisible([IntPtr]$h);enabled=[SaveAs496Native]::IsWindowEnabled([IntPtr]$h)}
 }
 $rootElement=[System.Windows.Automation.AutomationElement]::FromHandle([IntPtr]$root);$script:rootId=$rootElement.GetRuntimeId()-join ','
 $a.root=@{runtimeId=$script:rootId;nativeHwnd=[long]$rootElement.Current.NativeWindowHandle;class=$rootElement.Current.ClassName;name=$rootElement.Current.Name}
 $queue=[Collections.Generic.Queue[object]]::new();$queue.Enqueue(@{element=$rootElement;depth=0});$seen=@{}
 while($queue.Count){Check;$item=$queue.Dequeue();if($item.depth -gt 64 -or $a.nodes.Count -ge 2048){throw 'UIA subtree cap exceeded'};$e=$item.element;$id=$e.GetRuntimeId()-join ',';if($seen.ContainsKey($id)){throw 'UIA cycle'};$seen[$id]=$true
  if($item.depth -gt 0){$a.nodes+=,(Read-Element $e $root)}
  $child=[System.Windows.Automation.TreeWalker]::RawViewWalker.GetFirstChild($e)
  while($child){if($queue.Count -ge 2048){throw 'UIA queue cap'};$queue.Enqueue(@{element=$child;depth=$item.depth+1});$child=[System.Windows.Automation.TreeWalker]::RawViewWalker.GetNextSibling($child)}
 }
 if($a.focus.pid -eq $OwnedPid -and $a.focus.inModal){$focused=[System.Windows.Automation.AutomationElement]::FocusedElement;if($focused){$fid=$focused.GetRuntimeId()-join ',';if(@($a.nodes|Where-Object{$_.runtimeId -ceq $fid}).Count -eq 1){$a.focused=Read-Element $focused $root}}}
 if(!$a.ContainsKey('focused')){$a.focused=$null}
 if($NativeDialogLane -ceq 'WIN32_COMMON_FILE_DIALOG_V1'){$a.processDpiDiagnostic=[SaveAs496Dpi]::ReadProcess('after-uia-reads')}
 $a.complete=$true;Persist
 if($NativeDialogLane -ceq 'WIN32_COMMON_FILE_DIALOG_V1'){Assert-ProcessDpi496 $a.processDpiDiagnostic $r.win32.dpiDiagnostics.initial.nativeThreadBefore ([uint32]$PID)}
 return $a
}
function Ready([string]$path='', [bool]$initialFocusPending=$false) { $a=Snapshot;if(!$a){return $null};if($initialFocusPending -and ($a.foreground -ne $a.modal.hwnd -or $a.focus.pid -ne $OwnedPid -or !$a.focus.inModal)){return @{audit=$a;ready=$null}};$v=Get-ReadySave496 $a $OwnedPid $ExpectedName $path;return @{audit=$a;ready=$v} }
function Same($v,$initial){if(!$v -or !$v.ready -or $v.ready.state -cne 'READY' -or $v.ready.fieldId -cne $initial.fieldId -or $v.ready.saveId -cne $initial.saveId){throw 'Owned filename focus/control identity changed before physical input'}}
$nativePrimary=$null
try {
 if($NativeDialogLane -ceq 'WIN32_COMMON_FILE_DIALOG_V1'){. "$PSScriptRoot/win32-lane.ps1";Invoke-Win32Lane496}else{
 $discoveryEnd=[Math]::Min($DeadlineMs,[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()+15000);$v=$null
 while([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -lt $discoveryEnd){$v=Ready '' $true;if($v -and $v.ready){if($v.ready.state -ceq 'READY'){break};if(!$r.usedAltN){$r.usedAltN=$true;$r.steps+=@{action='Alt+N once after semantic filename and own modal qualification'};Persist;[Windows.Forms.SendKeys]::SendWait('%n')}};Start-Sleep -Milliseconds 100}
 if(!$v -or !$v.ready -or $v.ready.state -cne 'READY'){throw 'Filename field not semantically and physically focus-qualified'}
 $initial=$v.ready;Same (Ready) $initial;Check;[Windows.Forms.SendKeys]::SendWait('^a')
 Same (Ready) $initial;Check
 $literal=($Target.ToCharArray()|ForEach-Object{if('+^%~(){}[]'.Contains([string]$_)){'{'+$_+'}'}else{[string]$_}})-join ''
 $r.physicalPathTyped=$true;Persist;[Windows.Forms.SendKeys]::SendWait($literal)
 $v=Ready $Target;Same $v $initial;Check;if(Test-Path -LiteralPath $Target){throw 'Target appeared before own Save invocation'}
 $root=[System.Windows.Automation.AutomationElement]::FromHandle([IntPtr]$v.audit.modal.hwnd);$button=$null
 $q=[Collections.Generic.Queue[object]]::new();$q.Enqueue($root);$count=0
 while($q.Count){Check;if(++$count -gt 2048){throw 'Save lookup cap'};$e=$q.Dequeue();if(($e.GetRuntimeId()-join ',') -ceq $initial.saveId){$button=$e;break};$child=[System.Windows.Automation.TreeWalker]::RawViewWalker.GetFirstChild($e);while($child){$q.Enqueue($child);$child=[System.Windows.Automation.TreeWalker]::RawViewWalker.GetNextSibling($child)}}
 if(!$button){throw 'Previously audited Save control disappeared'}
 # Fresh physical focus/foreground and exact path fence immediately before Invoke.
 Same (Ready $Target) $initial;Check;$r.pathReadbackMatches=$true;$pattern=$null
 if(!$button.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$pattern)){throw 'Save InvokePattern disappeared'}
 $pattern.Invoke();$r.saveInvoked=$true;$r.nativeSaveInvoked=$true;$r.passed=$true;$r.status='passed'
 }
}catch{$nativePrimary=$_;$r.passed=$false;$r.status='failed';$r.error=$_.Exception.ToString()}finally{
 try{Persist}catch{$proofWriteError=$_;$r.passed=$false;$r.status='failed';$r.finalProofWriteError=$proofWriteError.Exception.ToString();try{[Console]::Error.WriteLine((@{primary=$(if($nativePrimary){$nativePrimary.Exception.ToString()}else{$null});win32Cleanup=$(if($r.ContainsKey('win32') -and $r.win32.ContainsKey('cleanupErrors')){$r.win32.cleanupErrors}else{@()});proofWriteFailure=$r.finalProofWriteError}|ConvertTo-Json -Depth 10 -Compress))}catch{};if(!$nativePrimary){$nativePrimary=$proofWriteError}}
}
if($nativePrimary){throw $nativePrimary}
