$ErrorActionPreference='Stop';Set-StrictMode -Version Latest
. "$PSScriptRoot/control-policy.ps1";. "$PSScriptRoot/win32-policy.ps1"
function Copy-AuditWin32($value){return [Management.Automation.PSSerializer]::Deserialize([Management.Automation.PSSerializer]::Serialize($value,100))}
$rawPath=Join-Path $PSScriptRoot '../../docs/tests/windows-saveas496-20261204/attempt-47307900560/raw/docx-native-saveas.json.gz'
$stream=[IO.File]::OpenRead($rawPath);$gzip=[IO.Compression.GZipStream]::new($stream,[IO.Compression.CompressionMode]::Decompress);$memory=[IO.MemoryStream]::new()
try{$gzip.CopyTo($memory);$bytes=$memory.ToArray()}finally{$gzip.Dispose();$stream.Dispose();$memory.Dispose()}
$sha=[Security.Cryptography.SHA256]::Create();try{$digest=([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($digest -cne '26361bba261ed277d4e306e7a1695e1be4227fb2c77829638cf2e1510cae997b'){throw 'Actual retained audit identity changed'}
$actual=[Text.Encoding]::UTF8.GetString($bytes).TrimStart([char]0xfeff)|ConvertFrom-Json -AsHashtable -Depth 100
$replayed=0;foreach($audit in $actual.audits){$r=Get-Win32Ready496 $audit $null 9356 'not-used-without-observations' 'Qualified New docx.docx' 'not-used';if($r.state -cne 'OBSERVATIONS_REQUIRED'){throw 'Actual missing native observations must never become ready'};if($null -ne (Get-ReadySave496 $audit 9356 'Qualified New docx.docx')){throw 'Old UIA lane must remain refused'};$replayed++}
if($replayed -ne 28){throw 'Expected all28 actual audits'}
# The following complete observation model is synthetic, never a claim about actual missing capabilities.
$a=Copy-AuditWin32 $actual.audits[-1];$shape=Get-Win32Shape496 $a 9356;$life='2026-12-04T09:39:29.0000000Z';$target='C:\synthetic\Qualified New docx.docx';$initial='Qualified New docx'
$o=@{modelOnly=$true;actualCreationUtc=$life;dpiPhysical=$true;windowDpi=96;virtualScreen=@(0,0,1200,900);noModifiersOrButtons=$true;targetExists=$false;finalForeground=$shape.modalHwnd;finalFocus=@{hwnd=$shape.fieldHwnd;pid=9356;root=$shape.modalHwnd};field=@{hwnd=$shape.fieldHwnd;pid=9356;root=$shape.modalHwnd;parent=$shape.hostHwnd;class='Edit';visible=$true;enabled=$true;styleReadSucceeded=$true;style=[uint32]0x50010080;caption=''};save=@{hwnd=$shape.saveHwnd;pid=9356;root=$shape.modalHwnd;parent=$shape.modalHwnd;class='Button';visible=$true;enabled=$true;styleReadSucceeded=$true;style=[uint32]0x50010001;caption='&Save';rectSucceeded=$true;rect=@{left=800;top=700;right=900;bottom=735}};text=@{succeeded=$true;capacity=1024;timeoutMs=250;count=$initial.Length;value=$initial};selection=@{succeeded=$true;timeoutMs=250;start=0;end=$initial.Length};modalRectSucceeded=$true;modalRect=@{left=0;top=0;right=1000;bottom=800};plannedPoint=@{x=850;y=717};cursor=@{x=850;y=717};hitHwnd=$shape.saveHwnd}
$positive=0;$negative=@()
foreach($phase in @('initial','selected','typed','click')){$v=Copy-AuditWin32 $o;if($phase -cin @('typed','click')){$v.text.value=$target;$v.text.count=$target.Length;$v.selection.start=$target.Length;$v.selection.end=$target.Length};$r=Get-Win32Ready496 $a $v 9356 $life 'Qualified New docx.docx' $target $phase $shape;if($r.state -cne 'READY'){throw 'Complete synthetic model expected ready'};$positive++}
function Reject-Win32([string]$name,[scriptblock]$mutate,[string]$phase='initial'){
 $aa=Copy-AuditWin32 $a;$oo=Copy-AuditWin32 $o;if($phase -cin @('typed','click')){$oo.text.value=$target;$oo.text.count=$target.Length;$oo.selection.start=$target.Length;$oo.selection.end=$target.Length};&$mutate $aa $oo
 $failed=$false;try{Get-Win32Ready496 $aa $oo 9356 $life 'Qualified New docx.docx' $target $phase $shape|Out-Null}catch{$failed=$true};if(!$failed){throw "Counterexample accepted: $name"};$script:negative+=,$name
}
Reject-Win32 'duplicate semantic host' {param($a,$o)$a.nodes+=,(Copy-AuditWin32 ($a.nodes|Where-Object{$_.automationId -ceq 'FileNameControlHost'}))}
Reject-Win32 'wrong label relationship' {param($a,$o)($a.nodes|Where-Object{$_.automationId -ceq 'FileNameControlHost'}).labeledBy='foreign'}
Reject-Win32 'wrong native filename parent' {param($a,$o)($a.win32|Where-Object{$_.hwnd -eq 66294}).parentChain[0]=777}
Reject-Win32 'native focused wrong field' {param($a,$o)$a.focus.hwnd=777}
Reject-Win32 'late native focus loss' {param($a,$o)$o.finalFocus.hwnd=777}
Reject-Win32 'late foreground loss' {param($a,$o)$o.finalForeground=777}
Reject-Win32 'native PID mismatch' {param($a,$o)$o.field.pid=777}
Reject-Win32 'native root mismatch' {param($a,$o)$o.field.root=777}
Reject-Win32 'native class mismatch' {param($a,$o)$o.field.class='Other'}
Reject-Win32 'process lifetime mismatch' {param($a,$o)$o.actualCreationUtc='different'}
Reject-Win32 'hidden native control' {param($a,$o)$o.field.visible=$false}
Reject-Win32 'disabled native control' {param($a,$o)$o.field.enabled=$false}
Reject-Win32 'unknown style read' {param($a,$o)$o.field.styleReadSucceeded=$false}
Reject-Win32 'readonly Edit' {param($a,$o)$o.field.style=$o.field.style -bor 0x800}
Reject-Win32 'password Edit' {param($a,$o)$o.field.style=$o.field.style -bor 0x20}
Reject-Win32 'multiline Edit' {param($a,$o)$o.field.style=$o.field.style -bor 0x4}
Reject-Win32 'forced case Edit' {param($a,$o)$o.field.style=$o.field.style -bor 0x8}
Reject-Win32 'unreviewed split button' {param($a,$o)$o.save.style=0x5001000c}
Reject-Win32 'fresh Save caption mismatch' {param($a,$o)$o.save.caption='Open'}
Reject-Win32 'native text timeout' {param($a,$o)$o.text.succeeded=$false}
Reject-Win32 'native text uplifted timeout' {param($a,$o)$o.text.timeoutMs=251}
Reject-Win32 'native text truncation' {param($a,$o)$o.text.count=1023}
Reject-Win32 'native initial text mismatch' {param($a,$o)$o.text.value='other';$o.text.count=5}
Reject-Win32 'selection read failed' {param($a,$o)$o.selection.succeeded=$false}
Reject-Win32 'selection overflow' {param($a,$o)$o.selection.end=65535}
Reject-Win32 'CtrlA incomplete selection' {param($a,$o)$o.selection.start=1} 'selected'
Reject-Win32 'existing target' {param($a,$o)$o.targetExists=$true}
Reject-Win32 'unknown DPI mapping' {param($a,$o)$o.dpiPhysical=$false}
Reject-Win32 'missing window DPI' {param($a,$o)$o.windowDpi=0}
Reject-Win32 'unknown virtual screen' {param($a,$o)$o.virtualScreen=@(0,0,0,0)}
Reject-Win32 'Save rectangle off physical screen' {param($a,$o)$o.virtualScreen=@(0,0,850,900)}
Reject-Win32 'pressed modifier or button' {param($a,$o)$o.noModifiersOrButtons=$false}
Reject-Win32 'Save rect outside modal' {param($a,$o)$o.save.rect.right=1100}
Reject-Win32 'full target readback mismatch' {param($a,$o)$o.text.value='wrong';$o.text.count=5;$o.selection.start=5;$o.selection.end=5} 'typed'
Reject-Win32 'physical pointer hits other HWND' {param($a,$o)$o.hitHwnd=777} 'click'
Reject-Win32 'physical cursor outside button' {param($a,$o)$o.cursor.x=100} 'click'
Reject-Win32 'stale physical cursor inside wrong position' {param($a,$o)$o.cursor.x=810} 'click'
Reject-Win32 'changed semantic label graph' {param($a,$o)$hostNode=$a.nodes|Where-Object{$_.automationId -ceq 'FileNameControlHost'};$oldLabel=$hostNode.labeledBy;($a.nodes|Where-Object{$_.runtimeId -ceq $oldLabel}).runtimeId='newlabel';$hostNode.labeledBy='newlabel'}
@{status='PASS';scope='Pure policy and immutable retained audit replay; no PInvoke/UI/input or Windows capability/trust claim';actualAuditsReadinessMissing=$replayed;oldStrictUiaRefusals=$replayed;syntheticCompleteModelsPassed=$positive;negativeCount=$negative.Count;refused=$negative}|ConvertTo-Json -Depth 8 -Compress
