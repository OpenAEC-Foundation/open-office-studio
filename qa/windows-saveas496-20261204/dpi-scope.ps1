# Declaration/diagnostic module; loading it invokes no native API.
. "$PSScriptRoot/dpi-policy.ps1"
. "$PSScriptRoot/process-dpi-policy.ps1"
. "$PSScriptRoot/framework-identity.ps1"
Add-Type @'
using System;using System.Runtime.InteropServices;
public static class SaveAs496Dpi {
 public sealed class Token {public long rawSigned;public string rawHex;public bool valid;public int awareness;}
 public sealed class ReadRecord {public uint nativeThread;public Token current;}
 public sealed class ProcessRecord {public string phase,status="UNKNOWN",errorType;public uint processId,nativeThreadEntry,nativeThreadExit;public long startedUtcMs,finishedUtcMs;public Token threadBefore,processContext,threadAfter;public bool readAttempted,apiAvailable,sameNativeThread,threadContextsEqual;}
 public sealed class Transition {
  public string phase;public uint nativeThreadEntry,nativeThreadBefore,nativeThreadAfter,nativeThreadExit,expectedThread;
  public Token before,requested,previousReturn,after;
  public bool callAttempted,callSucceeded,sameNativeThread,lastErrorCleared,beforeEqualsPrevious,afterEqualsRequested;
  public int lastErrorCached=-1;public uint lastErrorBefore=UInt32.MaxValue,lastErrorNative=UInt32.MaxValue;public string skippedReason;
  public ProcessRecord processBefore,processAfter;
 }
 public sealed class SetResult {public readonly IntPtr PreviousRaw;public readonly Transition Record;public SetResult(IntPtr raw,Transition record){PreviousRaw=raw;Record=record;}}
 [DllImport("kernel32.dll")]static extern uint GetCurrentThreadId();
 [DllImport("kernel32.dll")]static extern uint GetCurrentProcessId();
 [DllImport("kernel32.dll")]static extern IntPtr GetCurrentProcess();
 // Microsoft ABI: HANDLE -> opaque DPI_AWARENESS_CONTEXT; own pseudo-handle only, no OpenProcess.
 [DllImport("user32.dll")]static extern IntPtr GetDpiAwarenessContextForProcess(IntPtr process);
 [DllImport("kernel32.dll")]static extern uint GetLastError();
 [DllImport("kernel32.dll")]static extern void SetLastError(uint code);
 [DllImport("user32.dll",SetLastError=true)]static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
 [DllImport("user32.dll")]static extern IntPtr GetThreadDpiAwarenessContext();
 [DllImport("user32.dll")]static extern bool IsValidDpiAwarenessContext(IntPtr context);
 [DllImport("user32.dll")]static extern int GetAwarenessFromDpiAwarenessContext(IntPtr context);
 [DllImport("user32.dll")]static extern bool AreDpiAwarenessContextsEqual(IntPtr a,IntPtr b);
 static Token Describe(IntPtr context){return new Token{rawSigned=context.ToInt64(),rawHex=unchecked((ulong)context.ToInt64()).ToString("X16"),valid=IsValidDpiAwarenessContext(context),awareness=GetAwarenessFromDpiAwarenessContext(context)};}
 public static ReadRecord Read(){return new ReadRecord{nativeThread=GetCurrentThreadId(),current=Describe(GetThreadDpiAwarenessContext())};}
 public static ProcessRecord ReadProcess(string phase){
  var r=new ProcessRecord{phase=phase,startedUtcMs=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()};
  try{r.nativeThreadEntry=GetCurrentThreadId();r.processId=GetCurrentProcessId();IntPtr before=GetThreadDpiAwarenessContext();r.threadBefore=Describe(before);r.readAttempted=true;IntPtr processContext=GetDpiAwarenessContextForProcess(GetCurrentProcess());r.apiAvailable=true;r.processContext=Describe(processContext);IntPtr after=GetThreadDpiAwarenessContext();r.threadAfter=Describe(after);r.threadContextsEqual=AreDpiAwarenessContextsEqual(before,after);r.status=processContext!=IntPtr.Zero&&r.processContext.valid&&r.threadBefore.valid&&r.threadAfter.valid&&r.threadContextsEqual?"KNOWN":"UNKNOWN";}
  catch(Exception e){r.status="UNKNOWN";r.errorType=e.GetType().FullName;}
  finally{try{r.nativeThreadExit=GetCurrentThreadId();r.sameNativeThread=r.nativeThreadEntry!=0&&r.nativeThreadEntry==r.nativeThreadExit;if(!r.sameNativeThread)r.status="UNKNOWN";}catch(Exception e){r.status="UNKNOWN";r.errorType=e.GetType().FullName;}r.finishedUtcMs=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();}
  return r;
 }
 public static SetResult CaptureSet(IntPtr requested,string phase,uint expectedThread){
  uint entry=GetCurrentThreadId();IntPtr before=GetThreadDpiAwarenessContext();var r=new Transition{phase=phase,nativeThreadEntry=entry,expectedThread=expectedThread,before=Describe(before),requested=Describe(requested)};
  r.nativeThreadBefore=GetCurrentThreadId();
  if(expectedThread!=0&&r.nativeThreadBefore!=expectedThread){r.skippedReason="Refuse context write on another native thread";r.nativeThreadAfter=GetCurrentThreadId();r.after=Describe(GetThreadDpiAwarenessContext());r.nativeThreadExit=GetCurrentThreadId();r.sameNativeThread=entry==r.nativeThreadBefore&&entry==r.nativeThreadAfter&&entry==r.nativeThreadExit;return new SetResult(IntPtr.Zero,r);}
  r.processBefore=ReadProcess(phase+"-before-set");
  // Exactly one existing setter call, immediately bracketed in this managed call on its caller thread.
  SetLastError(0);r.lastErrorBefore=GetLastError();r.lastErrorCleared=r.lastErrorBefore==0;r.callAttempted=true;IntPtr previous=SetThreadDpiAwarenessContext(requested);
  r.lastErrorCached=Marshal.GetLastWin32Error();r.lastErrorNative=GetLastError();r.nativeThreadAfter=GetCurrentThreadId();IntPtr after=GetThreadDpiAwarenessContext();
  r.callSucceeded=previous!=IntPtr.Zero;r.previousReturn=Describe(previous);r.after=Describe(after);r.beforeEqualsPrevious=AreDpiAwarenessContextsEqual(before,previous);r.afterEqualsRequested=AreDpiAwarenessContextsEqual(after,requested);r.nativeThreadExit=GetCurrentThreadId();r.sameNativeThread=entry==r.nativeThreadBefore&&entry==r.nativeThreadAfter&&entry==r.nativeThreadExit;
  r.processAfter=ReadProcess(phase+"-after-set");return new SetResult(previous,r);
 }
}
'@
function Dpi-Host496 {return @{powerShell=$PSVersionTable.PSVersion.ToString();processExe=[Diagnostics.Process]::GetCurrentProcess().MainModule.FileName;frameworkAssembly=[object].Assembly.FullName;clr=[Environment]::Version.ToString();x64=[IntPtr]::Size -eq 8;apartment=[Threading.Thread]::CurrentThread.GetApartmentState().ToString();managedThread=[Threading.Thread]::CurrentThread.ManagedThreadId;runspaceThreadOptions=[Management.Automation.Runspaces.Runspace]::DefaultRunspace.ThreadOptions.ToString()}}
