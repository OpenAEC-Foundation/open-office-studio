Set-StrictMode -Version Latest
# Pure observation policy; no native calls or inferred DPI flags.
function Assert-ProcessDpi496($value,[uint32]$ownerThread=0,[uint32]$ownerProcess=0) {
 if(!$value -or $value.status -cne 'KNOWN' -or !$value.apiAvailable -or !$value.readAttempted -or !$value.sameNativeThread -or !$value.threadContextsEqual){throw 'Own process DPI observation UNKNOWN/incomplete; never infer context from a number'}
 foreach($flag in @('apiAvailable','readAttempted','sameNativeThread','threadContextsEqual')){if($value.$flag -isnot [bool]){throw 'Own process observation flags must be actual booleans'}}
 if($value.nativeThreadEntry -le 0 -or $value.nativeThreadEntry -ne $value.nativeThreadExit -or $value.processId -le 0 -or ($ownerThread -and $value.nativeThreadEntry -ne $ownerThread) -or ($ownerProcess -and $value.processId -ne $ownerProcess)){throw 'Own process/native thread identity mismatch'}
 foreach($token in @($value.threadBefore,$value.processContext,$value.threadAfter)){if(!$token -or $token.valid -isnot [bool] -or !$token.valid -or $null -eq $token.rawSigned -or $token.rawHex -cnotmatch '^[0-9A-F]{16}$' -or $null -eq $token.awareness){throw 'Missing/invalid own process/thread context'};if($token.awareness -notin @(0,1,2)){throw 'Unsupported awareness result is UNKNOWN'}}
 if($value.finishedUtcMs -lt $value.startedUtcMs){throw 'Invalid observation timestamps'}
 # Process default may differ from explicit thread override. Raw/enum equality is not acceptance.
}
function Assert-FrameworkIdentity496($value) {
 if(!$value -or $value.status -cne 'KNOWN' -or $value.assemblies.Count -ne 2){throw 'Actual Framework/WinForms identity UNKNOWN'}
 if($value.deadline -le $value.started -or $value.deadline -gt $value.started+1500 -or $value.finished -lt $value.started -or $value.finished -gt $value.deadline){throw 'Actual DLL identity exceeded shared bounded observation time'}
 foreach($name in @('mscorlib','System.Windows.Forms')){$rows=@($value.assemblies|Where-Object{$_.name -ceq $name});if($rows.Count -ne 1){throw 'Exactly one loaded Framework/WinForms assembly required'};$v=$rows[0];if(!$v.fullName -or !$v.assemblyVersion -or !$v.location -or !$v.fileVersion -or !$v.productVersion -or $v.bytes -le 0 -or $v.bytes -gt 33554432 -or $v.sha256 -cnotmatch '^[a-f0-9]{64}$' -or $v.fileStable -isnot [bool] -or !$v.fileStable -or !$v.mvid){throw 'Incomplete actual loaded DLL identity'}}
}
