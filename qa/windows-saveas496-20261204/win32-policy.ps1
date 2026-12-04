Set-StrictMode -Version Latest
# Pure policy only. These functions never call a native API or perform input.
function Get-Win32Shape496($a,[int]$ownedPid) {
 Assert-Modal496 $a $ownedPid
 $hosts=@($a.nodes|Where-Object{$_.nativeHwnd -gt 0 -and $_.class -ceq 'AppControlHost' -and $_.enabled -and !$_.offscreen -and $_.name -cin @('File name:','Bestandsnaam:') -and (Test-InModal496 $_ $a $ownedPid) -and (Test-Filename496 $_ $a)})
 if($hosts.Count -ne 1){throw 'Exactly one labelled native filename host required'};$hostNode=$hosts[0]
 $labels=@($a.nodes|Where-Object{$_.runtimeId -ceq $hostNode.labeledBy -and $_.type -ceq 'Text' -and $_.class -ceq 'CIDLabel' -and $_.name -ceq $hostNode.name -and !$_.offscreen -and (Test-InModal496 $_ $a $ownedPid)})
 if($labels.Count -ne 1){throw 'Filename host must reference one matching own semantic label'}
 $nativeHost=@($a.win32|Where-Object{$_.hwnd -eq $hostNode.nativeHwnd -and $_.pid -eq $ownedPid -and $_.class -ceq 'ComboBox' -and $_.visible -and $_.enabled -and $_.parentChain -contains $a.modal.hwnd})
 if($nativeHost.Count -ne 1){throw 'Filename semantic host must join one own visible/enabled native ComboBox'}
 $fields=@($a.win32|Where-Object{$_.pid -eq $ownedPid -and $_.class -ceq 'Edit' -and $_.visible -and $_.enabled -and $_.parentChain.Count -gt 0 -and $_.parentChain[0] -eq $hostNode.nativeHwnd -and $_.parentChain -contains $a.modal.hwnd})
 if($fields.Count -ne 1){throw 'Exactly one native Edit directly below semantic filename host required'};$field=$fields[0]
 $fieldUia=@($a.nodes|Where-Object{$_.nativeHwnd -eq $field.hwnd -and $_.class -ceq 'Edit' -and (Test-InModal496 $_ $a $ownedPid)})
 if($fieldUia.Count -ne 1 -or $a.focus.hwnd -ne $field.hwnd -or !$a.focused -or $a.focused.runtimeId -cne $fieldUia[0].runtimeId -or !$a.focused.hasFocus){throw 'Actual native and UIA focus must already be on the identified Edit; no rescue'}
 $buttons=@($a.win32|Where-Object{$_.pid -eq $ownedPid -and $_.class -ceq 'Button' -and $_.visible -and $_.enabled -and $_.title -cin @('&Save','Save','&Opslaan','Opslaan') -and $_.parentChain.Count -gt 0 -and $_.parentChain[0] -eq $a.modal.hwnd})
 if($buttons.Count -ne 1){throw 'Exactly one own native Save button required'};$button=$buttons[0]
 $buttonUia=@($a.nodes|Where-Object{$_.nativeHwnd -eq $button.hwnd -and $_.class -ceq 'Button' -and $_.name -cin @('Save','Opslaan') -and (Test-InModal496 $_ $a $ownedPid)})
 if($buttonUia.Count -ne 1){throw 'Native Save must have matching own UIA label/ancestor evidence'}
 return @{lane='WIN32_COMMON_FILE_DIALOG_V1';state='OBSERVATIONS_REQUIRED';modalHwnd=[long]$a.modal.hwnd;hostHwnd=[long]$hostNode.nativeHwnd;fieldHwnd=[long]$field.hwnd;saveHwnd=[long]$button.hwnd;fieldId=$fieldUia[0].runtimeId;saveId=$buttonUia[0].runtimeId;hostId=$hostNode.runtimeId;labelId=$hostNode.labeledBy}
}
function Assert-Win32Node496($n,[long]$hwnd,[int]$ownedPid,[long]$root,[long]$parent,[string]$class) {
 if($n.hwnd -ne $hwnd -or $n.pid -ne $ownedPid -or $n.root -ne $root -or $n.parent -ne $parent -or $n.class -cne $class -or !$n.visible -or !$n.enabled -or !$n.styleReadSucceeded){throw 'Fresh native HWND/PID/root/parent/class/style/visibility mismatch'}
 if(($n.style -band 0x40000000) -eq 0 -or ($n.style -band 0x10000000) -eq 0 -or ($n.style -band 0x08000000) -ne 0){throw 'Native control must be a visible/enabled child'}
}
function Assert-Inside496($point,$rect,[int]$margin=0) {if($rect.right-$rect.left -lt 12 -or $rect.bottom-$rect.top -lt 12 -or $point.x -lt $rect.left+$margin -or $point.x -ge $rect.right-$margin -or $point.y -lt $rect.top+$margin -or $point.y -ge $rect.bottom-$margin){throw 'Physical point outside qualified button interior'}}
function Assert-Win32ControlStyles496($field,$save) {
 if(($field.style -band (0x0020 -bor 0x0800 -bor 0x0004 -bor 0x0008 -bor 0x0010 -bor 0x2000)) -ne 0){throw 'Unsupported native Edit style'}
 if(($save.style -band 0x000f) -notin @(0,1)){throw 'Only qualified push/default-push Save buttons supported'}
 if($save.caption -cnotin @('&Save','Save','&Opslaan','Opslaan')){throw 'Fresh native Save caption mismatch'}
}
function Get-Win32Ready496($a,$o,[int]$ownedPid,[string]$expectedCreation,[string]$expectedName,[string]$target,[string]$phase='initial',$previous=$null) {
 $shape=Get-Win32Shape496 $a $ownedPid
 # Actual retained audits end here. Never invent missing native capabilities/readbacks.
 if($null -eq $o){return $shape}
 if($phase -cnotin @('initial','selected','typed','click')){throw 'Unknown native phase'}
 if($o.actualCreationUtc -cne $expectedCreation -or !$expectedCreation -or !$o.dpiPhysical -or !$o.noModifiersOrButtons -or $o.targetExists){throw 'Owned lifetime/DPI/input-state/absent-target proof required'}
 if($o.windowDpi -le 0 -or $o.virtualScreen.Count -ne 4 -or $o.virtualScreen[2] -lt 2 -or $o.virtualScreen[3] -lt 2){throw 'Actual window DPI and physical virtual-screen metrics required'}
 if($o.finalForeground -ne $shape.modalHwnd -or $o.finalFocus.hwnd -ne $shape.fieldHwnd -or $o.finalFocus.pid -ne $ownedPid -or $o.finalFocus.root -ne $shape.modalHwnd){throw 'Fresh final native foreground/focus fence required'}
 Assert-Win32Node496 $o.field $shape.fieldHwnd $ownedPid $shape.modalHwnd $shape.hostHwnd 'Edit'
 Assert-Win32Node496 $o.save $shape.saveHwnd $ownedPid $shape.modalHwnd $shape.modalHwnd 'Button'
 # Single-line ordinary text Edit: no password, readonly, multiline, forced casing or numbers-only.
 Assert-Win32ControlStyles496 $o.field $o.save
 if(!$o.text.succeeded -or $o.text.capacity -ne 1024 -or $o.text.timeoutMs -le 0 -or $o.text.timeoutMs -gt 250 -or $o.text.count -le 0 -or $o.text.count -ge 1023 -or $o.text.value.Length -ne $o.text.count -or $o.text.value.Contains([char]0)){throw 'Bounded complete native text read required'}
 $value=$o.text.value
 if($phase -cin @('initial','selected')){if($value -cne $expectedName -and $value -cne [IO.Path]::GetFileNameWithoutExtension($expectedName)){throw 'Native initial filename mismatch'}}elseif($value -cne $target){throw 'Native full target readback mismatch'}
 if(!$o.selection.succeeded -or $o.selection.timeoutMs -le 0 -or $o.selection.timeoutMs -gt 250 -or $o.selection.start -lt 0 -or $o.selection.end -lt $o.selection.start -or $o.selection.end -gt $value.Length -or $value.Length -ge 65535){throw 'Packed null-pointer native selection must be valid and bounded'}
 if($phase -ceq 'selected' -and ($o.selection.start -ne 0 -or $o.selection.end -ne $value.Length)){throw 'CtrlA must actually select the complete initial filename'}
 if(!$o.save.rectSucceeded -or !$o.modalRectSucceeded -or $o.save.rect.left -lt $o.modalRect.left -or $o.save.rect.top -lt $o.modalRect.top -or $o.save.rect.right -gt $o.modalRect.right -or $o.save.rect.bottom -gt $o.modalRect.bottom){throw 'Qualified physical Save rectangle inside modal required'}
 Assert-Inside496 $o.plannedPoint $o.save.rect 3
 if($o.save.rect.left -lt $o.virtualScreen[0] -or $o.save.rect.top -lt $o.virtualScreen[1] -or $o.save.rect.right -gt $o.virtualScreen[0]+$o.virtualScreen[2] -or $o.save.rect.bottom -gt $o.virtualScreen[1]+$o.virtualScreen[3]){throw 'Save client rectangle must be on the physical virtual screen before path input'}
 if($previous){foreach($k in @('modalHwnd','hostHwnd','fieldHwnd','saveHwnd','fieldId','saveId','hostId','labelId')){if($shape[$k] -cne $previous[$k]){throw 'Native control identity/semantic graph changed'}}}
 if($phase -ceq 'click'){Assert-Inside496 $o.cursor $o.save.rect 3;if($o.hitHwnd -ne $shape.saveHwnd -or [Math]::Abs($o.cursor.x-$o.plannedPoint.x) -gt 2 -or [Math]::Abs($o.cursor.y-$o.plannedPoint.y) -gt 2){throw 'Actual physical cursor/hit-test must resolve to exact Save button'}}
 $shape.state='READY';$shape.phase=$phase;return $shape
}
