param([Parameter(Mandatory)][string]$RepoRoot,[Parameter(Mandatory)][string]$NativeJson,[Parameter(Mandatory)][string]$ReportJson)
$ErrorActionPreference='Stop'
$policy=Join-Path $RepoRoot 'qa/windows-saveas496-20261204/win32-policy.ps1'
if((Get-FileHash -LiteralPath $policy -Algorithm SHA256).Hash.ToLowerInvariant() -cne '92c868f2807e6af2681677d5749e95598edebab0fcf5fa5d8edca75b7bab076c'){throw 'Only frozen6a Win32 policy may qualify these observations'}
. (Join-Path $RepoRoot 'qa/windows-saveas496-20261204/control-policy.ps1');. $policy
$n=Get-Content -LiteralPath $NativeJson -Raw|ConvertFrom-Json -AsHashtable -Depth 100 -DateKind String
$r=Get-Content -LiteralPath $ReportJson -Raw|ConvertFrom-Json -AsHashtable -Depth 100 -DateKind String
$ops=@('initial','initial','selected','typed','click');if($n.win32.observations.Count -ne 5){throw 'Expected exactly5 recorded phases'}
$life=$r.processes[0].processIdentity.CreationTimeUtc;$target=$r.templateQualification.modules[0].targetPath;$name=[IO.Path]::GetFileName($target);$previous=$null;$results=@()
for($i=0;$i -lt 5;$i++){$record=$n.win32.observations[$i];$audit=@($n.audits|Where-Object{$_.at -eq $record.auditAt});if($audit.Count -ne 1){throw 'Exact audit/observation join required'};$ready=Get-Win32Ready496 $audit[0] $record.native $r.processes[0].pid $life $name $target $ops[$i] $previous;if($ready.state -cne 'READY'){throw 'Actual phase did not qualify'};if(!$previous){$previous=$ready};$results+=@{phase=$ops[$i];auditAt=$record.auditAt;state=$ready.state;nativeFocus=$record.native.finalFocus.hwnd;textCharacters=$record.native.text.count;selection=@($record.native.selection.start,$record.native.selection.end);physicalHit=$record.native.hitHwnd}}
@{status='PASS_BOUNDED_RETAINED_NATIVE_READINESS_ONLY';actualPhases=$results;limits='Read-only replay of recorded original data, no native API/input/trust execution. Does not pass DPI restore or save/normalquit/newPID lifecycle.'}|ConvertTo-Json -Depth 10
