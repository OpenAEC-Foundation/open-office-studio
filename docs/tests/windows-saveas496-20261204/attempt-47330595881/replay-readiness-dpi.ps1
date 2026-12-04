param([Parameter(Mandatory)][string]$RepoRoot)
$ErrorActionPreference='Stop';Set-StrictMode -Version Latest
$policy=Join-Path $RepoRoot 'qa/windows-saveas496-20261204/win32-policy.ps1';$dpi=Join-Path $RepoRoot 'qa/windows-saveas496-20261204/dpi-policy.ps1'
if((Get-FileHash $policy -Algorithm SHA256).Hash.ToLowerInvariant() -cne '92c868f2807e6af2681677d5749e95598edebab0fcf5fa5d8edca75b7bab076c'){throw 'Only frozen actual Win32 policy permitted'}
if((Get-FileHash $dpi -Algorithm SHA256).Hash.ToLowerInvariant() -cne 'a2f093c67b6a967132c0b5ddbbc67ea9d95549e2f4ba00eb382ab7335f4a8513'){throw 'Only frozen444 DPI policy permitted'}
. (Join-Path $RepoRoot 'qa/windows-saveas496-20261204/control-policy.ps1');. $policy;. $dpi
function Read-Raw496([string]$name,[string]$expected){$stream=[IO.File]::OpenRead((Join-Path $PSScriptRoot ('raw/'+$name+'.gz')));$gzip=[IO.Compression.GZipStream]::new($stream,[IO.Compression.CompressionMode]::Decompress);$memory=[IO.MemoryStream]::new();try{$gzip.CopyTo($memory);$bytes=$memory.ToArray()}finally{$gzip.Dispose();$stream.Dispose();$memory.Dispose()};$sha=[Security.Cryptography.SHA256]::Create();try{$actual=([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()};if($actual -cne $expected){throw 'Original raw bytes changed'};return ([Text.Encoding]::UTF8.GetString($bytes).TrimStart([char]0xfeff)|ConvertFrom-Json -AsHashtable -Depth 100 -DateKind String)}
$n=Read-Raw496 'docx-native-saveas.json' '56554e3953970a776b11b49f3a22f8035bb58b43af24901c6543668d2f9ec98a'
$r=Read-Raw496 'report.json' 'c61437074419bec4cc88a781084d54e594fe6fcf1b6e028c834d9eda6418c851'
$b=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'dpi-baseline-preflight.json') -Raw|ConvertFrom-Json -AsHashtable -Depth 100 -DateKind String
$ops=@('initial','initial','selected','typed','click');if($n.win32.observations.Count -ne 5){throw 'Expected all5 actual recorded phases'}
$life=$r.processes[0].processIdentity.CreationTimeUtc;$target=$r.templateQualification.modules[0].targetPath;$name=[IO.Path]::GetFileName($target);$previous=$null;$results=@()
for($i=0;$i -lt 5;$i++){$record=$n.win32.observations[$i];$audit=@($n.audits|Where-Object{$_.at -eq $record.auditAt});if($audit.Count -ne 1){throw 'Exact audit/observation join required'};$ready=Get-Win32Ready496 $audit[0] $record.native $r.processes[0].pid $life $name $target $ops[$i] $previous;if($ready.state -cne 'READY'){throw 'Actual phase did not qualify'};if(!$previous){$previous=$ready};$results+=@{phase=$ops[$i];auditAt=$record.auditAt;state=$ready.state;nativeFocus=$record.native.finalFocus.hwnd;textCharacters=$record.native.text.count;selection=@($record.native.selection.start,$record.native.selection.end);physicalHit=$record.native.hitHwnd;nativeThread=$record.native.dpiDiagnostic.nativeThread}}
$baseline=Get-DpiEvidence496 $b.initial $b.restore $b.originalGuardEquivalent
$d=$n.win32.dpiDiagnostics;$actual=Get-DpiEvidence496 $d.initial $d.restore $d.originalGuardEquivalent
if($baseline -cne 'RESTORE_CONFIRMED_SCOPE_ONLY' -or $actual -cne 'RESTORE_FAILED_OR_INCOMPLETE' -or $n.win32.dpiRestored -ne $false){throw 'Original baseline/actual outcomes must stay distinct'}
Assert-DpiTransition496 $d.initial

$processPolicy=Join-Path $RepoRoot 'qa/windows-saveas496-20261204/process-dpi-policy.ps1'
if((Get-FileHash $processPolicy -Algorithm SHA256).Hash.ToLowerInvariant() -cne '90b22de63490384420d4c4c230fd32587bdb6d3724fd782655808127a35a1d71'){throw 'Only frozenAA process policy permitted'}
. $processPolicy
Assert-FrameworkIdentity496 $b.frameworkIdentity;Assert-FrameworkIdentity496 $n.win32.frameworkIdentity
$baseRecords=@($b.entryProcess,$b.initial.processBefore,$b.initial.processAfter,$b.restore.processBefore,$b.restore.processAfter)
foreach($record in $baseRecords){Assert-ProcessDpi496 $record $b.initial.nativeThreadBefore $b.entryProcess.processId}
$actualRecords=@($d.initial.processBefore,$d.initial.processAfter,$d.restore.processBefore,$d.restore.processAfter)+@($n.win32.processDpi)+@($n.audits|ForEach-Object{$_.processDpiDiagnostic})
foreach($record in $actualRecords){Assert-ProcessDpi496 $record $d.initial.nativeThreadBefore $n.win32.processDpi[0].processId}
foreach($name in @('mscorlib','System.Windows.Forms')){$x=@($b.frameworkIdentity.assemblies|Where-Object{$_.name -ceq $name})[0];$y=@($n.win32.frameworkIdentity.assemblies|Where-Object{$_.name -ceq $name})[0];if($x.sha256 -cne $y.sha256 -or $x.fileVersion -cne $y.fileVersion -or $x.mvid -cne $y.mvid){throw 'Baseline/actual DLL identity differs'}}
$basePattern=@($b.initial.processBefore.processContext.awareness,$b.initial.processAfter.processContext.awareness,$b.restore.processBefore.processContext.awareness,$b.restore.processAfter.processContext.awareness)
if(($basePattern -join ',') -cne '0,2,2,0'){throw 'Retained no-input API pattern differs'}
$before=@($n.win32.processDpi|Where-Object{$_.phase -ceq 'before-first-sendwait'})[0];$after=@($n.win32.processDpi|Where-Object{$_.phase -ceq 'after-first-sendwait'})[0]
if($before.processContext.awareness -ne 2 -or $after.processContext.awareness -ne 2){throw 'Recorded SendWait boundary differs'}
@{readOnlyReplayPassed=$true;nativeApisInvoked=$false;baselineDpi=$baseline;actualDpi=$actual;actualRestoreGuard=$n.win32.dpiRestored;actualPhases=$results;baselineProcessRecords=$baseRecords.Count;actualProcessRecords=$actualRecords.Count;loadedDllMetadataIdentical=$true;noInputGetterAwarenessSequence=$basePattern;firstSendWaitGetterBeforeAfter=@($before.processContext.awareness,$after.processContext.awareness);limits='Valid API observations only; chosen getter follows explicit thread override even in no-input baseline, not independent process-default evidence. Cause OPEN. Full original FAIL; caller/directsave/normalquit/newPID NOT RUN.'}|ConvertTo-Json -Depth 10
