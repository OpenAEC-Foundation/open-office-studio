Set-StrictMode -Version Latest
# Pure record policy. No native calls, input or context changes.
function Assert-DpiTransition496($record,[uint32]$expectedThread=0) {
 if(!$record -or !$record.callAttempted -or !$record.callSucceeded -or !$record.lastErrorCleared){throw 'DPI setter result missing, skipped or failed'}
 foreach($flag in @('callAttempted','callSucceeded','lastErrorCleared','sameNativeThread','beforeEqualsPrevious','afterEqualsRequested')){if($record.$flag -isnot [bool]){throw 'DPI observation must contain actual boolean flags'}}
 if($record.lastErrorBefore -ne 0 -or $null -eq $record.lastErrorCached -or $record.lastErrorCached -lt 0 -or $null -eq $record.lastErrorNative -or $record.lastErrorNative -eq [uint32]::MaxValue){throw 'Immediate last-error observations missing/incomplete'}
 if(!$record.sameNativeThread -or $record.nativeThreadBefore -le 0 -or $record.nativeThreadBefore -ne $record.nativeThreadEntry -or $record.nativeThreadBefore -ne $record.nativeThreadAfter -or $record.nativeThreadBefore -ne $record.nativeThreadExit){throw 'DPI transition must occur entirely on one native caller thread'}
 if($expectedThread -and $record.nativeThreadBefore -ne $expectedThread){throw 'DPI scope changed native caller thread'}
 foreach($token in @($record.before,$record.requested,$record.previousReturn,$record.after)){if(!$token -or $token.valid -isnot [bool] -or !$token.valid -or $null -eq $token.rawSigned -or $token.rawHex -cnotmatch '^[0-9A-F]{16}$' -or $null -eq $token.awareness){throw 'DPI context token missing/invalid/incomplete'}}
 if(!$record.beforeEqualsPrevious -or !$record.afterEqualsRequested){throw 'DPI API equivalence must confirm previous and requested states'}
 # Opaque raw values and coarse awareness are diagnostic only. Never compare them for acceptance.
}
function Get-DpiEvidence496($initial,$restore,[bool]$outsideRestoreEquivalent) {
 if(!$initial -or !$restore){return 'RESTORE_UNKNOWN_FAIL'}
 try{Assert-DpiTransition496 $initial;Assert-DpiTransition496 $restore $initial.nativeThreadBefore;if(!$outsideRestoreEquivalent){throw 'Original strict outside restore comparison failed'};return 'RESTORE_CONFIRMED_SCOPE_ONLY'}catch{return 'RESTORE_FAILED_OR_INCOMPLETE'}
}
function Resolve-DpiErrors496([string]$primaryError,[object[]]$cleanupErrors) {
 $items=@($cleanupErrors);if($primaryError){return @{passed=$false;primaryKind='body';primary=$primaryError;cleanup=$items}}
 if($items.Count){return @{passed=$false;primaryKind='cleanup';primary=[string]$items[0];cleanup=$items}}
 return @{passed=$true;primaryKind=$null;primary=$null;cleanup=@()}
}
