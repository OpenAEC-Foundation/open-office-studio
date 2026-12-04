# Loaded ONLY by explicit V2 in an independently owned hosted PowerShell child. No setter declarations here.
. "$PSScriptRoot/canonical-policy.ps1"
Add-Type @'
using System;using System.Collections.Generic;using System.Runtime.InteropServices;
public static class SaveAs496CanonicalDpi {
 public const string Contract="CANONICAL_AND_ORIGINAL_OPAQUE_HARD_V2";
 public sealed class Token{public long rawSigned;public string rawHex;public bool valid;public int awareness;}
 public sealed class Candidate{public int value;public bool valid,observed;public bool? equivalent;}
 public sealed class Selection{public string contract=Contract,phase,status="UNKNOWN",errorType;public uint nativeThreadEntry,nativeThreadExit;public Token initial,current;public Candidate[] candidates;public int matchCount,selectedValue;public bool sameNativeThread,currentEqualsInitial,currentEqualsAnchor;}
 public sealed class Anchor{public readonly IntPtr Target;public readonly Selection Record;internal Anchor(IntPtr target,Selection record){Target=target;Record=record;}}
 public sealed class Binding{public string contract=Contract,phase,status="UNKNOWN",errorType;public uint nativeThreadEntry,nativeThreadExit;public Token before,previous,after;public bool beforeEqualsAnchor,previousEqualsAnchor,afterEqualsAnchor,afterEqualsOriginalOld,sameNativeThread;}
 public sealed class BindingState{internal readonly IntPtr BeforeRaw;internal readonly Anchor Anchor;public readonly Binding Record;internal BindingState(IntPtr before,Anchor anchor,Binding record){BeforeRaw=before;Anchor=anchor;Record=record;}}
 [DllImport("kernel32.dll")]static extern uint GetCurrentThreadId();
 [DllImport("user32.dll")]static extern IntPtr GetThreadDpiAwarenessContext();
 [DllImport("user32.dll")]static extern bool IsValidDpiAwarenessContext(IntPtr context);
 [DllImport("user32.dll")]static extern bool AreDpiAwarenessContextsEqual(IntPtr a,IntPtr b);
 [DllImport("user32.dll")]static extern int GetAwarenessFromDpiAwarenessContext(IntPtr context);
 static Token Describe(IntPtr p){return new Token{rawSigned=p.ToInt64(),rawHex=unchecked((ulong)p.ToInt64()).ToString("X16"),valid=IsValidDpiAwarenessContext(p),awareness=GetAwarenessFromDpiAwarenessContext(p)};}
 public static Anchor Select(string phase){var r=new Selection{phase=phase};IntPtr target=IntPtr.Zero;
  if(phase!="pre-initial"&&phase!="no-input-pre-initial"){r.errorType="UnknownPhase";return new Anchor(target,r);}
  try{r.nativeThreadEntry=GetCurrentThreadId();IntPtr initial=GetThreadDpiAwarenessContext();r.initial=Describe(initial);var rows=new List<Candidate>();var matches=new List<int>();
   foreach(int value in new[]{-1,-2,-3,-4,-5}){var p=new IntPtr(value);var c=new Candidate{value=value,valid=IsValidDpiAwarenessContext(p),observed=true};if(c.valid){c.equivalent=AreDpiAwarenessContextsEqual(initial,p);if(c.equivalent.Value)matches.Add(value);}rows.Add(c);}r.candidates=rows.ToArray();r.matchCount=matches.Count;
   IntPtr current=GetThreadDpiAwarenessContext();r.current=Describe(current);r.currentEqualsInitial=AreDpiAwarenessContextsEqual(initial,current);r.nativeThreadExit=GetCurrentThreadId();r.sameNativeThread=r.nativeThreadEntry!=0&&r.nativeThreadEntry==r.nativeThreadExit;
   if(matches.Count==1){r.selectedValue=matches[0];target=new IntPtr(matches[0]);r.currentEqualsAnchor=AreDpiAwarenessContextsEqual(current,target);}r.status=r.initial.valid&&r.current.valid&&r.sameNativeThread&&r.currentEqualsInitial&&r.currentEqualsAnchor&&matches.Count==1?"MATCHED_UNIQUE":"MISSING_AMBIGUOUS_OR_STALE";
  }catch(Exception e){r.status="UNKNOWN";r.errorType=e.GetType().FullName;}return new Anchor(r.status=="MATCHED_UNIQUE"?target:IntPtr.Zero,r);
 }
 public static BindingState Begin(Anchor anchor,string phase){var r=new Binding{phase=phase};IntPtr before=IntPtr.Zero;
  if(anchor==null||anchor.Target==IntPtr.Zero||(phase!="initial"&&phase!="no-input-initial"&&phase!="restore"&&phase!="no-input-restore")){r.errorType="UnknownPhaseOrAnchor";return new BindingState(before,anchor,r);}
  try{r.nativeThreadEntry=GetCurrentThreadId();before=GetThreadDpiAwarenessContext();r.before=Describe(before);r.beforeEqualsAnchor=AreDpiAwarenessContextsEqual(before,anchor.Target);r.status="BEGUN";}catch(Exception e){r.errorType=e.GetType().FullName;}return new BindingState(before,anchor,r);
 }
 public static Binding Complete(BindingState state,IntPtr previous,IntPtr originalOld){var r=state.Record;
  try{r.previous=Describe(previous);r.previousEqualsAnchor=AreDpiAwarenessContextsEqual(previous,state.Anchor.Target);IntPtr after=GetThreadDpiAwarenessContext();r.after=Describe(after);r.afterEqualsAnchor=AreDpiAwarenessContextsEqual(after,state.Anchor.Target);r.afterEqualsOriginalOld=originalOld!=IntPtr.Zero&&AreDpiAwarenessContextsEqual(after,originalOld);r.nativeThreadExit=GetCurrentThreadId();r.sameNativeThread=r.nativeThreadEntry==r.nativeThreadExit;r.status="COMPLETE";}catch(Exception e){r.status="UNKNOWN";r.errorType=e.GetType().FullName;}return r;
 }
 public static bool CurrentEqualsAnchor(Anchor anchor){return anchor!=null&&anchor.Target!=IntPtr.Zero&&AreDpiAwarenessContextsEqual(GetThreadDpiAwarenessContext(),anchor.Target);}
}
'@
function New-CanonicalAnchor496([string]$phase){$anchor=[SaveAs496CanonicalDpi]::Select($phase);return $anchor}
function Invoke-CanonicalInitial496($anchor,[ValidateSet('initial','no-input-initial')][string]$phase,[ref]$scopeOut) {
 $binding=[SaveAs496CanonicalDpi]::Begin($anchor,$phase);Assert-CanonicalBegin496 $binding.Record $anchor.Record $phase
 # Exactly the existing initial setter; return raw scope BEFORE any caller assertions/Persist can fail.
 $scope=[SaveAs496Dpi]::CaptureSet([IntPtr](-4),$phase,$anchor.Record.nativeThreadEntry)
 $scopeOut.Value=$scope
 $record=[SaveAs496CanonicalDpi]::Complete($binding,$scope.PreviousRaw,[IntPtr]::Zero)
 return @{scope=$scope;binding=$record}
}
function Read-CanonicalChild496([int]$expectedParent) {
 if($expectedParent -le 0 -or $PSVersionTable.PSEdition -cne 'Desktop' -or [IntPtr]::Size -ne 8){throw 'V2 requires its own x64 WindowsPowerShell child'}
 $self=Get-CimInstance Win32_Process -Filter "ProcessId=$PID" -ErrorAction Stop
 if(!$self -or $self.ParentProcessId -ne $expectedParent -or ![string]::Equals($self.ExecutablePath,(Join-Path $PSHOME 'powershell.exe'),[StringComparison]::OrdinalIgnoreCase)){throw 'V2 helper is not the expected independently owned PowerShell child'}
 return @{pid=$PID;parentPid=$self.ParentProcessId;executable=$self.ExecutablePath;creationUtc=$self.CreationDate.ToUniversalTime().ToString('o');x64=$true;edition=$PSVersionTable.PSEdition}
}
function Invoke-CanonicalRestore496($anchor,$old,[ValidateSet('restore','no-input-restore')][string]$phase) {
 $binding=[SaveAs496CanonicalDpi]::Begin($anchor,$phase);Assert-CanonicalBegin496 $binding.Record $anchor.Record $phase
 $scope=[SaveAs496Dpi]::CaptureSet($anchor.Target,$phase,$anchor.Record.nativeThreadEntry)
 $record=[SaveAs496CanonicalDpi]::Complete($binding,$scope.PreviousRaw,$old)
 return @{scope=$scope;binding=$record}
}
