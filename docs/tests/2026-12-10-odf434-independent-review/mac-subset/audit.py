"""Offline audit of one existing isolated-subset Mac proof. No app, network or package execution."""
import base64
import hashlib
import json
from pathlib import Path, PurePosixPath
import plistlib
import re
import subprocess
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
ROOT = Path(subprocess.check_output(['git', 'rev-parse', '--show-toplevel'], cwd=HERE).decode().strip())
APP = '0be1dd258d75c10cc030fa4bc3d7ecc304bc0300'
TREE = '388f49ab8f8e81bbc7f34a009fbb5ee928d79ff1'
RUN, JOB, ARTIFACT = 48531487600, 149099758322, 16399199723
ZIP_SHA = '0a05a1270f0c4774261103184da963da308065b2f236bee8b4cafa595ec96197'
sha = lambda b: hashlib.sha256(b).hexdigest()
def git(*args):
    return subprocess.check_output(['git', '-c', f'safe.directory={ROOT}', *args], cwd=ROOT)
def source(path):
    return git('show', APP + ':' + path)
def stream_checks(value):
    if isinstance(value, dict):
        if {'base64', 'sha256', 'bytes', 'utf8'} <= value.keys():
            raw = base64.b64decode(value['base64'], validate=True)
            assert len(raw) == value['bytes'] and sha(raw) == value['sha256']
            assert raw.decode('utf-8', errors='replace') == value['utf8']
        for child in value.values(): stream_checks(child)
    elif isinstance(value, list):
        for child in value: stream_checks(child)

def audit():
    run, jobs, artifacts = [json.loads((HERE/'raw'/f'{n}.json').read_bytes()) for n in ('run','jobs','artifacts')]
    assert run['id'] == RUN and run['run_attempt'] == 1 and run['head_sha'] == APP
    assert run['head_commit']['tree_id'] == TREE == git('rev-parse', APP+'^{tree}').decode().strip()
    event = json.loads((HERE/'raw'/'event-commit.json').read_bytes())
    assert event['sha'] == '538f066e64e1f72a957282b024027c7cf895fc7e' and event['tree']['sha'] == TREE
    job, = [j for j in jobs['jobs'] if j['id'] == JOB]
    assert job['name'] == 'desktop (macos-latest)' and job['conclusion'] == 'success'
    artifact, = [a for a in artifacts['artifacts'] if a['id'] == ARTIFACT]
    assert len([a for a in artifacts['artifacts'] if a['name']=='pakketcontrole-macOS']) == 1
    assert artifact['workflow_run']['id'] == RUN and artifact['workflow_run']['head_sha'] == APP
    assert artifact['name'] == 'pakketcontrole-macOS' and not artifact['expired']
    assert artifact['digest'] == 'sha256:'+ZIP_SHA and artifact['size_in_bytes'] == 1187049
    steps = {s['name']:s for s in job['steps']}
    required = ['macOS-pakket bouwen', 'Werkelijke macOS-bundelidentiteit en handtekening vastleggen',
                'Bestandskoppelingen in de gebouwde macOS-app controleren',
                'Bestanden native via macOS openen bij starten en in de draaiende app', 'Pakketrapport bewaren']
    assert all(steps[s]['conclusion'] == 'success' for s in required)
    assert steps[required[-1]]['started_at'] <= artifact['created_at'] <= job['completed_at']
    raw_zip = (HERE/'original-proof.zip').read_bytes()
    assert len(raw_zip) == artifact['size_in_bytes'] and sha(raw_zip) == ZIP_SHA
    with ZipFile(HERE/'original-proof.zip') as z:
        assert z.testzip() is None
        assert len(z.namelist()) == len(set(z.namelist())) == 24
        files = {}
        for name in z.namelist():
            p = PurePosixPath(name)
            assert not p.is_absolute() and '..' not in p.parts and '\\' not in name and ':' not in name
            files[name] = z.read(name)
    identity = json.loads(files['pakketcontrole-macOS-signature.json'])
    opened = json.loads(files['pakketcontrole-macOS-openen.json'])
    associations = json.loads(files['pakketcontrole-macOS.json'])
    stream_checks(identity)
    assert identity['collectionComplete'] and identity['errors'] == []
    assert not identity['nativeFunctionalAcceptance'] and not identity['releaseSignatureAcceptance']
    assert not identity['appWriteOrLaunchRequested']
    assert all(identity[k]['exitCode'] == 0 and not identity[k]['timedOut'] for k in ('sourceHead','sourceTree'))
    assert identity['sourceHead']['stdout']['utf8'].strip() == APP and identity['sourceTree']['stdout']['utf8'].strip() == TREE
    assert identity['producer'] == dict(GITHUB_SHA=event['sha'],GITHUB_RUN_ID=str(RUN),GITHUB_RUN_ATTEMPT='1',GITHUB_JOB='desktop',RUNNER_OS='macOS',RUNNER_ARCH='ARM64')
    assert identity['scriptSha256'] == sha(source('scripts/registreer-macos-pakketidentiteit.py'))
    assert identity['configSha256'] == sha(source('src-tauri/tauri.conf.json'))
    info = identity['infoPlist']; raw_info = base64.b64decode(info['rawBase64'], validate=True)
    assert len(raw_info) == info['bytes'] and sha(raw_info) == info['sha256'] == associations['plistSha256']
    plist = plistlib.loads(raw_info)
    assert plist['CFBundleIdentifier'] == info['identifier'] == 'org.openaec.office-studio'
    assert plist['CFBundleShortVersionString'] == info['version'] == '2026.50.1'
    assert info['version'] == json.loads(source('package.json'))['version']
    assert plist['CFBundleExecutable'] == info['executable'] == 'open-office-studio'
    extensions = sorted({ext for item in plist['CFBundleDocumentTypes'] for ext in item.get('CFBundleTypeExtensions',[])})
    assert extensions == associations['extensies'] and len(extensions) == associations['aantal'] == 32
    checker = {'__name__': 'independent_retained_info_check'}
    exec(compile(source('scripts/controleer-macos-koppelingen.py'), 'candidate:controleer-macos-koppelingen.py', 'exec'), checker)
    config = json.loads(source('src-tauri/tauri.macos.conf.json'))
    assert checker['controleer'](plist, config['bundle']['fileAssociations'], info['identifier']) == extensions
    entries = identity['inventory']['entries']
    encoded = json.dumps(entries,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()
    assert sha(encoded) == identity['inventory']['sha256'] == identity['inventoryAfterSha256']
    assert identity['bundleEntriesUnchanged'] and len(entries) == 7
    by_path = {r['path']:r for r in entries}; assert len(by_path) == len(entries)
    assert by_path['Contents/Info.plist']['sha256'] == info['sha256']
    main = identity['mainMachO']; assert main['recognizedMachOMagic'] and main['bytes'] == 80266304
    assert by_path[main['path']]['sha256'] == main['sha256'] == '1a330ecaceb6e29e9e68bcca8105089d14b8e311d7131f1caaa12700959f5572'
    commands = identity['commands']; assert commands['lipo']['exitCode'] == 0 and commands['lipo']['stdout']['utf8'].strip() == 'arm64'
    assert commands['codesignVerify']['exitCode'] == 1 and commands['codesignDisplay']['exitCode'] == 0
    assert 'code has no resources but signature indicates they must be present' in commands['codesignVerify']['stderr']['utf8']
    display = commands['codesignDisplay']['stderr']['utf8']
    assert all(text in display for text in ['flags=0x20002(adhoc,linker-signed)', 'Signature=adhoc', 'TeamIdentifier=not set', 'Info.plist=not bound', 'Sealed Resources=none'])
    cdhash, = re.findall(r'^CandidateCDHashFull sha256=([a-f0-9]{64})$',display,re.M)
    opening = opened['stappen'][:2]; writers = opened['stappen'][2:]
    for row, ext in zip(opening, ['xlsx','docx']):
        assert row['sha256'] == sha(source('public/templates/nieuw.'+ext))
        assert row['viaLaunchServicesVerwerkt'] and row['eenAppProces'] and row['bronOngewijzigd']
    assert len(writers) == 4 and len({r['pid'] for r in writers}) == 4
    render = []
    image_hashes = {sha(b) for n,b in files.items() if n.endswith('.png')}
    for row in writers:
        assert row['formaat'] in ('docx','odt') and row['writer'] in ('open','heropen')
        best = row['eersteLint']; name = f"writer-{row['formaat']}-{row['writer']}.png"
        assert best['lint'] and best['documenttekst'] and best['scherm']['lint'] and best['scherm']['documenttekst']
        assert sha(files[name]) == best['sha256'] and not row['eersteOpnameLeesbaar']
        # Some intermediate window captures were overwritten by the producer.
        missing = [h for frame in row['opnamen'] for h in [frame['sha256'],frame['scherm']['sha256']] if h not in image_hashes]
        render.append(dict(format=row['formaat'],phase=row['writer'],pid=row['pid'],readableSeconds=row['secondenTotLeesbaar'],image=name,imageSha256=sha(files[name]),priorStop=row['vorigProcesAfgeslotenVia'],unretainedIntermediateImageHashes=missing))
    assert opened['eigenAppAfgesloten']
    bundle, = [a for a in artifacts['artifacts'] if a['name']=='open-office-studio-macOS']
    assert (bundle['id'],bundle['size_in_bytes'],bundle['digest']) == (16399304554,75030286,'sha256:cfaa2efaef7c741660bc99aad9a4a288a0890026072a5a4226d66a99855348c0')
    rust_step = 'Run cargo test --manifest-path src-tauri/Cargo.toml --locked'
    assert steps[rust_step]['conclusion'] == 'success'
    skipped = ['Build the native OpenDocument test adapter','Run editor tests including native OpenDocument round trips',
               'ODF, oudere formaten en PDF werkelijk converteren','Geconverteerde inhoud onafhankelijk controleren',
               'Native Linux Writer edit, save and full application reopen','Check native Presentation title saves and Writer first paint']
    assert all(steps[s]['conclusion'] == 'skipped' for s in skipped)
    sources = ['AGENTS.md','package.json','.github/workflows/desktop.yml','scripts/registreer-macos-pakketidentiteit.py','scripts/proef-macos-openen.py','scripts/writer_glyphs.py','scripts/writer-glyphs-macos.swift','src-tauri/tauri.conf.json','src-tauri/tauri.macos.conf.json','scripts/controleer-macos-koppelingen.py','public/templates/nieuw.docx','public/templates/nieuw.xlsx']
    return dict(status='BOUNDED_EVIDENCE_QUALIFIED',source=dict(commit=APP,tree=TREE,version=info['version']),run=RUN,attempt=1,macJob=JOB,overallRunConclusion=run['conclusion'],
      proof=dict(id=ARTIFACT,bytes=len(raw_zip),sha256=ZIP_SHA,expires=artifact['expires_at'],members=len(files),files=[dict(path=n,bytes=len(b),sha256=sha(b))for n,b in files.items()]),
      identity=dict(infoSha256=info['sha256'],mainMachO=main,inventorySha256=sha(encoded),entries=len(entries),beforeAfterWitnessEqual=True,cdhashFull=cdhash),
      signature=dict(status='FAIL_UNSEALED_CI_LINKER_SIGNATURE',verifyExit=1,displayExit=0,team='not set',notarization='NOT_PROVEN',entitlements='NOT_RETAINED',releaseAcceptance=False),
      associations=dict(status='PASS_RETAINED_32_EXTENSION_MAP',extensions=extensions),
      apiSnapshot=dict(overallStatus=run['status'],overallConclusion=run['conclusion'],eventSHA=event['sha'],eventTree=event['tree']['sha'],sourceHeadSeparateFromEvent=True,macConclusion=job['conclusion'],jobStarted=job['started_at'],jobCompleted=job['completed_at'],artifactCreated=artifact['created_at']),
      buildAndRust=dict(buildStep='PASS_RECORDED_STEP',rustCargoStep='PASS_RECORDED_STEP_ONLY_NO_TEST_COUNT_AUDIT',nativeAdapterSkipped=True,odfConversionSkipped=True),
      native=dict(status='PASS_ONLY_OPEN_AND_RENDER',launchServices=opening,writerRender=render,visualReview='Four original final PNGs independently viewed: three source markers and ribbon visible',normalCommandQ='NOTRUN',keyboardEdit='NOTRUN',undoRedo='NOTRUN',save='NOTRUN',savedBytesNewPIDReopen='NOTRUN',largeODS_ODP_copy_SaveAs='NOTRUN',capabilityOrPrivacyReceipts='NOT_RETAINED',sourceFixtureBytes='Generated body fixture bytes not retained; hashes/source generator/images available',strictFocusTarget='NOT_PROVEN',helper='Uses AX window size/position setters, preference dark mode and casefold/whitespace OCR checks'),
      cleanup=dict(retainedOwnAppClosed=True,method='NSRunningApplication.terminate; SIGTERM for ODT reopen and final cleanup',normalLifecycleAcceptance=False,localOperatorStarted=False),
      largeArchive=dict(id=bundle['id'],bytes=bundle['size_in_bytes'],sha256=bundle['digest'],downloaded=False,innerDMG='NOT_VERIFIED',mountedCopyPostInventory='NOT_VERIFIED'),
      sourceFiles=[dict(path=p,sha256=sha(source(p)))for p in sources],
      limitations=['Witness inventory equality covers its own read-only interval before native launch, not post-native bundle closure','Built .app path qualified by same job/source workflow; no installed DMG acceptance','MachO full-byte digest is a producerwitness join, not a local rehash of the 80MB executable','First two LaunchServices rows retain process-count checks, not their actual PIDs or receiver acknowledgement','Some intermediate window-capture hashes have no retained image bytes; final four PNGs verified and viewed','Raw native helper output/AX focus/real HID edit/save/normal quit receipts not retained','Initial captures unreadable in all four render cases; no immediate-first-paint pass','No large ODS/ODP copy/SaveAs, Presentation edit/save, Spreadsheet edit/save or full Mac acceptance inferred','RunAPI snapshot still in_progress; only this completed Macjob is success','No release/DeveloperID/notary/validadhoc acceptance inferred from successful raw collection'])

if __name__ == '__main__':
    result = audit()
    (HERE/'audit.json').write_bytes((json.dumps(result,indent=2,ensure_ascii=False)+'\n').encode())
    print(json.dumps({'status':result['status'],'source':APP,'signature':result['signature']['status'],'native':result['native']['status']}))
