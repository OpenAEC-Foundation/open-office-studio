import base64, hashlib, json, pathlib, plistlib, re, subprocess, zipfile
WS = pathlib.Path(__file__).resolve().parent.parent
REPO = pathlib.Path('C:/Users/alper/.codex/worktrees/mac450-proof-20261215/open-office-studio')
APP = '747f0bc7244a5d56bdaceaa6374f2b4d4df74eea'
TREE = 'c7bc319ecce3e49001aeb7e8eecec6d4cc6b39fb'
EVENT = '747f0bc7244a5d56bdaceaa6374f2b4d4df74eea'
RUN, JOB, ARTIFACT = 49522769341, 152466369505, 16870763967
ZIP_SHA = '46307585dd5df5d8a1ca76a2c9e62ad23ec8447f6d9c57fbbe88a3c028346534'
BASE = WS / '.local/integration-20261215/candidate3-project-checks/small-reports/16870763967'
MONITOR = WS / '.local/integration-20261215/candidate3-project-checks'
OUT = REPO / 'docs/tests/mac450-package-20261215'
sha = lambda b: hashlib.sha256(b).hexdigest()
git = lambda ref, p: subprocess.check_output(['git', '-c', f'safe.directory={REPO}', 'show', ref+':'+p], cwd=REPO)
old = git('9e7bef11220aebcd733e1cea26b1f29830678a59','qa/mac-c1-proof-20261210/audit.py')
assert sha(old) == '5e3356d38289948773de89f1a59acc1cb57d52e57fc11bb609bda0aab2aafa87'
namespace = dict(__name__='old_audit_helpers_only', __file__=str(__file__))
exec(compile(old,'retained-C1-audit-helper','exec'),namespace)
stream_checks = namespace['stream_checks']  # Only generic raw-stream verification reused.
raw_run = (MONITOR/'desktop.run.json').read_bytes()
raw_job, raw_artifact = [(BASE/(name+'.json')).read_bytes() for name in ['job','artifact']]
raw_jobs = (MONITOR/'desktop.jobs.json').read_bytes()
run, job, artifact = map(json.loads,[raw_run,raw_job,raw_artifact])
assert run['id'] == RUN and run['run_attempt'] == 1 and run['head_sha'] == APP
assert run['head_commit']['tree_id'] == TREE and run['event'] == 'workflow_dispatch'
pr, = [p for p in run['pull_requests'] if p['number'] == 450]
assert pr['head']['sha'] == APP and pr['base']['sha'] == 'f7681531b1921820d84f06d5c2f50e32cb772f3f'
assert job['id'] == JOB and job['run_id'] == RUN and job['run_attempt'] == 1 and job['head_sha'] == APP
assert job['name'] == 'desktop (macos-latest)' and job['status'] == 'completed' and job['conclusion'] == 'success'
cached_job, = [j for j in json.loads(raw_jobs)['jobs'] if j['id'] == JOB]
assert all(cached_job[k] == job[k] for k in ['head_sha','run_attempt','status','conclusion','started_at','completed_at','steps'])
steps = {s['name']:s for s in job['steps']}
required = ['macOS-pakket bouwen','Werkelijke macOS-bundelidentiteit en handtekening vastleggen',
            'Bestandskoppelingen in de gebouwde macOS-app controleren',
            'Bestanden native via macOS openen bij starten en in de draaiende app','Pakketrapport bewaren']
assert all(steps[s]['conclusion'] == 'success' for s in required)
assert 'ref: ${{ github.event.pull_request.head.sha || github.sha }}' in git(APP,'.github/workflows/desktop.yml').decode()
assert artifact['id'] == ARTIFACT and artifact['name'] == 'pakketcontrole-macOS'
assert artifact['workflow_run']['id'] == RUN and artifact['workflow_run']['head_sha'] == APP
assert artifact['size_in_bytes'] == 1208262 and artifact['digest'] == 'sha256:'+ZIP_SHA and not artifact['expired']
assert artifact['workflow_run']['head_branch'] == pr['head']['ref']
from datetime import datetime
stamp = lambda v: datetime.fromisoformat(v.replace('Z','+00:00'))
upload = steps['Pakketrapport bewaren']
assert stamp(upload['started_at']) <= stamp(upload['completed_at']) <= stamp(job['completed_at'])
assert stamp(upload['started_at']) <= stamp(artifact['created_at']) <= stamp(job['completed_at'])
assert all(stamp(steps[n]['completed_at']) <= stamp(upload['started_at']) for n in required[:-1])
root_audit = json.loads((BASE/'audit-output.json').read_bytes())
download = json.loads((BASE/'download.json').read_bytes())
assert download['requests'] == 1 and download['exit'] == 0
member_manifest = json.loads((BASE/'members.json').read_bytes())
original = (BASE/'original-proof.zip').read_bytes()
assert len(original) == artifact['size_in_bytes'] == 1208262 and sha(original) == ZIP_SHA
with zipfile.ZipFile(BASE/'original-proof.zip') as archive:
    assert len(archive.namelist()) == len(set(archive.namelist())) == 26
    files = {}
    for name in archive.namelist():
        path = pathlib.PurePosixPath(name)
        assert not path.is_absolute() and '..' not in path.parts and ':' not in name and '\\' not in name
        data = archive.read(name)  # CRC checked for each of the 26 retained members.
        assert (BASE/'unpacked'/name).read_bytes() == data
        files[name] = data
assert len(member_manifest) == len({r['path'] for r in member_manifest}) == 26
with zipfile.ZipFile(BASE/'original-proof.zip') as archive:
    expected_members = {n: dict(path=n,bytes=len(b),sha256=sha(b),crc32=f'{archive.getinfo(n).CRC:08x}') for n,b in files.items()}
assert {r['path']:r for r in member_manifest} == expected_members
assert root_audit['files'] == len(files) and root_audit['uncompressedBytes'] == sum(map(len,files.values()))
assert set(root_audit['paths']) == set(files)
identity = json.loads(files['pakketcontrole-macOS-signature.json'])
opened = json.loads(files['pakketcontrole-macOS-openen.json'])
associations = json.loads(files['pakketcontrole-macOS.json'])
stream_checks(identity)
assert identity['collectionComplete'] and identity['errors'] == []
assert identity['sourceHead']['stdout']['utf8'].strip() == APP and identity['sourceTree']['stdout']['utf8'].strip() == TREE
assert identity['producer'] == dict(GITHUB_SHA=EVENT,GITHUB_RUN_ID=str(RUN),GITHUB_RUN_ATTEMPT='1',GITHUB_JOB='desktop',RUNNER_OS='macOS',RUNNER_ARCH='ARM64')
assert identity['scriptSha256'] == sha(git(APP,'scripts/registreer-macos-pakketidentiteit.py'))
assert identity['configSha256'] == sha(git(APP,'src-tauri/tauri.conf.json'))
assert not identity['nativeFunctionalAcceptance'] and not identity['releaseSignatureAcceptance']
info = identity['infoPlist']; raw_info = base64.b64decode(info['rawBase64'],validate=True)
assert len(raw_info) == info['bytes'] == 4333 and sha(raw_info) == info['sha256'] == associations['plistSha256']
plist = plistlib.loads(raw_info)
assert plist['CFBundleIdentifier'] == info['identifier'] == 'org.openaec.office-studio'
assert plist['CFBundleExecutable'] == info['executable'] == 'open-office-studio'
assert plist['CFBundleShortVersionString'] == info['version'] == json.loads(git(APP,'package.json'))['version'] == '2026.50.2'
extensions = sorted({ext for item in plist['CFBundleDocumentTypes'] for ext in item.get('CFBundleTypeExtensions',[])})
assert extensions == associations['extensies'] and len(extensions) == associations['aantal'] == 32
entries = identity['inventory']['entries']; by_path = {r['path']:r for r in entries}
encoded = json.dumps(entries,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()
assert len(entries) == len(by_path) == 7 and sha(encoded) == identity['inventory']['sha256'] == identity['inventoryAfterSha256']
assert identity['bundleEntriesUnchanged'] and by_path['Contents/Info.plist']['sha256'] == info['sha256']
main = identity['mainMachO']
assert main['recognizedMachOMagic'] and main['bytes'] == by_path[main['path']]['bytes'] == 80266304
assert main['sha256'] == by_path[main['path']]['sha256'] == '1b4ee5de4600e4fad31807336fe749239e217022d006cab8f4bdd89e2ce46d46'
commands = identity['commands']; assert commands['lipo']['exitCode'] == 0 and commands['lipo']['stdout']['utf8'].strip() == 'arm64'
assert commands['codesignVerify']['exitCode'] == 1 and commands['codesignDisplay']['exitCode'] == 0
assert 'code has no resources but signature indicates they must be present' in commands['codesignVerify']['stderr']['utf8']
display = commands['codesignDisplay']['stderr']['utf8']
assert all(token in display for token in ['flags=0x20002(adhoc,linker-signed)','Signature=adhoc','TeamIdentifier=not set','Info.plist=not bound','Sealed Resources=none'])
cdhash, = re.findall(r'^CandidateCDHashFull sha256=([a-f0-9]{64})$',display,re.M)
opening = opened['stappen'][:2]; writers = opened['stappen'][2:]
for row, ext in zip(opening,['xlsx','docx']):
    assert row['sha256'] == sha(git(APP,'public/templates/nieuw.'+ext))
    assert row['viaLaunchServicesVerwerkt'] and row['eenAppProces'] and row['bronOngewijzigd']
assert len(writers) == 4 and len({r['pid'] for r in writers}) == 4
image_hashes = {sha(b) for name,b in files.items() if name.endswith('.png')}
render = []
for row in writers:
    eligible = [f for f in row['opnamen'] if f['lint'] and f['documenttekst'] and f['scherm']['lint'] and f['scherm']['documenttekst']]
    assert eligible
    best = eligible[0]; name = f"writer-{row['formaat']}-{row['writer']}.png"
    assert best['seconden'] == row['secondenTotLeesbaar']
    assert best['lint'] and best['documenttekst'] and best['scherm']['lint'] and best['scherm']['documenttekst']
    assert sha(files[name]) == best['sha256'] and not row['eersteOpnameLeesbaar']
    missing = [h for frame in row['opnamen'] for h in [frame['sha256'],frame['scherm']['sha256']] if h not in image_hashes]
    render.append(dict(format=row['formaat'],phase=row['writer'],pid=row['pid'],fixtureReportedSha256=row['bronSha256'],firstCaptureBodyRecognizedByHelper=False,firstRibbon=row['eersteLint'],firstReadableObservation=best,readableSeconds=row['secondenTotLeesbaar'],image=name,imageSha256=sha(files[name]),priorStop=row['vorigProcesAfgeslotenVia'],unretainedIntermediateImageHashes=missing))
assert opened['eigenAppAfgesloten']
helpers = ['scripts/proef-macos-openen.py','scripts/writer_glyphs.py','scripts/writer-glyphs-macos.swift','scripts/registreer-macos-pakketidentiteit.py']
assert all(git(APP,p) == git('55944b6442c90074f53e9c02659993582a575710',p) for p in helpers)
source_paths = ['AGENTS.md','package.json','.github/workflows/desktop.yml','src-tauri/tauri.conf.json',*helpers,'public/templates/nieuw.docx','public/templates/nieuw.xlsx']
result = dict(status='BOUNDED_CURRENT_MAC_OPEN_RENDER_EVIDENCE_QUALIFIED',source=dict(commit=APP,tree=TREE,version=info['version']),run=RUN,attempt=1,macJob=JOB,pr=450,
    producerContext=dict(workflowEventValue=EVENT,actualCheckout=APP,actualTree=TREE,eventAPI=run['event'],checkoutPolicy='Workflow-dispatch HEAD, PR450 metadata head and actual git HEAD/tree witness all match exact candidate',eventObjectTree=TREE),
    cachedApi=dict(runStatus=run['status'],runConclusion=run['conclusion'],macJobConclusion=job['conclusion'],macJobStarted=job['started_at'],macJobCompleted=job['completed_at'],runSha256=sha(raw_run),jobSha256=sha(raw_job),artifactSha256=sha(raw_artifact),jobsSnapshotSha256=sha(raw_jobs),globalRunBoundary='Overall run failure retained separately from successful selected Mac job; no other-platform investigation in this audit',selectedSteps=[steps[s] for s in required]),
    proof=dict(id=ARTIFACT,bytes=len(original),sha256=ZIP_SHA,members=26,crc='All 26 current members read/CRC checked',memberHashes=[dict(path=n,bytes=len(b),sha256=sha(b)) for n,b in files.items()],artifactMetadataSource='Retained official selected artifact, job and run JSON; rehashed offline without new API call',createdAt=artifact['created_at'],expiresAt=artifact['expires_at'],uploadTimeContract='Own gates <= own upload start <= upload completion <= job completion; artifact created in own upload-start/job-completion interval'),
    identity=dict(infoSha256=info['sha256'],mainMachO=main,inventorySha256=sha(encoded),entries=entries,witnessBeforeAfterEqual=True,cdhashFull=cdhash,bytesScope='Main file hashes reported by producer and joined to inventory; full Mach-O not downloaded to this audit'),
    signature=dict(status='FAIL_UNSEALED_CI_LINKER_SIGNATURE',verifyExit=1,displayExit=0,team='not set',rawVerify=commands['codesignVerify'],rawDisplay=commands['codesignDisplay'],notarization='NOT_PROVEN',entitlements='NOT_RETAINED',releaseAcceptance=False),
    associations=dict(status='PASS_RETAINED_32_EXTENSION_MAP',extensions=extensions),
    native=dict(status='BOUNDED_PASS_ONLY_OPEN_AND_RENDER',launchServices=opening,writer=render,visualReview='Four current final original PNGs directly viewed; three generator marker lines and ribbon visible. DOCX-open status still loading; ODT shows unsaved DOCX conversion warning',normalCommandQ='NOTRUN',keyboardEdit='NOTRUN',save='NOTRUN',savedBytesNewPIDReopen='NOTRUN',performanceAB='NOTRUN_BY_THIS_AUDIT',candidateIssues447448444='NOT_ACCEPTED_FROM_OPEN_RENDER_SMOKE',strictFocusTarget='NOT_PROVEN'),
    cleanup=dict(retainedOwnAppClosed=True,method='NSRunningApplication.terminate; SIGTERM for ODT reopen and final cleanup',normalLifecycleAcceptance=False,localOperatorStarted=False),
    largeArchive=dict(downloaded=False,metadata='NOT_SUPPLIED_FOR_THIS_AUDIT',innerDMG='NOT_VERIFIED',mountedCopyPostInventory='NOT_VERIFIED'),
    sourceFiles=[dict(path=p,sha256=sha(git(APP,p))) for p in source_paths],
    reusableAudit=dict(reused='Only generic stream_checks from pinned prior audit; no old result inherited',sourceSha256=sha(old),helperBytesSame=helpers),
    limits=['Inventory equality covers witness interval before native launch only, not post-native resource closure','Built .app path qualified by same source/job; no installed DMG acceptance','First two LaunchServices rows retain source/process-count assertions but no raw receiver acknowledgement or first-two PIDs','Generated Writer fixture bytes not retained; reported hashes/generator/current PNGs retained','Some intermediate window images were overwritten; actual missing hashes recorded without fabricating bytes','Helper uses AX window size/position setters, dark preference and casefold/whitespace OCR checks','All four first samples fail the helper body-recognition predicate; this is not independently qualified as initially missing glyphs. Later timings are not a controlled performance comparison','Different current native core/producer proof; no C1/ba7/native-save/old-cause or release approval inherited','Navigator447/Spreadsheet-locale448/CalDAV444 functional acceptance and other-platform outcomes remain outside this open/render audit'],newDownload=False,newBrowserOrHost=False,newBuild=False,mainChanged=False)
OUT.mkdir(parents=True,exist_ok=True)
(OUT/'audit.json').write_bytes((json.dumps(result,indent=2,ensure_ascii=False)+'\n').encode())
(OUT/'raw').mkdir(exist_ok=True)
for name in ['job.json','artifact.json','members.json','audit-output.json','download.json']: (OUT/'raw'/name).write_bytes((BASE/name).read_bytes())
(OUT/'raw/run.json').write_bytes(raw_run)
(OUT/'raw/jobs.json').write_bytes(raw_jobs)
(OUT/'original-proof.zip').write_bytes(original)
print(json.dumps(dict(status=result['status'],source=APP,main=main['sha256'],signature=result['signature']['status'],pids=[r['pid'] for r in render],seconds=[r['readableSeconds'] for r in render],auditSha256=sha((OUT/'audit.json').read_bytes()))))
