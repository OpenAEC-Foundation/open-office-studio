Set-StrictMode -Version Latest
# Pure audit policy: no native access and no input in this file.
function Assert-Modal496($a, [int]$ownedPid) {
  if (!$a.complete) { throw 'Incomplete modal audit' }
  if ($a.modal.pid -ne $ownedPid -or $a.modal.hwnd -le 0 -or $a.modal.class -cne '#32770' -or $a.modal.title -cne 'Save as' -or !$a.modal.visible) { throw 'Own exact Save as modal required' }
  if ($a.root.nativeHwnd -ne $a.modal.hwnd -or $a.root.class -cne '#32770' -or $a.root.name -cne 'Save as' -or !$a.root.runtimeId) { throw 'Native/UIA modal identity mismatch' }
  if ($a.foreground -ne $a.modal.hwnd -or $a.focus.pid -ne $ownedPid -or !$a.focus.inModal) { throw 'Own foreground and native modal focus required' }
}
function Test-InModal496($n, $a, [int]$ownedPid) {
  if (!$n -or !$n.runtimeId -or $n.ancestors -notcontains $a.root.runtimeId) { return $false }
  # UIA proxy/provider PID is observed, not assumed equal to the owning HWND PID.
  if ($n.nativeHwnd -gt 0 -and ($n.nativePid -ne $ownedPid -or !$n.nativeInModal)) { return $false }
  return $true
}
function Test-Filename496($n, $a) {
  $labels=@('File name:', 'Bestandsnaam:')
  if ($labels -ccontains $n.name) { return $true }
  return @($a.nodes | Where-Object { $_.runtimeId -ceq $n.labeledBy -and $labels -ccontains $_.name }).Count -eq 1
}
function Get-ReadySave496($a, [int]$ownedPid, [string]$expectedName, [string]$requiredPath='') {
  Assert-Modal496 $a $ownedPid
  $edits=@($a.nodes | Where-Object { $_.type -ceq 'Edit' -and $_.enabled -and !$_.offscreen -and !$_.password -and $_.valuePattern -and !$_.readonly -and (Test-InModal496 $_ $a $ownedPid) -and (Test-Filename496 $_ $a) })
  $buttons=@($a.nodes | Where-Object { $_.type -ceq 'Button' -and $_.name -cin @('Save','Opslaan') -and $_.enabled -and !$_.offscreen -and $_.invokePattern -and (Test-InModal496 $_ $a $ownedPid) })
  if ($edits.Count -gt 1 -or $buttons.Count -gt 1) { throw 'Ambiguous filename field or Save button' }
  if ($edits.Count -ne 1 -or $buttons.Count -ne 1) { return $null }
  $field=$edits[0];$save=$buttons[0]
  if ($requiredPath) { if ($field.value -cne $requiredPath) { throw 'Typed path did not read back exactly' } }
  elseif ($field.value -cne $expectedName -and $field.value -cne [IO.Path]::GetFileNameWithoutExtension($expectedName)) { throw 'Unexpected initial filename' }
  if (!$a.focused -or $a.focused.runtimeId -cne $field.runtimeId -or !$a.focused.hasFocus -or !(Test-InModal496 $a.focused $a $ownedPid)) { return @{ state='NEEDS_FILENAME_FOCUS';fieldId=$field.runtimeId;saveId=$save.runtimeId } }
  return @{state='READY';fieldId=$field.runtimeId;saveId=$save.runtimeId;providerPid=$field.providerPid;nativeFocus=$a.focus.hwnd}
}
