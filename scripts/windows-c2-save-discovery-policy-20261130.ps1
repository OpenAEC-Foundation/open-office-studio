function Select-C3OwnedSaveDialog {
 param([Parameter(Mandatory)]$Audit,[Parameter(Mandatory)][int]$OwnedPid)
 $owned=@($Audit.windows | Where-Object { $_.pid -eq $OwnedPid -and $_.visible })
 $dialogs=@($owned | Where-Object { $_.class -ceq '#32770' })
 if($dialogs.Count -gt 1){throw 'MULTIPLE_OWNED_NATIVE_DIALOGS'}
 if($dialogs.Count -eq 0){return $null}
 $candidate=$dialogs[0]
 if([long]$candidate.hwnd -le 0){throw 'OWNED_DIALOG_HWND_UNQUALIFIED'}
 if($candidate.title -cnotmatch '^(Save as|Save As|Opslaan als)$'){throw 'OWNED_DIALOG_TITLE_MISMATCH'}
 if($candidate.uia.error -or $candidate.uia.pid -ne $OwnedPid -or $candidate.uia.hwnd -ne $candidate.hwnd -or $candidate.uia.class -cne '#32770' -or $candidate.uia.offscreen -or !$candidate.uia.enabled){throw 'OWNED_DIALOG_UIA_IDENTITY_UNQUALIFIED'}
 if($candidate.uia.name -cne $candidate.title){throw 'OWNED_WIN32_UIA_TITLE_MISMATCH'}
 return $candidate
}
function Get-C3MissingDialogStatus {
 param([Parameter(Mandatory)]$Audit,[Parameter(Mandatory)][int]$OwnedPid)
 if(@($Audit.windows | Where-Object { $_.pid -eq $OwnedPid }).Count -eq 0){return 'NO_OWNED_TOPLEVEL_WINDOW'}
 return 'NO_VISIBLE_OWNED_NATIVE_DIALOG'
}
