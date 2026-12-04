$ErrorActionPreference='Stop';Set-StrictMode -Version Latest
. "$PSScriptRoot/dpi-policy.ps1"
function Model496 {
 $token=@{rawSigned=34;rawHex='0000000000000022';valid=$true;awareness=2}
 return @{phase='synthetic';nativeThreadEntry=42;nativeThreadBefore=42;nativeThreadAfter=42;nativeThreadExit=42;expectedThread=42;before=$token.Clone();requested=$token.Clone();previousReturn=$token.Clone();after=$token.Clone();callAttempted=$true;callSucceeded=$true;sameNativeThread=$true;lastErrorCleared=$true;lastErrorBefore=0;lastErrorCached=0;lastErrorNative=0;beforeEqualsPrevious=$true;afterEqualsRequested=$true}
}
$negative=@();$positive=@()
function Reject496([string]$name,[scriptblock]$mutate){$v=Model496;&$mutate $v;$failed=$false;try{Assert-DpiTransition496 $v 42}catch{$failed=$true};if(!$failed){throw "Synthetic DPI counterexample accepted: $name"};$script:negative+=,$name}
$v=Model496;Assert-DpiTransition496 $v 42;$positive+=,'complete synthetic transition'
$v=Model496;$v.before.rawHex='FFFFFFFFFFFFFFFE';$v.before.rawSigned=-2;$v.previousReturn.rawHex='0000000000000012';$v.previousReturn.rawSigned=18;$v.requested.rawHex='FFFFFFFFFFFFFFFC';$v.requested.rawSigned=-4;$v.after.rawHex='0000000000000022';Assert-DpiTransition496 $v 42;$positive+=,'different opaque flags accepted only with valid tokens and actual API-equivalence true'
Reject496 'same coarse awareness but API equivalence false' {param($v)$v.afterEqualsRequested=$false}
Reject496 'previous state not equivalent to returned context' {param($v)$v.beforeEqualsPrevious=$false}
Reject496 'failed setter' {param($v)$v.callSucceeded=$false}
Reject496 'setter skipped on wrong caller thread' {param($v)$v.callAttempted=$false}
Reject496 'last error reset absent' {param($v)$v.lastErrorCleared=$false}
Reject496 'last error clear not observed' {param($v)$v.lastErrorBefore=5}
Reject496 'cached last error missing' {param($v)$v.lastErrorCached=$null}
Reject496 'native last error not captured' {param($v)$v.lastErrorNative=[uint32]::MaxValue}
Reject496 'string equivalent is not an API boolean' {param($v)$v.afterEqualsRequested='true'}
Reject496 'same-thread flag false' {param($v)$v.sameNativeThread=$false}
Reject496 'before thread differs' {param($v)$v.nativeThreadBefore=7}
Reject496 'after thread differs' {param($v)$v.nativeThreadAfter=7}
Reject496 'exit thread differs' {param($v)$v.nativeThreadExit=7}
Reject496 'missing native thread' {param($v)$v.nativeThreadEntry=0}
Reject496 'entire other thread differs from scope owner' {param($v)$v.nativeThreadEntry=7;$v.nativeThreadBefore=7;$v.nativeThreadAfter=7;$v.nativeThreadExit=7}
foreach($name in @('before','requested','previousReturn','after')){
 $key=$name;Reject496 "invalid $name context" {param($v)$v[$key].valid=$false}.GetNewClosure()
 Reject496 "missing $name context" {param($v)$v[$key]=$null}.GetNewClosure()
}
Reject496 'raw opaque context omitted' {param($v)$v.after.rawHex=''}
Reject496 'coarse awareness observation omitted' {param($v)$v.after.awareness=$null}
$failed=$false;try{Assert-DpiTransition496 $null}catch{$failed=$true};if(!$failed){throw 'Missing record accepted'};$negative+=,'missing whole transition'
$initial=Model496;$restore=Model496
if((Get-DpiEvidence496 $initial $restore $true) -cne 'RESTORE_CONFIRMED_SCOPE_ONLY'){throw 'Complete model not confirmed'};$positive+=,'complete two-transition scope model'
if((Get-DpiEvidence496 $initial $restore $false) -cne 'RESTORE_FAILED_OR_INCOMPLETE'){throw 'Original outside strict guard was relaxed'};$negative+=,'original outside API-equivalence false'
if((Get-DpiEvidence496 $null $restore $true) -cne 'RESTORE_UNKNOWN_FAIL'){throw 'Missing initial record accepted'};$negative+=,'missing initial record'
if((Get-DpiEvidence496 $initial $null $true) -cne 'RESTORE_UNKNOWN_FAIL'){throw 'Missing restore record accepted'};$negative+=,'missing restore record'
$resolved=Resolve-DpiErrors496 'first body exception' @('restore failed','proof write failed');if($resolved.primaryKind -cne 'body' -or $resolved.primary -cne 'first body exception' -or $resolved.cleanup.Count -ne 2){throw 'First body error masked by cleanup'};$positive+=,'first body error and both cleanup failures retained'
$resolved=Resolve-DpiErrors496 '' @('first cleanup','second cleanup');if($resolved.primaryKind -cne 'cleanup' -or $resolved.primary -cne 'first cleanup' -or $resolved.cleanup.Count -ne 2){throw 'First cleanup error/order lost'};$positive+=,'cleanup-only ordering retained'
if(!(Resolve-DpiErrors496 '' @()).passed){throw 'Clean error model rejected'};$positive+=,'no-error model'
# Original native records contain no transition diagnostics. Never fill gaps from synthetic records.
$path=Join-Path $PSScriptRoot '../../docs/tests/windows-saveas496-20261204/attempt-47315891177/raw/docx-native-saveas.json.gz'
$stream=[IO.File]::OpenRead($path);$gzip=[IO.Compression.GZipStream]::new($stream,[IO.Compression.CompressionMode]::Decompress);$memory=[IO.MemoryStream]::new()
try{$gzip.CopyTo($memory);$bytes=$memory.ToArray()}finally{$gzip.Dispose();$stream.Dispose();$memory.Dispose()}
$sha=[Security.Cryptography.SHA256]::Create();try{$digest=([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($digest -cne '7046c6b8159578f9f3dcdea3917e55464a84a8ec71197e2a6cd4c908017e5aaa'){throw 'Actual original native proof changed'}
$actual=[Text.Encoding]::UTF8.GetString($bytes).TrimStart([char]0xfeff)|ConvertFrom-Json -AsHashtable -Depth 100
if($actual.win32.dpiRestored -ne $false -or $actual.win32.ContainsKey('dpiDiagnostics')){throw 'Historical evidence unexpectedly differs'}
$actualStatus=Get-DpiEvidence496 $null $null $false;if($actualStatus -cne 'RESTORE_UNKNOWN_FAIL'){throw 'Historical failure was accepted'}
@{passed=$true;nativeApisInvoked=$false;positiveModels=$positive;negativeModels=$negative;originalReplay=@{sha256=$digest;run=47315891177;status=$actualStatus;originalRestoreGuard=$actual.win32.dpiRestored};limits='Pure synthetic record policy and read-only original replay; no real DPI API/thread/restore claim'}|ConvertTo-Json -Depth 10
