$ErrorActionPreference='Stop';Set-StrictMode -Version Latest
. "$PSScriptRoot/process-dpi-policy.ps1"
function ProcessModel496 {$thread=@{rawSigned=34;rawHex='0000000000000022';valid=$true;awareness=2};return @{status='KNOWN';phase='synthetic';apiAvailable=$true;readAttempted=$true;sameNativeThread=$true;threadContextsEqual=$true;nativeThreadEntry=42;nativeThreadExit=42;processId=99;startedUtcMs=100;finishedUtcMs=101;threadBefore=$thread.Clone();threadAfter=$thread.Clone();processContext=@{rawSigned=24592;rawHex='0000000000006010';valid=$true;awareness=0}}}
function IdentityModel496 {return @{status='KNOWN';started=100;finished=101;deadline=1600;assemblies=@(@{name='mscorlib';fullName='mscorlib, Version=4.0.0.0';assemblyVersion='4.0.0.0';mvid='synthetic-1';location='C:\synthetic\mscorlib.dll';fileVersion='synthetic';productVersion='synthetic';bytes=10;sha256=('a'*64);fileStable=$true},@{name='System.Windows.Forms';fullName='System.Windows.Forms, Version=4.0.0.0';assemblyVersion='4.0.0.0';mvid='synthetic-2';location='C:\synthetic\System.Windows.Forms.dll';fileVersion='synthetic';productVersion='synthetic';bytes=12;sha256=('b'*64);fileStable=$true})}}
$negative=@();$positive=@()
function RejectProcess496([string]$name,[scriptblock]$change){$v=ProcessModel496;&$change $v;$failed=$false;try{Assert-ProcessDpi496 $v 42 99}catch{$failed=$true};if(!$failed){throw "Process counterexample accepted: $name"};$script:negative+=,$name}
function RejectIdentity496([string]$name,[scriptblock]$change){$v=IdentityModel496;&$change $v;$failed=$false;try{Assert-FrameworkIdentity496 $v}catch{$failed=$true};if(!$failed){throw "Identity counterexample accepted: $name"};$script:negative+=,$name}
$v=ProcessModel496;Assert-ProcessDpi496 $v 42 99;$positive+=,'Process default0 and explicit thread2 may legitimately differ'
$v.processContext.awareness=1;$v.processContext.rawSigned=24593;$v.processContext.rawHex='0000000000006011';Assert-ProcessDpi496 $v 42 99;$positive+=,'Observed changed process default retained as data, not accepted as a causal fix'
Assert-FrameworkIdentity496 (IdentityModel496);$positive+=,'Two complete synthetic loaded-assembly identities'
RejectProcess496 'unsupported API UNKNOWN' {param($v)$v.status='UNKNOWN';$v.apiAvailable=$false}
RejectProcess496 'failed native context read UNKNOWN' {param($v)$v.status='UNKNOWN'}
RejectProcess496 'no read attempted' {param($v)$v.readAttempted=$false}
RejectProcess496 'wrong helper process' {param($v)$v.processId=55}
RejectProcess496 'missing helper process' {param($v)$v.processId=0}
RejectProcess496 'wrong caller thread' {param($v)$v.nativeThreadEntry=55;$v.nativeThreadExit=55}
RejectProcess496 'thread changes during read' {param($v)$v.nativeThreadExit=55}
RejectProcess496 'same coarse enum is not API equivalence' {param($v)$v.threadContextsEqual=$false}
RejectProcess496 'string flag is not native bool' {param($v)$v.threadContextsEqual='true'}
RejectProcess496 'missing context' {param($v)$v.processContext=$null}
RejectProcess496 'invalid context' {param($v)$v.processContext.valid=$false}
RejectProcess496 'unknown awareness enum' {param($v)$v.processContext.awareness=-1}
RejectProcess496 'missing opaque value' {param($v)$v.processContext.rawHex=''}
RejectProcess496 'inverted timestamps' {param($v)$v.finishedUtcMs=1}
RejectIdentity496 'identity UNKNOWN' {param($v)$v.status='UNKNOWN'}
RejectIdentity496 'identity timed out' {param($v)$v.finished=1601}
RejectIdentity496 'identity deadline uplift' {param($v)$v.deadline=1601}
RejectIdentity496 'identity clock inverted' {param($v)$v.finished=99}
RejectIdentity496 'missing Forms assembly' {param($v)$v.assemblies=@($v.assemblies[0])}
RejectIdentity496 'duplicate loaded assembly' {param($v)$v.assemblies[1].name='mscorlib'}
RejectIdentity496 'missing DLL hash' {param($v)$v.assemblies[1].sha256=''}
RejectIdentity496 'unstable DLL file' {param($v)$v.assemblies[1].fileStable=$false}
RejectIdentity496 'string file stability is not observed bool' {param($v)$v.assemblies[1].fileStable='true'}
RejectIdentity496 'DLL exceeds bounded size' {param($v)$v.assemblies[1].bytes=33554433}
RejectIdentity496 'missing actual file version' {param($v)$v.assemblies[1].fileVersion=''}
RejectIdentity496 'missing actual location' {param($v)$v.assemblies[1].location=''}
$missing=$false;try{Assert-ProcessDpi496 $null 42 99}catch{$missing=$true};if(!$missing){throw 'Old missing observations cannot qualify'};$negative+=,'Historical missing process record remains UNKNOWN'
@{passed=$true;nativeApisInvoked=$false;dllsRead=$false;positiveModels=$positive;negativeModels=$negative;limits='Pure synthetic record policy only. No actual process-context getter, assembly hashing, SendKeys initialization or runtime acceptance.'}|ConvertTo-Json -Depth 10
