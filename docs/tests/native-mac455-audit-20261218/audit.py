"""Offline audit of the already downloaded PR455 Mac proof; no app/network execution."""
import base64
import hashlib
import json
from pathlib import Path, PurePosixPath
import plistlib
import re
import subprocess
import zipfile
import zlib

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
APP = 'd6a62af3178713b9f14b39aa796d7ba6758e222d'
TREE = 'd91e43dff35b04a0759bb191b3f0677f30c88a24'
RUN, JOB, ARTIFACT = 50278434894, 155078248095, 17219503252
ZIP_SHA = 'a4ccfc4a6cdca605c56077c3473ab0571a88bb7d0796940baf4de93f5dfe4928'
sha = lambda b: hashlib.sha256(b).hexdigest()
load = lambda f: json.loads((HERE/'raw'/f).read_bytes())
git = lambda *a: subprocess.check_output(['git', *a], cwd=ROOT)
source = lambda p: git('show', APP+':'+p)


def streams(value):
    count = 0
    if isinstance(value, dict):
        if {'base64', 'sha256', 'bytes', 'utf8'} <= value.keys():
            raw = base64.b64decode(value['base64'], validate=True)
            assert len(raw) == value['bytes'] and sha(raw) == value['sha256']
            assert raw.decode('utf-8', errors='replace') == value['utf8']
            count += 1
        count += sum(streams(v) for v in value.values())
    elif isinstance(value, list):
        count += sum(streams(v) for v in value)
    return count


def audit():
    run, job, artifact = [load(f) for f in ('run.json', 'job.json', 'artifact.json')]
    assert run['id'] == RUN and run['run_attempt'] == 1 and run['head_sha'] == APP
    assert run['event'] == 'pull_request'
    assert run['head_commit']['tree_id'] == TREE == git('rev-parse', APP+'^{tree}').decode().strip()
    assert job['id'] == JOB and job['run_id'] == RUN and job['run_attempt'] == 1
    assert job['head_sha'] == APP and job['status'] == 'completed' and job['conclusion'] == 'success'
    assert job['name'] == 'desktop (macos-latest)'
    assert artifact['id'] == ARTIFACT and artifact['workflow_run']['id'] == RUN
    assert artifact['workflow_run']['head_sha'] == APP and artifact['name'] == 'pakketcontrole-macOS'
    assert artifact['digest'] == 'sha256:'+ZIP_SHA and artifact['size_in_bytes'] == 1217922
    assert not artifact['expired']
    steps = {s['name']: s for s in job['steps']}
    required = ['macOS-pakket bouwen', 'Werkelijke macOS-bundelidentiteit en handtekening vastleggen',
                'Bestandskoppelingen in de gebouwde macOS-app controleren',
                'Bestanden native via macOS openen bij starten en in de draaiende app', 'Pakketrapport bewaren']
    assert all(steps[s]['conclusion'] == 'success' for s in required)
    assert steps[required[1]]['completed_at'] <= steps[required[3]]['started_at']
    assert steps[required[-1]]['started_at'] <= artifact['created_at'] <= job['completed_at']
    assert steps['Writer werkelijk offline bewerken, opslaan en heropenen']['conclusion'] == 'skipped'
    raw = (HERE/'raw/original-proof.zip').read_bytes()
    assert len(raw) == 1217922 and sha(raw) == ZIP_SHA
    files, members = {}, []
    with zipfile.ZipFile(HERE/'raw/original-proof.zip') as z:
        assert z.testzip() is None and len(z.namelist()) == len(set(z.namelist())) == 26
        for info in z.infolist():
            p = PurePosixPath(info.filename)
            assert not p.is_absolute() and '..' not in p.parts and '\\' not in str(p) and ':' not in str(p)
            b = z.read(info); files[info.filename] = b
            members.append(dict(path=info.filename, bytes=len(b), sha256=sha(b), crc32=f'{zlib.crc32(b)&0xffffffff:08x}'))
    assert sorted(members, key=lambda x:x['path']) == sorted(load('members.json'), key=lambda x:x['path'])
    identity = json.loads(files['pakketcontrole-macOS-signature.json'])
    opened = json.loads(files['pakketcontrole-macOS-openen.json'])
    associations = json.loads(files['pakketcontrole-macOS.json'])
    stream_count = streams(identity)
    assert identity['collectionComplete'] and identity['errors'] == []
    assert identity['sourceHead']['exitCode'] == identity['sourceTree']['exitCode'] == 0
    assert identity['sourceHead']['stdout']['utf8'].strip() == APP
    assert identity['sourceTree']['stdout']['utf8'].strip() == TREE
    for k,v in dict(GITHUB_RUN_ID=str(RUN), GITHUB_RUN_ATTEMPT='1', GITHUB_JOB='desktop', RUNNER_OS='macOS', RUNNER_ARCH='ARM64').items():
        assert identity['producer'][k] == v
    assert identity['scriptSha256'] == sha(source('scripts/registreer-macos-pakketidentiteit.py'))
    assert identity['configSha256'] == sha(source('src-tauri/tauri.conf.json'))
    assert 'github.event.pull_request.head.sha || github.sha' in source('.github/workflows/desktop.yml').decode()
    info = identity['infoPlist']; raw_info = base64.b64decode(info['rawBase64'], validate=True)
    assert len(raw_info) == info['bytes'] == 4333 and sha(raw_info) == info['sha256'] == associations['plistSha256']
    plist = plistlib.loads(raw_info)
    assert plist['CFBundleIdentifier'] == info['identifier'] == 'org.openaec.office-studio'
    assert plist['CFBundleShortVersionString'] == info['version'] == json.loads(source('package.json'))['version'] == '2026.51.1'
    assert plist['CFBundleExecutable'] == info['executable'] == 'open-office-studio'
    extensions = sorted({ext for item in plist['CFBundleDocumentTypes'] for ext in item.get('CFBundleTypeExtensions',[])})
    assert extensions == associations['extensies'] and len(extensions) == associations['aantal'] == 32
    cfg = json.loads(source('src-tauri/tauri.macos.conf.json'))
    assert extensions == sorted({ext for item in cfg['bundle']['fileAssociations'] for ext in item['ext']})
    expected_types = {ext:(item['name'],item['role'],item.get('rank','Default')) for item in cfg['bundle']['fileAssociations'] for ext in item['ext']}
    actual_types = {}
    for item in plist['CFBundleDocumentTypes']:
        for ext in item['CFBundleTypeExtensions']:
            assert ext not in actual_types
            actual_types[ext] = (item['CFBundleTypeName'],item['CFBundleTypeRole'],item['LSHandlerRank'])
        utis = item.get('LSItemContentTypes', [])
        assert not utis or (item['CFBundleTypeExtensions'] == ['rtf'] and utis == ['public.rtf'])
    assert actual_types == expected_types
    entries = identity['inventory']['entries']
    inventory_sha = sha(json.dumps(entries, sort_keys=True, separators=(',',':'), ensure_ascii=True).encode())
    assert inventory_sha == identity['inventory']['sha256'] == identity['inventoryAfterSha256']
    assert identity['bundleEntriesUnchanged'] and identity['identityMatchesExpected'] and len(entries) == 7
    by_path = {r['path']:r for r in entries}; assert len(by_path) == 7
    assert by_path['Contents/Info.plist']['sha256'] == info['sha256']
    main = identity['mainMachO']; assert main['recognizedMachOMagic'] and main['magicHex'] == 'cffaedfe'
    assert by_path[main['path']]['sha256'] == main['sha256']
    assert by_path[main['path']]['bytes'] == main['bytes'] == 80266320
    commands = identity['commands']
    assert commands['lipo']['exitCode'] == 0 and commands['lipo']['stdout']['utf8'].strip() == 'arm64'
    assert commands['codesignVerify']['exitCode'] == 1 and commands['codesignDisplay']['exitCode'] == 0
    assert {'--verify','--deep','--strict'} <= set(commands['codesignVerify']['argv'])
    assert 'code has no resources but signature indicates they must be present' in commands['codesignVerify']['stderr']['utf8']
    display = commands['codesignDisplay']['stderr']['utf8']
    assert all(t in display for t in ['flags=0x20002(adhoc,linker-signed)','Signature=adhoc','TeamIdentifier=not set','Info.plist=not bound','Sealed Resources=none'])
    cdhash, = re.findall(r'^CandidateCDHashFull sha256=([a-f0-9]{64})$', display, re.M)
    opening, writers = opened['stappen'][:2], opened['stappen'][2:]
    for row, ext in zip(opening, ['xlsx','docx']):
        assert row['sha256'] == sha(source('public/templates/nieuw.'+ext))
        assert row['viaLaunchServicesVerwerkt'] and row['eenAppProces'] and row['bronOngewijzigd']
    assert len(writers) == 4 and len({r['pid'] for r in writers}) == 4
    image_hashes = {sha(b) for n,b in files.items() if n.endswith('.png')}
    render = []
    for row in writers:
        best = row['eersteLint']; name = f"writer-{row['formaat']}-{row['writer']}.png"
        assert best['lint'] and best['documenttekst'] and best['scherm']['lint'] and best['scherm']['documenttekst']
        assert sha(files[name]) == best['sha256'] == sha((HERE/'final-images'/name).read_bytes())
        assert not row['eersteOpnameLeesbaar']
        missing = sorted({h for frame in row['opnamen'] for h in [frame['sha256'],frame['scherm']['sha256']] if h not in image_hashes})
        render.append(dict(format=row['formaat'], phase=row['writer'], pid=row['pid'], recordedReadableSeconds=row['secondenTotLeesbaar'], image=name, imageSha256=sha(files[name]), priorStop=row['vorigProcesAfgeslotenVia'], unretainedIntermediateImageHashes=missing))
    assert opened['eigenAppAfgesloten']
    sources = ['AGENTS.md','package.json','.github/workflows/desktop.yml','scripts/registreer-macos-pakketidentiteit.py','scripts/controleer-macos-koppelingen.py','scripts/proef-macos-openen.py','scripts/writer_glyphs.py','scripts/writer-glyphs-macos.swift','src-tauri/tauri.conf.json','src-tauri/tauri.macos.conf.json','public/templates/nieuw.docx','public/templates/nieuw.xlsx']
    return dict(status='BOUNDED_OPEN_RENDER_EVIDENCE_QUALIFIED_WITH_SIGNATURE_FAIL', source=dict(commit=APP,tree=TREE,version=info['version']), run=RUN,attempt=1,macJob=JOB,
        cachedRun=dict(status=run['status'],conclusion=run['conclusion'],scope='Earlier run snapshot; completed Mac job is the platform authority. Other OS not awaited or inferred.'),
        producerEventContext=dict(sha=identity['producer']['GITHUB_SHA'],actualSourceHead=APP,exactEventMergeTreeLocallyQualified=False,limits='Event SHA differs from checkout head. SourceHead/Tree and explicit PR-head checkout are separately verified; no merge-tree equality borrowed.'),
        proof=dict(id=ARTIFACT,bytes=len(raw),sha256=ZIP_SHA,expires=artifact['expires_at'],members=members,rawStreamsValidated=stream_count),
        identity=dict(infoSha256=info['sha256'],inventorySha256=inventory_sha,entries=7,beforeAfterReadOnlyWitnessEqual=True,mainMachO=main,localMachOBytesAvailable=False,localFullBinaryRehash=False,cdhashFull=cdhash),
        signature=dict(status='FAIL_UNSEALED_CI_LINKER_SIGNATURE',verifyExit=1,displayExit=0,team='not set',releaseAcceptance=False,developerID='NOT_PROVEN',notarization='NOT_RETAINED',entitlements='NOT_RETAINED'),
        associations=dict(status='PASS_RETAINED_CONFIG_AND_PLIST_32_EXTENSIONS',extensions=extensions,namesRolesRanksMatch=True),
        native=dict(status='PASS_ONLY_RECORDED_LAUNCHSERVICES_OPEN_AND_WRITER_RENDER',launchServices=opening,writerRender=render,visualReview='Four actual final PNGs independently viewed: DOCX Winter morning/Silver lantern/Garden window, ODT Spring garden/Open window/Morning light, ribbon visible. ODT shows unsaved converted-copy warning; not an ODT save proof.',sourceFixtureBytes='Generated body fixture raw DOCX/ODT not retained; producer hashes and source generator/images retained',firstPaint='All four first captures recorded unreadable; no initial-first-paint PASS',actualEditSaveNewPID='NOT_RUN',normalCommandQ='NOT_RUN',undoRedo='NOT_RUN'),
        featureAcceptance=dict(csv91NativeUI='NOT_RUN',caldav103LiveAccountUI='NOT_RUN',docx394ProductionRelay='NOT_RUN',chart66PendingReactNativeSave='NOT_RUN'),
        cleanup=dict(producerOwnAppClosed=True,methods='NSRunningApplication.terminate; SIGTERM for ODT reopen and final cleanup',normalExitWait0NoSignal='NOT_RETAINED',nativeNormalLifecycleAcceptance=False,localGUIOrCaptureStarted=False),
        sourceFiles=[dict(path=p,sha256=sha(source(p))) for p in sources],
        limits=['Inventory equality covers the collector interval before native launch, not post-native identity','No Office installer/DMG archive download, inner member/mount/copy/quarantine or local installed full-binary hash','LaunchServices first two rows retain process-count/source checks, not PIDs or receiver acknowledgement','Some intermediate image hashes are absent; final four originals verified and viewed','Helper uses AX sizing/position, preference dark mode and casefold/whitespace OCR; no strict HID/focus/selection/caret proof','Mac job success does not override raw codesign FAIL or establish full app/new-feature acceptance','No host/browser/build/GUI/GET/main/release action by this reviewer'])


if __name__ == '__main__':
    result = audit()
    (HERE/'review.json').write_bytes((json.dumps(result,indent=2,ensure_ascii=False)+'\n').encode())
    print(json.dumps({k:result[k] for k in ('status','source','run','macJob','signature','featureAcceptance')}))
