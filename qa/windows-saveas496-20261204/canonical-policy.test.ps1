$ErrorActionPreference='Stop';Set-StrictMode -Version Latest
. "$PSScriptRoot/dpi-policy.ps1";. "$PSScriptRoot/canonical-policy.ps1"
function T496([int]$awareness){return @{valid=$true;awareness=$awareness;rawSigned=9000;rawHex='0000000000002328'}}
function S496([int]$value=-1,[int]$awareness=0){return @{contract='CANONICAL_AND_ORIGINAL_OPAQUE_HARD_V2';phase='pre-initial';status='MATCHED_UNIQUE';nativeThreadEntry=42;nativeThreadExit=42;sameNativeThread=$true;currentEqualsInitial=$true;currentEqualsAnchor=$true;initial=(T496 $awareness);current=(T496 $awareness);selectedValue=$value;matchCount=1;candidates=@(-1,-2,-3,-4,-5)|ForEach-Object{@{value=$_;valid=$true;observed=$true;equivalent=($_ -eq $value)}}}}
function R496([string]$phase='restore',[int]$awareness=0){return @{phase=$phase;callAttempted=$true;callSucceeded=$true;lastErrorCleared=$true;lastErrorBefore=0;lastErrorCached=0;lastErrorNative=0;sameNativeThread=$true;nativeThreadEntry=42;nativeThreadBefore=42;nativeThreadAfter=42;nativeThreadExit=42;beforeEqualsPrevious=$true;afterEqualsRequested=$true;before=(T496 $awareness);previousReturn=(T496 $awareness);requested=(T496 $awareness);after=(T496 $awareness)}}
function B496([string]$phase='restore',[int]$awareness=0){return @{contract='CANONICAL_AND_ORIGINAL_OPAQUE_HARD_V2';phase=$phase;status='COMPLETE';nativeThreadEntry=42;nativeThreadExit=42;sameNativeThread=$true;before=(T496 $awareness);previous=(T496 $awareness);after=(T496 $awareness);beforeEqualsAnchor=$true;previousEqualsAnchor=$true;afterEqualsAnchor=$true;afterEqualsOriginalOld=$true}}
$positive=@();$negative=@()
foreach($case in @(@(-1,0),@(-2,1),@(-3,2),@(-4,2),@(-5,0))){$s=S496 $case[0] $case[1];Assert-CanonicalSelection496 $s;Assert-CanonicalInitial496 (B496 'initial' $case[1]) (R496 'initial' $case[1]) $s;Assert-CanonicalRestore496 (B496 'restore' $case[1]) (R496 'restore' $case[1]) $s $true $true $true $case[1] 42;$positive+=,"Synthetic unique context $($case[0]), complete initial and both-hard restore"}
$s=S496;$s.candidates[2].valid=$false;$s.candidates[2].equivalent=$null;Assert-CanonicalSelection496 $s;$positive+=,'Unsupported nonmatching candidate explicitly excluded, not mapped'
function RejectS496([string]$name,[scriptblock]$change){$s=S496;&$change $s;$failed=$false;try{Assert-CanonicalSelection496 $s}catch{$failed=$true};if(!$failed){throw "Selection accepted: $name"};$script:negative+=,$name}
RejectS496 'zero matches' {param($s)$s.candidates[0].equivalent=$false;$s.matchCount=0}
RejectS496 'two matches incl GDIScaled cannot downgrade' {param($s)$s.candidates[4].equivalent=$true;$s.matchCount=2}
RejectS496 'duplicate candidate' {param($s)$s.candidates[4].value=-1}
RejectS496 'missing candidate' {param($s)$s.candidates=@($s.candidates[0..3])}
RejectS496 'missing API comparison' {param($s)$s.candidates[0].equivalent=$null}
RejectS496 'unsupported selected candidate' {param($s)$s.candidates[0].valid=$false;$s.candidates[0].equivalent=$null}
RejectS496 'coarse guess selects other context' {param($s)$s.selectedValue=-5}
RejectS496 'unknown phase' {param($s)$s.phase='body'}
RejectS496 'unknown mode' {param($s)$s.contract='canonical'}
RejectS496 'native thread changed' {param($s)$s.nativeThreadExit=55}
RejectS496 'stale effective context' {param($s)$s.currentEqualsInitial=$false}
RejectS496 'invalid initial context' {param($s)$s.initial.valid=$false}
RejectS496 'string API flag' {param($s)$s.currentEqualsAnchor='true'}
function RejectR496([string]$name,[scriptblock]$change){$s=S496;$b=B496;$raw=R496;$g=@{setup=$true;old=$true;canonical=$true;awareness=0;thread=42};&$change $b $raw $g;$failed=$false;try{Assert-CanonicalRestore496 $b $raw $s $g.setup $g.old $g.canonical $g.awareness $g.thread}catch{$failed=$true};if(!$failed){throw "Restore accepted: $name"};$script:negative+=,$name}
RejectR496 'inside old opaque equality false ALWAYS FAIL' {param($b,$r,$g)$b.afterEqualsOriginalOld=$false}
RejectR496 'outside old opaque equality false ALWAYS FAIL' {param($b,$r,$g)$g.old=$false}
RejectR496 'canonical equality false even same awareness' {param($b,$r,$g)$b.afterEqualsAnchor=$false}
RejectR496 'outside canonical equality false' {param($b,$r,$g)$g.canonical=$false}
RejectR496 'failed setup raw cleanup NEVER qualifies' {param($b,$r,$g)$g.setup=$false}
RejectR496 'failed setter' {param($b,$r,$g)$r.callSucceeded=$false}
RejectR496 'invalid returned context' {param($b,$r,$g)$r.previousReturn.valid=$false}
RejectR496 'after awareness differs' {param($b,$r,$g)$b.after.awareness=1}
RejectR496 'outside awareness differs' {param($b,$r,$g)$g.awareness=1}
RejectR496 'outside thread differs' {param($b,$r,$g)$g.thread=55}
RejectR496 'binding thread differs' {param($b,$r,$g)$b.nativeThreadExit=55}
RejectR496 'unknown restore phase' {param($b,$r,$g)$b.phase='retry'}
RejectR496 'missing raw after request equality' {param($b,$r,$g)$r.afterEqualsRequested=$false}
RejectR496 'outside old boolean string cannot become true' {param($b,$r,$g)$g.old='false'}
$failed=$false;try{$b=B496 'initial';$b.previousEqualsAnchor=$false;Assert-CanonicalInitial496 $b (R496 'initial') (S496)}catch{$failed=$true};if(!$failed){throw 'Inconsistent previous accepted'};$negative+=,'Initial previous mismatches anchor before body'
$failed=$false;try{$b=B496 'initial';$b.beforeEqualsAnchor=$false;Assert-CanonicalInitial496 $b (R496 'initial') (S496)}catch{$failed=$true};if(!$failed){throw 'Inconsistent before accepted'};$negative+=,'Initial before mismatches anchor before body'
$failed=$false;try{Assert-CanonicalSelection496 $null}catch{$failed=$true};if(!$failed){throw 'Historical missing matrix accepted'};$negative+=,'Historical R6 has no candidate matrix, never retroactive PASS'
@{passed=$true;nativeApisInvoked=$false;positiveModels=$positive;negativeModels=$negative;limits='Synthetic matrices/records only, not actual uniqueness or native restore proof. Oldeqfalse always FAIL; source/runtime remains disabled.'}|ConvertTo-Json -Depth 10
