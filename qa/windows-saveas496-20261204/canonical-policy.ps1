Set-StrictMode -Version Latest
$script:CanonicalContract496='CANONICAL_AND_ORIGINAL_OPAQUE_HARD_V2'
function Assert-CanonicalToken496($t){if(!$t -or $t.valid -isnot [bool] -or !$t.valid -or $null -eq $t.rawSigned -or $t.rawHex -cnotmatch '^[0-9A-F]{16}$' -or $t.awareness -notin @(0,1,2)){throw 'Canonical token missing/invalid'}}
function Assert-CanonicalSelection496($r) {
 if(!$r -or $r.contract -cne $script:CanonicalContract496 -or $r.phase -cnotin @('pre-initial','no-input-pre-initial') -or $r.status -cne 'MATCHED_UNIQUE' -or $r.nativeThreadEntry -le 0 -or $r.nativeThreadEntry -ne $r.nativeThreadExit -or !$r.sameNativeThread -or !$r.currentEqualsInitial -or !$r.currentEqualsAnchor -or !$r.initial.valid){throw 'Unknown/ambiguous/stale canonical selection; no setter/input allowed'}
 Assert-CanonicalToken496 $r.initial;Assert-CanonicalToken496 $r.current
 foreach($flag in @('sameNativeThread','currentEqualsInitial','currentEqualsAnchor')){if($r.$flag -isnot [bool]){throw 'Missing API boolean'}}
 if($r.candidates.Count -ne 5 -or $r.matchCount -ne 1){throw 'Complete five-context selection required'}
 $values=@();$matches=@();foreach($c in $r.candidates){if($c.valid -isnot [bool] -or $c.observed -isnot [bool] -or !$c.observed -or $c.value -notin @(-1,-2,-3,-4,-5)){throw 'Missing/invalid candidate observation'};if($c.valid){if($c.equivalent -isnot [bool]){throw 'Missing API comparison'};if($c.equivalent){$matches+=,$c.value}}elseif($null -ne $c.equivalent){throw 'Unsupported candidate cannot have inferred comparison'};$values+=,$c.value}
 if(@($values|Select-Object -Unique).Count -ne 5 -or $matches.Count -ne 1 -or $matches[0] -ne $r.selectedValue){throw 'Missing/duplicate/ambiguous canonical match'}
}
function Assert-CanonicalBegin496($r,$selection,[string]$phase) {
 Assert-CanonicalSelection496 $selection
 if($phase -cnotin @('initial','no-input-initial','restore','no-input-restore') -or !$r -or $r.phase -cne $phase -or $r.contract -cne $script:CanonicalContract496 -or $r.status -cne 'BEGUN' -or $r.nativeThreadEntry -ne $selection.nativeThreadEntry -or !$r.before.valid){throw 'Unknown canonical phase or caller; no setter allowed'}
 Assert-CanonicalToken496 $r.before
 if($r.beforeEqualsAnchor -isnot [bool] -or $selection.phase -cne $(if($phase.StartsWith('no-input-')){'no-input-pre-initial'}else{'pre-initial'})){throw 'Unknown API boolean or mixed canonical phase chain'}
 if($phase -cin @('initial','no-input-initial') -and !$r.beforeEqualsAnchor){throw 'Initial effective context changed before setter'}
}
function Assert-CanonicalInitial496($r,$raw,$selection) {
 Assert-CanonicalSelection496 $selection;Assert-DpiTransition496 $raw $selection.nativeThreadEntry
 if(!$r -or $r.phase -cnotin @('initial','no-input-initial') -or $r.contract -cne $script:CanonicalContract496 -or $r.status -cne 'COMPLETE' -or !$r.sameNativeThread -or $r.nativeThreadEntry -ne $selection.nativeThreadEntry -or $r.nativeThreadExit -ne $selection.nativeThreadEntry -or !$r.beforeEqualsAnchor -or !$r.previousEqualsAnchor -or !$r.previous.valid){throw 'Initial before/previous must match canonical; cleanup cannot qualify scope'}
 Assert-CanonicalToken496 $r.before;Assert-CanonicalToken496 $r.previous
 if($raw.phase -cne $r.phase -or $selection.phase -cne $(if($r.phase.StartsWith('no-input-')){'no-input-pre-initial'}else{'pre-initial'})){throw 'Initial phase chain inconsistent'}
 foreach($flag in @('sameNativeThread','beforeEqualsAnchor','previousEqualsAnchor')){if($r.$flag -isnot [bool]){throw 'Unknown initial API boolean'}}
 if($raw.before.awareness -ne $selection.initial.awareness -or $raw.previousReturn.awareness -ne $selection.initial.awareness -or $r.before.awareness -ne $selection.initial.awareness -or $r.previous.awareness -ne $selection.initial.awareness){throw 'Initial effective awareness inconsistent'}
 # raw.beforeEqualsPrevious plus direct previous/anchor equality also binds the exact inner before snapshot.
}
function Assert-CanonicalRestore496($r,$raw,$selection,$setupReady,$outsideOldEquality,$outsideCanonicalEquality,[int]$outsideAwareness,[uint32]$outsideThread) {
 Assert-CanonicalSelection496 $selection;Assert-DpiTransition496 $raw $selection.nativeThreadEntry
 foreach($flag in @($setupReady,$outsideOldEquality,$outsideCanonicalEquality)){if($flag -isnot [bool]){throw 'Unknown outside acceptance boolean'}}
 if(!$setupReady -or !$r -or $r.phase -cnotin @('restore','no-input-restore') -or $r.contract -cne $script:CanonicalContract496 -or $r.status -cne 'COMPLETE' -or !$r.sameNativeThread -or $r.nativeThreadEntry -ne $selection.nativeThreadEntry -or $r.nativeThreadExit -ne $selection.nativeThreadEntry -or !$r.after.valid -or !$r.previous.valid -or !$r.afterEqualsAnchor -or !$r.afterEqualsOriginalOld -or !$outsideOldEquality -or !$outsideCanonicalEquality -or $r.after.awareness -ne $selection.initial.awareness -or $outsideAwareness -ne $selection.initial.awareness -or $outsideThread -ne $selection.nativeThreadEntry){throw 'V2 requires canonical AND original-old equality/awareness/thread; no fallback acceptance'}
 Assert-CanonicalToken496 $r.after;Assert-CanonicalToken496 $r.previous
 if($raw.phase -cne $r.phase -or $selection.phase -cne $(if($r.phase.StartsWith('no-input-')){'no-input-pre-initial'}else{'pre-initial'})){throw 'Restore phase chain inconsistent'}
 foreach($flag in @('sameNativeThread','afterEqualsAnchor','afterEqualsOriginalOld')){if($r.$flag -isnot [bool]){throw 'Unknown restore API boolean'}}
}
