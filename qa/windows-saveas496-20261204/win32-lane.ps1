# Loaded only for the explicitly requested Win32 lane, after hosted/nonce guards.
. "$PSScriptRoot/win32-policy.ps1"
Add-Type @'
using System;using System.Text;using System.Runtime.InteropServices;
public static class SaveAs496Win32 {
 [StructLayout(LayoutKind.Sequential)]public struct POINT{public int x,y;}
 [StructLayout(LayoutKind.Sequential)]public struct RECT{public int left,top,right,bottom;}
 public sealed class TextRead{public bool succeeded;public int error,capacity,timeoutMs,count;public string value;}
 public sealed class SelectionRead{public bool succeeded;public int error,timeoutMs,start,end;}
 public sealed class StyleRead{public bool succeeded;public uint style,exstyle;public int error;}
 public sealed class ScreenRect{public bool succeeded;public int left,top,right,bottom;}
 [StructLayout(LayoutKind.Sequential)]struct MOUSEINPUT{public int dx,dy;public uint mouseData,flags,time;public UIntPtr extra;}
 [StructLayout(LayoutKind.Explicit)]struct INPUTUNION{[FieldOffset(0)]public MOUSEINPUT mouse;}
 [StructLayout(LayoutKind.Sequential)]struct INPUT{public uint type;public INPUTUNION data;}
 [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true,EntryPoint="SendMessageTimeoutW")]static extern IntPtr ReadTextMessage(IntPtr h,uint m,UIntPtr w,StringBuilder l,uint flags,uint timeout,out UIntPtr result);
 [DllImport("user32.dll",SetLastError=true,EntryPoint="SendMessageTimeoutW")]static extern IntPtr ReadScalarMessage(IntPtr h,uint m,UIntPtr w,IntPtr l,uint flags,uint timeout,out UIntPtr result);
 [DllImport("kernel32.dll")]static extern void SetLastError(uint error);
 [DllImport("user32.dll",SetLastError=true)]static extern IntPtr GetWindowLongPtrW(IntPtr h,int index);
 [DllImport("user32.dll")]public static extern IntPtr GetAncestor(IntPtr h,uint flags);
 [DllImport("user32.dll",SetLastError=true)]static extern bool GetClientRect(IntPtr h,out RECT r);
 [DllImport("user32.dll",SetLastError=true)]static extern bool ClientToScreen(IntPtr h,ref POINT p);
 [DllImport("user32.dll")]public static extern IntPtr GetThreadDpiAwarenessContext();
 [DllImport("user32.dll")]public static extern bool AreDpiAwarenessContextsEqual(IntPtr a,IntPtr b);
 [DllImport("user32.dll")]public static extern uint GetDpiForWindow(IntPtr h);
 [DllImport("user32.dll")]public static extern bool GetPhysicalCursorPos(out POINT point);
 [DllImport("user32.dll")]public static extern IntPtr WindowFromPhysicalPoint(POINT point);
 [DllImport("user32.dll")]static extern short GetAsyncKeyState(int key);
 [DllImport("user32.dll")]static extern int GetSystemMetrics(int index);
 [DllImport("user32.dll",SetLastError=true)]static extern uint SendInput(uint count,INPUT[] inputs,int size);
 public static TextRead ReadText(long hwnd,int timeout){
  var r=new TextRead{capacity=1024,timeoutMs=timeout,value=""};var b=new StringBuilder(r.capacity);UIntPtr count;SetLastError(0);
  var status=ReadTextMessage(new IntPtr(hwnd),0x000D,new UIntPtr((uint)r.capacity),b,0x23,(uint)timeout,out count);r.error=Marshal.GetLastWin32Error();r.succeeded=status!=IntPtr.Zero;
  var n=count.ToUInt64();r.count=n>Int32.MaxValue?-1:(int)n;r.value=b.ToString();return r;
 }
 public static SelectionRead ReadSelection(long hwnd,int timeout){
  var r=new SelectionRead{timeoutMs=timeout};UIntPtr packed;SetLastError(0);var status=ReadScalarMessage(new IntPtr(hwnd),0x00B0,UIntPtr.Zero,IntPtr.Zero,0x23,(uint)timeout,out packed);r.error=Marshal.GetLastWin32Error();var value=packed.ToUInt64();r.succeeded=status!=IntPtr.Zero&&value<UInt32.MaxValue;r.start=(int)(value&0xffff);r.end=(int)((value>>16)&0xffff);return r;
 }
 public static StyleRead Styles(long hwnd){
  var r=new StyleRead();SetLastError(0);var style=GetWindowLongPtrW(new IntPtr(hwnd),-16);int error=Marshal.GetLastWin32Error();r.succeeded=style!=IntPtr.Zero||error==0;r.style=unchecked((uint)style.ToInt64());SetLastError(0);var ex=GetWindowLongPtrW(new IntPtr(hwnd),-20);r.error=Marshal.GetLastWin32Error();r.succeeded=r.succeeded&&(ex!=IntPtr.Zero||r.error==0);r.exstyle=unchecked((uint)ex.ToInt64());return r;
 }
 public static ScreenRect Rect(long hwnd){
  var s=new ScreenRect();RECT r;if(!GetClientRect(new IntPtr(hwnd),out r))return s;var a=new POINT{x=r.left,y=r.top};var b=new POINT{x=r.right,y=r.bottom};if(!ClientToScreen(new IntPtr(hwnd),ref a)||!ClientToScreen(new IntPtr(hwnd),ref b))return s;s.left=a.x;s.top=a.y;s.right=b.x;s.bottom=b.y;s.succeeded=true;return s;
 }
 public static POINT Cursor(){POINT p;if(!GetPhysicalCursorPos(out p))throw new Exception("Physical cursor unavailable");return p;}
 public static int[] Pressed(){var keys=new[]{1,2,4,5,6,16,17,18,91,92};var down=new System.Collections.Generic.List<int>();foreach(var key in keys)if((GetAsyncKeyState(key)&0x8000)!=0)down.Add(key);return down.ToArray();}
 public static int[] VirtualScreen(){return new[]{GetSystemMetrics(76),GetSystemMetrics(77),GetSystemMetrics(78),GetSystemMetrics(79)};}
 static INPUT Mouse(uint flags,int x=0,int y=0){return new INPUT{type=0,data=new INPUTUNION{mouse=new MOUSEINPUT{dx=x,dy=y,flags=flags}}};}
 public static int InputSize(){return Marshal.SizeOf(typeof(INPUT));}
 public static uint Move(int x,int y){var s=VirtualScreen();if(s[2]<2||s[3]<2||x<s[0]||y<s[1]||x>=s[0]+s[2]||y>=s[1]+s[3])throw new Exception("Point outside physical virtual screen");int nx=(int)Math.Round((x-s[0])*65535.0/(s[2]-1));int ny=(int)Math.Round((y-s[1])*65535.0/(s[3]-1));var inputs=new[]{Mouse(0xC001,nx,ny)};return SendInput(1,inputs,Marshal.SizeOf(typeof(INPUT)));}
 public static uint Click(){var inputs=new[]{Mouse(0x0002),Mouse(0x0004)};return SendInput(2,inputs,Marshal.SizeOf(typeof(INPUT)));}
 public static uint ReleaseOwnPartialDown(){var inputs=new[]{Mouse(0x0004)};return SendInput(1,inputs,Marshal.SizeOf(typeof(INPUT)));}
}
'@
. "$PSScriptRoot/dpi-scope.ps1"
function Record-ProcessDpi496([string]$phase) {
 $observation=[SaveAs496Dpi]::ReadProcess($phase);$r.win32.processDpi+=,$observation;Persist
 $thread=if($r.win32.dpiDiagnostics.ContainsKey('initial')){$r.win32.dpiDiagnostics.initial.nativeThreadBefore}else{0}
 Assert-ProcessDpi496 $observation $thread ([uint32]$PID)
}
function Message-Timeout496 {Check;return [int][Math]::Max(1,[Math]::Min(250,$DeadlineMs-[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()))}
function Read-Win32Node496([long]$hwnd) {
 Check;$styles=[SaveAs496Win32]::Styles($hwnd);$rect=[SaveAs496Win32]::Rect($hwnd)
 return @{hwnd=$hwnd;pid=[SaveAs496Native]::Pid($hwnd);root=[SaveAs496Win32]::GetAncestor([IntPtr]$hwnd,2).ToInt64();parent=[SaveAs496Native]::GetParent([IntPtr]$hwnd).ToInt64();class=[SaveAs496Native]::Class($hwnd);caption=[SaveAs496Native]::Text($hwnd);visible=[SaveAs496Native]::IsWindowVisible([IntPtr]$hwnd);enabled=[SaveAs496Native]::IsWindowEnabled([IntPtr]$hwnd);styleReadSucceeded=$styles.succeeded;style=$styles.style;exstyle=$styles.exstyle;styleError=$styles.error;rectSucceeded=$rect.succeeded;rect=@{left=$rect.left;top=$rect.top;right=$rect.right;bottom=$rect.bottom}}
}
function Observe-Win32Lane496 {
 Check;$a=Snapshot;if(!$a){return $null};$shape=Get-Win32Shape496 $a $OwnedPid
 $record=@{auditAt=$a.at;shape=$shape;stage='before-native-reads';native=$null};$r.win32.observations+=,$record;Persist
 try{
 $actual=Get-CimInstance Win32_Process -Filter "ProcessId=$OwnedPid" -ErrorAction Stop
 if(!$actual -or ![string]::Equals($actual.ExecutablePath,$ExpectedExe,[StringComparison]::OrdinalIgnoreCase)){throw 'Owned CIM executable/lifetime unavailable'}
 $field=Read-Win32Node496 $shape.fieldHwnd;$save=Read-Win32Node496 $shape.saveHwnd;$modalRect=[SaveAs496Win32]::Rect($shape.modalHwnd);$cursor=[SaveAs496Win32]::Cursor();$pressed=@([SaveAs496Win32]::Pressed())
 $record.stage='identity-style-before-text';$record.native=@{actualCreationUtc=$actual.CreationDate.ToUniversalTime().ToString('o');field=$field;save=$save};Persist
 if($actual.CreationDate.ToUniversalTime().ToString('o') -cne $ExpectedCreationTimeUtc -or ![SaveAs496Win32]::AreDpiAwarenessContextsEqual([SaveAs496Win32]::GetThreadDpiAwarenessContext(),[IntPtr](-4))){throw 'Owned lifetime/DPI must qualify before native text read'}
 Assert-Win32Node496 $field $shape.fieldHwnd $OwnedPid $shape.modalHwnd $shape.hostHwnd 'Edit';Assert-Win32Node496 $save $shape.saveHwnd $OwnedPid $shape.modalHwnd $shape.modalHwnd 'Button';Assert-Win32ControlStyles496 $field $save
 $o=@{at=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();actualCreationUtc=$actual.CreationDate.ToUniversalTime().ToString('o');dpiPhysical=[SaveAs496Win32]::AreDpiAwarenessContextsEqual([SaveAs496Win32]::GetThreadDpiAwarenessContext(),[IntPtr](-4));threadDpiContext=[SaveAs496Win32]::GetThreadDpiAwarenessContext().ToInt64();windowDpi=[SaveAs496Win32]::GetDpiForWindow([IntPtr]$shape.modalHwnd);virtualScreen=@([SaveAs496Win32]::VirtualScreen());noModifiersOrButtons=$pressed.Count -eq 0;pressedKeys=$pressed;targetExists=(Test-Path -LiteralPath $Target);field=$field;save=$save;text=[SaveAs496Win32]::ReadText($shape.fieldHwnd,(Message-Timeout496));selection=[SaveAs496Win32]::ReadSelection($shape.fieldHwnd,(Message-Timeout496));modalRectSucceeded=$modalRect.succeeded;modalRect=@{left=$modalRect.left;top=$modalRect.top;right=$modalRect.right;bottom=$modalRect.bottom};plannedPoint=@{x=[int][Math]::Floor(($save.rect.left+$save.rect.right)/2);y=[int][Math]::Floor(($save.rect.top+$save.rect.bottom)/2)};cursor=@{x=$cursor.x;y=$cursor.y};hitHwnd=[SaveAs496Win32]::WindowFromPhysicalPoint($cursor).ToInt64()}
 # Refresh native identity/focus/hit after the potentially blocking text reads, not only before them.
 $o.field=Read-Win32Node496 $shape.fieldHwnd;$o.save=Read-Win32Node496 $shape.saveHwnd;$o.plannedPoint=@{x=[int][Math]::Floor(($o.save.rect.left+$o.save.rect.right)/2);y=[int][Math]::Floor(($o.save.rect.top+$o.save.rect.bottom)/2)}
 $mr=[SaveAs496Win32]::Rect($shape.modalHwnd);$o.modalRectSucceeded=$mr.succeeded;$o.modalRect=@{left=$mr.left;top=$mr.top;right=$mr.right;bottom=$mr.bottom};$o.windowDpi=[SaveAs496Win32]::GetDpiForWindow([IntPtr]$shape.modalHwnd);$o.virtualScreen=@([SaveAs496Win32]::VirtualScreen())
 $gi=New-Object SaveAs496Native+GUITHREADINFO;$gi.cbSize=[Runtime.InteropServices.Marshal]::SizeOf($gi);if(![SaveAs496Native]::GetGUIThreadInfo([SaveAs496Native]::Thread($shape.modalHwnd),[ref]$gi)){throw 'Final native focus unreadable'}
 $focus=$gi.focus.ToInt64();$o.finalForeground=[SaveAs496Native]::GetForegroundWindow().ToInt64();$o.finalFocus=@{hwnd=$focus;pid=[SaveAs496Native]::Pid($focus);root=[SaveAs496Win32]::GetAncestor([IntPtr]$focus,2).ToInt64()};$cursor=[SaveAs496Win32]::Cursor();$o.cursor=@{x=$cursor.x;y=$cursor.y};$o.hitHwnd=[SaveAs496Win32]::WindowFromPhysicalPoint($cursor).ToInt64();$o.pressedKeys=@([SaveAs496Win32]::Pressed());$o.noModifiersOrButtons=$o.pressedKeys.Count -eq 0;$o.targetExists=Test-Path -LiteralPath $Target;$o.finalFenceAt=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();$o.dpiDiagnostic=[SaveAs496Dpi]::Read()
 $record.stage='complete-readonly-observation';$record.native=$o;Persist;return @{audit=$a;native=$o;shape=$shape}
 }catch{$record.error=$_.Exception.ToString();Persist;throw}
}
function Require-Win32Phase496([string]$phase,$previous=$null) {
 $v=Observe-Win32Lane496;if(!$v){throw 'Own modal absent in Win32 phase'}
 $ready=Get-Win32Ready496 $v.audit $v.native $OwnedPid $ExpectedCreationTimeUtc $ExpectedName $Target $phase $previous
 if($ready.state -cne 'READY'){throw 'Missing native readonly observations'};Check;return @{ready=$ready;observation=$v}
}
function Invoke-Win32Lane496 {
 if([IntPtr]::Size -ne 8 -or [SaveAs496Win32]::InputSize() -ne 40 -or !$ExpectedCreationTimeUtc){throw 'Explicit x64 Win32 lane requires correct INPUT ABI and owned CIM creation time'}
 $r.win32=@{lane='WIN32_COMMON_FILE_DIALOG_V1';observations=@();processDpi=@();dpiRestored=$false;partialMouseDown=$false;dpiDiagnostics=@{host=(Dpi-Host496)}};$scope=$null;$bodyError=$null;$cleanupErrors=@()
 $canonicalMode=$DpiRestorationContract -ceq 'CANONICAL_AND_ORIGINAL_OPAQUE_HARD_V2';$anchor=$null;$canonicalSetupReady=$false
 try{
  Check;Record-ProcessDpi496 'entry';$r.win32.frameworkIdentity=Read-FrameworkIdentity496 $DeadlineMs;Persist;Assert-FrameworkIdentity496 $r.win32.frameworkIdentity
  if($canonicalMode){. "$PSScriptRoot/canonical-dpi.ps1";$r.dpiRestorationContract=$DpiRestorationContract;$r.helperOwnership=Read-CanonicalChild496 $ExpectedParentPid;$r.win32.canonical=@{setupReady=$false;scopeVerified=$false};$anchor=New-CanonicalAnchor496 'pre-initial';$r.win32.canonical.selection=$anchor.Record;Persist;Assert-CanonicalSelection496 $anchor.Record;Check;$initialResult=Invoke-CanonicalInitial496 $anchor 'initial' ([ref]$scope);$scope=$initialResult.scope;$r.win32.canonical.initial=$initialResult.binding}else{Check;$scope=[SaveAs496Dpi]::CaptureSet([IntPtr](-4),'initial',0)}
  $r.win32.dpiDiagnostics.initial=$scope.Record;Persist;Assert-DpiTransition496 $scope.Record;Assert-ProcessDpi496 $scope.Record.processBefore $scope.Record.nativeThreadBefore ([uint32]$PID);Assert-ProcessDpi496 $scope.Record.processAfter $scope.Record.nativeThreadBefore ([uint32]$PID)
  if($canonicalMode){Assert-CanonicalInitial496 $initialResult.binding $scope.Record $anchor.Record;$canonicalSetupReady=$true;$r.win32.canonical.setupReady=$true}
  $end=[Math]::Min($DeadlineMs,[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()+15000);$first=$null
  while([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -lt $end){Check;$a=Snapshot;if($a){$first=Require-Win32Phase496 'initial';break};Start-Sleep -Milliseconds 100}
  if(!$first){throw 'Own Win32 SaveAs modal never appeared'};$initial=$first.ready
  # No focus rescue. Every physical key action starts from a fresh lifetime/graph/text/focus fence.
  $v=Require-Win32Phase496 'initial' $initial;Check;Record-ProcessDpi496 'before-first-sendwait';[Windows.Forms.SendKeys]::SendWait('^a');Record-ProcessDpi496 'after-first-sendwait'
  $v=Require-Win32Phase496 'selected' $initial;Check
  $literal=($Target.ToCharArray()|ForEach-Object{if('+^%~(){}[]'.Contains([string]$_)){'{'+$_+'}'}else{[string]$_}})-join ''
  $r.physicalPathTyped=$true;Persist;[Windows.Forms.SendKeys]::SendWait($literal);Record-ProcessDpi496 'after-path-sendwait'
  $v=Require-Win32Phase496 'typed' $initial;Check;$r.pathReadbackMatches=$true;$point=$v.observation.native.plannedPoint
  $r.win32.moveEvents=[SaveAs496Win32]::Move($point.x,$point.y);Persist;if($r.win32.moveEvents -ne 1){throw 'Incomplete own physical pointer move'}
  # Read-only condition wait for the already-injected move; no input retry or arbitrary settling delay.
  $settle=[Math]::Min($DeadlineMs,[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()+500)
  while($true){Check;$a=Snapshot;$shape=Get-Win32Shape496 $a $OwnedPid;$cursor=[SaveAs496Win32]::Cursor();if([Math]::Abs($cursor.x-$point.x) -le 2 -and [Math]::Abs($cursor.y-$point.y) -le 2 -and [SaveAs496Win32]::WindowFromPhysicalPoint($cursor).ToInt64() -eq $shape.saveHwnd){break};if([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -ge $settle){throw 'Physical cursor/hit did not reach own Save'};Start-Sleep -Milliseconds 20}
  $v=Require-Win32Phase496 'click' $initial;Check
  $r.win32.clickAttempted=$true;Persist;$count=[SaveAs496Win32]::Click();$r.win32.clickEvents=$count
  if($count -eq 1){$r.win32.partialMouseDown=$true;throw 'Partial click is failure; release only our injected down in cleanup'}
  if($count -ne 2){throw 'Own physical Save click not completely inserted'}
  $r.saveInvoked=$true;$r.nativeSaveInvoked=$true;$r.passed=$true;$r.status='passed'
 }catch{$bodyError=$_;$r.win32.failure=$_.Exception.ToString()}finally{
  # Cleanup cannot replace the original try-body error or prevent the independent restore attempt.
  try{if($r.win32.partialMouseDown){$r.win32.partialReleaseEvents=[SaveAs496Win32]::ReleaseOwnPartialDown();$r.win32.leftDownObservedAfterRelease=@([SaveAs496Win32]::Pressed()) -contains 1;$r.win32.partialMouseDown=$r.win32.partialReleaseEvents -ne 1 -or $r.win32.leftDownObservedAfterRelease;if($r.win32.partialMouseDown){throw 'Own partial mouse-down release was not confirmed'}}}catch{$cleanupErrors+=,@{phase='own-input-release';message=$_.Exception.ToString()}}
  try{
   if($scope -and $scope.PreviousRaw -ne [IntPtr]::Zero){
    # Keep the actual IntPtr returned by the existing initial setter; no serialization/masking/retry.
    if($canonicalMode -and $canonicalSetupReady){$restoreResult=Invoke-CanonicalRestore496 $anchor $scope.PreviousRaw 'restore';$restore=$restoreResult.scope;$r.win32.canonical.restore=$restoreResult.binding}else{$restore=[SaveAs496Dpi]::CaptureSet($scope.PreviousRaw,'restore',$scope.Record.nativeThreadBefore);if($canonicalMode){$r.win32.canonical.failedSetupRawCleanupOnly=$true}};$r.win32.dpiDiagnostics.restore=$restore.Record
    $r.win32.dpiDiagnostics.afterRestoreRead=[SaveAs496Dpi]::Read()
    # Original strict API-equivalence guard remains, alongside managed-wrapper diagnostics.
    $r.win32.dpiRestored=[SaveAs496Win32]::AreDpiAwarenessContextsEqual([SaveAs496Win32]::GetThreadDpiAwarenessContext(),$scope.PreviousRaw)
    $r.win32.dpiDiagnostics.originalGuardEquivalent=$r.win32.dpiRestored
    if($canonicalMode -and $canonicalSetupReady){$r.win32.canonical.outsideCanonicalEquality=[SaveAs496CanonicalDpi]::CurrentEqualsAnchor($anchor);$r.win32.canonical.finalRead=[SaveAs496Dpi]::Read()}
    Assert-DpiTransition496 $restore.Record $scope.Record.nativeThreadBefore;Assert-ProcessDpi496 $restore.Record.processBefore $scope.Record.nativeThreadBefore ([uint32]$PID);Assert-ProcessDpi496 $restore.Record.processAfter $scope.Record.nativeThreadBefore ([uint32]$PID)
    if($r.win32.dpiDiagnostics.afterRestoreRead.nativeThread -ne $scope.Record.nativeThreadBefore){throw 'DPI caller thread changed after restore wrapper'}
    if(!$r.win32.dpiRestored){throw 'Own thread DPI context was not restored'}
    if($canonicalMode -and $canonicalSetupReady){$f=$r.win32.canonical.finalRead;if(!$f.current.valid){throw 'Canonical final read invalid'};Assert-CanonicalRestore496 $restoreResult.binding $restore.Record $anchor.Record $canonicalSetupReady $r.win32.dpiRestored $r.win32.canonical.outsideCanonicalEquality $f.current.awareness $f.nativeThread;$r.win32.canonical.scopeVerified=$true}
   }else{$r.win32.dpiDiagnostics.restoreSkipped='No valid prior context from initial setter; initial failure remains FAIL'}
  }catch{$cleanupErrors+=,@{phase='dpi-restore';message=$_.Exception.ToString()};$r.win32.dpiRestored=$false}
  $r.win32.cleanupErrors=$cleanupErrors
  $primary=if($bodyError){$bodyError.Exception.ToString()}else{''};$r.win32.errorOrder=Resolve-DpiErrors496 $primary @($cleanupErrors|ForEach-Object{$_.message})
  try{Persist}catch{$cleanupErrors+=,@{phase='proof-write';message=$_.Exception.ToString()};$r.win32.cleanupErrors=$cleanupErrors;$r.win32.errorOrder=Resolve-DpiErrors496 $primary @($cleanupErrors|ForEach-Object{$_.message})}
 }
 if($bodyError){$r.passed=$false;throw $bodyError}
 if($canonicalMode -and !$canonicalSetupReady){$r.passed=$false;throw 'Failed canonical setup cannot pass through raw cleanup'}
 if($cleanupErrors.Count){$r.passed=$false;throw $cleanupErrors[0].message}
}
