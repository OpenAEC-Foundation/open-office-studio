$ErrorActionPreference='Stop';Set-StrictMode -Version Latest
. "$PSScriptRoot/control-policy.ps1"
$script:passed=0
function Copy-Audit496($v){return $v|ConvertTo-Json -Depth 30|ConvertFrom-Json -AsHashtable}
function Expect-Fail([scriptblock]$action){$failed=$false;try{&$action|Out-Null}catch{$failed=$true};if(!$failed){throw 'Expected refusal'};$script:passed++}
function Assert-True($v){if(!$v){throw 'Expected true'};$script:passed++}
$field=@{runtimeId='filename';ancestors=@('modal');nativeHwnd=0;nativePid=0;nativeInModal=$false;providerPid=9999;type='Edit';name='';automationId='not-1001';labeledBy='label';enabled=$true;offscreen=$false;password=$false;valuePattern=$true;readonly=$false;value='Qualified New docx.docx';hasFocus=$true;invokePattern=$false}
$button=@{runtimeId='save';ancestors=@('modal');nativeHwnd=13;nativePid=42;nativeInModal=$true;providerPid=42;type='Button';name='Save';automationId='unfixed';labeledBy='';enabled=$true;offscreen=$false;password=$false;valuePattern=$false;readonly=$true;value='';hasFocus=$false;invokePattern=$true}
$label=@{runtimeId='label';type='Text';name='File name:'}
$a=@{complete=$true;modal=@{pid=42;hwnd=10;class='#32770';title='Save as';visible=$true};root=@{nativeHwnd=10;class='#32770';name='Save as';runtimeId='modal'};foreground=10;focus=@{hwnd=12;pid=42;inModal=$true};nodes=@($label,$field,$button);focused=$field}
Assert-True ((Get-ReadySave496 $a 42 'Qualified New docx.docx').state -ceq 'READY')
$v=Copy-Audit496 $a;$v.nodes[1].providerPid=42;Assert-True ((Get-ReadySave496 $v 42 'Qualified New docx.docx').state -ceq 'READY')
$v=Copy-Audit496 $a;$v.focused=$null;Assert-True ((Get-ReadySave496 $v 42 'Qualified New docx.docx').state -ceq 'NEEDS_FILENAME_FOCUS')
foreach($mutation in @({param($v)$v.complete=$false},{param($v)$v.modal.pid=77},{param($v)$v.modal.title='Different dialog'},{param($v)$v.foreground=12},{param($v)$v.focus.inModal=$false},{param($v)$v.root.nativeHwnd=999},{param($v)$v.nodes[1].value='another.docx'})){$v=Copy-Audit496 $a;&$mutation $v;Expect-Fail {Get-ReadySave496 $v 42 'Qualified New docx.docx'}}
foreach($mutation in @({param($v)$v.nodes[1].ancestors=@('foreign')},{param($v)$v.nodes[1].nativeHwnd=15;$v.nodes[1].nativePid=88},{param($v)$v.nodes[1].labeledBy='foreign'},{param($v)$v.nodes[1].password=$true},{param($v)$v.nodes[1].readonly=$true},{param($v)$v.nodes[1].offscreen=$true},{param($v)$v.nodes[1].valuePattern=$false},{param($v)$v.nodes[2].invokePattern=$false})){$v=Copy-Audit496 $a;&$mutation $v;Assert-True ($null -eq (Get-ReadySave496 $v 42 'Qualified New docx.docx'))}
$v=Copy-Audit496 $a;$v.nodes+=,(Copy-Audit496 $field);Expect-Fail {Get-ReadySave496 $v 42 'Qualified New docx.docx'}
$v=Copy-Audit496 $a;$v.nodes[1].value='C:\owned\Qualified New docx.docx';$v.focused=$v.nodes[1];Assert-True ((Get-ReadySave496 $v 42 'Qualified New docx.docx' 'C:\owned\Qualified New docx.docx').state -ceq 'READY');Expect-Fail {Get-ReadySave496 $v 42 'Qualified New docx.docx' 'C:\foreign\other.docx'}
@{passed=$script:passed;runtime='pure synthetic audit policy; no nativeAPI/input/app';status='PASS'}|ConvertTo-Json -Compress
