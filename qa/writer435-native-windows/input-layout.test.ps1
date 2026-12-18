# Compile and exercise only pure structure/fixture builders. No Win32 function is invoked.
$ErrorActionPreference='Stop'
Add-Type -Path "$PSScriptRoot/native-input.cs"
if([IntPtr]::Size -ne 8 -or [Runtime.InteropServices.Marshal]::SizeOf([type][Native435.Driver+Input]) -ne 40){throw 'INPUT x64 size mismatch'}
if([Runtime.InteropServices.Marshal]::OffsetOf([type][Native435.Driver+Input],'data').ToInt32() -ne 8){throw 'INPUT union offset mismatch'}
if([Runtime.InteropServices.Marshal]::SizeOf([type][Native435.Driver+KeyboardInput]) -ne 24){throw 'KEYBDINPUT x64 size mismatch'}
if([Runtime.InteropServices.Marshal]::OffsetOf([type][Native435.Driver+KeyboardInput],'extra').ToInt32() -ne 16){throw 'KEYBDINPUT extra-info offset mismatch'}
$pre=[Native435.Driver]::Build('preflight');$pair=[Native435.Driver]::Build('canonical')
if($pre.Count -ne 26 -or $pair.Count -ne 22){throw 'Fixed input count mismatch'}
for($i=0;$i -lt 9;$i++){
 if($pair[2*$i].data.keyboard.scan -ne [int]'CONTROL: '[$i] -or $pair[2*$i].data.keyboard.flags -ne 4 -or $pair[2*$i+1].data.keyboard.flags -ne 6 -or $pair[2*$i].data.keyboard.vk -ne 0){throw 'Prefix unicode input order mismatch'}
}
$expected=@(@(17,0),@(86,0),@(86,2),@(17,2))
for($i=0;$i -lt 4;$i++){if($pair[18+$i].data.keyboard.vk -ne $expected[$i][0] -or $pair[18+$i].data.keyboard.flags -ne $expected[$i][1]){throw 'CtrlV down/up order mismatch'}}
foreach($n in @(0,18,22)){if([Native435.Driver]::OwnReleases($pair,$n).Length -ne 0){throw 'Invented key cleanup'}}
$unicode=[Native435.Driver]::OwnReleases($pair,1);if($unicode.Length -ne 1 -or $unicode[0].data.keyboard.scan -ne 67 -or $unicode[0].data.keyboard.flags -ne 6){throw 'Partial Unicode cleanup mismatch'}
$ctrl=[Native435.Driver]::OwnReleases($pair,19);if($ctrl.Length -ne 1 -or $ctrl[0].data.keyboard.vk -ne 17 -or $ctrl[0].data.keyboard.flags -ne 2){throw 'Own Control cleanup mismatch'}
$both=[Native435.Driver]::OwnReleases($pair,20);if($both.Length -ne 2 -or $both[0].data.keyboard.vk -ne 86 -or $both[1].data.keyboard.vk -ne 17){throw 'Own reverse key cleanup mismatch'}
$last=[Native435.Driver]::OwnReleases($pair,21);if($last.Length -ne 1 -or $last[0].data.keyboard.vk -ne 17){throw 'Completed V must not be released again'}
$refused=$false;try{[Native435.Driver]::Build('arbitrary') | Out-Null}catch{$refused=$true};if(-not $refused){throw 'Unexpected generic input fixture accepted'}
function SyntheticWindow([long]$handle,[string]$title,[long]$owner=0){$w=[Native435.Driver+WindowObservation]::new();$w.hwnd=$handle;$w.root=$handle;$w.owner=$owner;$w.pid=123;$w.thread=12;$w.visible=$true;$w.enabled=$true;$w.rectRead=$true;$w.right=1024;$w.bottom=768;$w.className='synthetic';$w.caption=$title;return $w}
$title='writer435.docx '+[char]0x2014+' Open Office Studio (Text)'
$doc=SyntheticWindow 456 $title;$aux=SyntheticWindow 789 'synthetic helper' 456;$other=SyntheticWindow 890 'synthetic helper2'
$c=[Native435.Driver]::SelectCandidates(@($doc,$aux,$other),123);if($c.Length -ne 1 -or $c[0] -ne 456){throw 'Unique document-root selection failed with auxiliary windows'}
$duplicate=SyntheticWindow 789 $title;$c=[Native435.Driver]::SelectCandidates(@($doc,$duplicate,$other),123);if($c.Length -ne 2){throw 'Ambiguous document roots were silently selected'}
$doc.owner=789;if([Native435.Driver]::SelectCandidates(@($doc,$aux,$other),123).Length -ne 0){throw 'Owned popup cannot be a document root'};$doc.owner=0
$doc.caption='another.docx '+[char]0x2014+' Open Office Studio (Text)';if([Native435.Driver]::SelectCandidates(@($doc,$aux,$other),123).Length -ne 0){throw 'Wrong document title accepted'}
$dirty='writer435.docx '+[char]0x2022+' '+[char]0x2014+' Open Office Studio (Text)';$doc.caption=$dirty;if([Native435.Driver]::SelectCandidates(@($doc,$aux,$other),123).Length -ne 1){throw 'Source-qualified dirty-title variant rejected'}
$a=[Native435.Driver+Activation]::new()
$a.x=200;$a.y=300;$a.width=1024;$a.height=768;$a.clientWidth=1024;$a.clientHeight=768;$a.dpi=96;$a.hitRoot=456
[Native435.Driver]::ValidatePoint($a,456)
foreach($key in @('hitRoot','dpi','clientWidth','clientHeight','x','y')){
 $old=$a.$key
 $a.$key=12345
 $rejected=$false
 try {[Native435.Driver]::ValidatePoint($a,456)}
 catch {if($_.Exception.GetBaseException().Message -ne 'Unqualified client point or obscured window'){throw};$rejected=$true}
 if(-not $rejected){throw "Invalid $key accepted"}
 $a.$key=$old
}
'PURE INPUT LAYOUT/FIXTURE CONTRACT PASS: no Win32 calls, UI, clipboard or keyboard actions'
