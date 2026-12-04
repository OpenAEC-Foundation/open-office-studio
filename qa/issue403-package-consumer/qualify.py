"""Read-only qualification of exactly one failed install, never a failed build."""
import hashlib,io,json,pathlib,re,tarfile,zipfile,stat
RUN=47318665402;JOB=144992181168;ARTIFACT=15833121505
H='9f78f61be2fcbf9a10efb2aca5945052b05a277a';S='b1b1d85c6f428fdbdf25763aea6f4bfe56ac174e';TREE='154ec0309b53f7c032788bf7d34ab6bf6b0440c5'
ZIP_SHA='c7151332e38fb254d1190c25607255d92e8d4dc97b953abf15c8c41cfaf15c09';ZIP_BYTES=74558986
DEB_SHA='d1b95823ccecf02e54cef46a2ed14cccd50a906a45c58d2a36c286008a8638c3';ELF_SHA='5678d06ccbab32ae5b7baaba753cf26630f381d36e69d57a69d68c549a678bae'
TC_SHA='2e03be0b95fc9c86862fa5c502ad68e3dbdae40e3281257bd2d1b1f397913222';PACKAGE='open-office-studio-qa403-save-research'
SUCCESS=['init','remote','source','checkout','pnpm-tool','apt-source','apt-update','apt','rust-version','rust-target','tauri-driver','dependencies','pillow','haal-lettertypen.mjs','haal-woordenboeken.mjs','full-typecheck','one-suite-build','source-unchanged-before-native','extract']
sha=lambda b:hashlib.sha256(b).hexdigest()

def safe(name):
    p=pathlib.PurePosixPath(name)
    assert name and '\\' not in name and not p.is_absolute() and '..' not in p.parts and name==p.as_posix() and not name.startswith('./'),name
    return name

def qualify_records(run,jobs,artifact,state,request,parts):
    assert (run['id'],run['run_attempt'],run['head_sha'],run['status'],run['conclusion'],run['event'])==(RUN,1,H,'completed','failure','workflow_dispatch')
    assert len(jobs['jobs'])==1;j=jobs['jobs'][0]
    assert (j['id'],j['run_id'],j['run_attempt'],j['head_sha'],j['status'],j['conclusion'],j['labels'])==(JOB,RUN,1,H,'completed','failure',['ubuntu-22.04'])
    assert artifact['id']==ARTIFACT and artifact['digest']=='sha256:'+ZIP_SHA and artifact['size_in_bytes']==ZIP_BYTES and artifact['workflow_run']['id']==RUN and artifact['workflow_run']['head_sha']==H
    assert artifact['expired'] is False
    assert request['harness']['source']==H and request['research']=={'source':S,'tree':TREE} and request['typecheck']['receiptSha256']==TC_SHA
    assert state['requestSha256']==sha(parts['request.json']) and state['clock']==json.loads(parts['clock.json'])
    assert state['workPassed'] is False and state['passed'] is False and state['scopeClosed'] is True and state['error']=="('install', 1)"
    rows=state['stages'];assert [r['name'] for r in rows]==SUCCESS+['install','remove-own-package']
    for r in rows:
        assert r['exit']==(1 if r['name']=='install' else 0),r['name']
        assert r['startedAtMs']<=r['endedAtMs']<=r['deadline']
    assert parts['full-typecheck.log']==parts['source-unchanged-before-native.log']==parts['extract.log']==b''
    assert b'Package zenity is not installed.' in parts['install.log']
    cleanup=json.loads(parts['scope-cleanup.json']);assert cleanup['initial']==cleanup['remaining']==[] and cleanup['closed'] is True
    assert not any(n.startswith('native/') for n in parts) and 'nativeReportSha256' not in state
    p=state['package'];assert p['source']=={'source':S,'tree':TREE} and p['sha256']==DEB_SHA and p['ELFSha256']==ELF_SHA and p['name']==PACKAGE
    assert p['flags']=={'VITE_PPTX_SAVE_TRACE':'1','VITE_STUDIO_VARIANT':'office'} and len(p['frontend'])==716
    for name,digest in p['frontend'].items():safe(name);assert re.fullmatch('[0-9a-f]{64}',digest)
    return p

def deb_payload(data):
    assert sha(data)==DEB_SHA and len(data)==74296352 and data[:8]==b'!<arch>\n'
    pos=8;ar={}
    while pos<len(data):
        h=data[pos:pos+60];assert len(h)==60 and h[-2:]==b'`\n';name=h[:16].decode().strip().rstrip('/');n=int(h[48:58]);assert name not in ar;ar[name]=data[pos+60:pos+60+n];assert len(ar[name])==n;pos+=60+n+n%2
    assert pos==len(data) and set(ar)=={'debian-binary','control.tar.gz','data.tar.gz'} and ar['debian-binary']==b'2.0\n'
    controls={}
    with tarfile.open(fileobj=io.BytesIO(ar['control.tar.gz']),mode='r:gz') as t:
        for m in t:
            if m.isdir():continue
            assert m.isfile();name=m.name.removeprefix('./');safe(name);assert name not in controls;controls[name]=t.extractfile(m).read()
    assert set(controls)=={'control','md5sums'},'No unexpected maintainer scripts'
    control=controls['control'].decode('utf-8',errors='strict');fields={line.split(': ',1)[0]:line.split(': ',1)[1] for line in control.splitlines() if ': ' in line and not line.startswith(' ')}
    assert fields['Package']==PACKAGE and fields['Version']=='2026.49.7' and fields['Architecture']=='amd64'
    assert fields['Depends']=='zenity, libwebkit2gtk-4.1-0, libgtk-3-0'
    expected={line.split(None,1)[1].strip():line.split(None,1)[0] for line in controls['md5sums'].decode().splitlines()};inventory={};elf=None
    with tarfile.open(fileobj=io.BytesIO(ar['data.tar.gz']),mode='r:gz') as t:
        for m in t:
            if m.isdir():continue
            assert m.isfile(),'No links/devices in fixed package';name=m.name.removeprefix('./');safe(name);assert name not in inventory
            b=t.extractfile(m).read();assert hashlib.md5(b).hexdigest()==expected[name]
            inventory[name]={'bytes':len(b),'mode':m.mode,'sha256':sha(b),'md5':hashlib.md5(b).hexdigest()}
            if name=='usr/bin/open-office-studio':elf=b
    assert set(inventory)==set(expected) and len(inventory)==7 and elf is not None
    assert sha(elf)==ELF_SHA and elf[:4]==b'\x7fELF' and elf[4:6]==b'\x02\x01' and int.from_bytes(elf[18:20],'little')==62
    assert inventory['usr/bin/open-office-studio']['mode']&0o111 and b'org.openaec.office-studio.qa403' in elf
    return {'control':control,'controlSha256':sha(controls['control']),'declaredDependencies':fields['Depends'].split(', '),'payload':inventory,'ELFSha256':sha(elf),'embeddedFrontendIndependentlyExtracted':False}

def qualify(zip_path,metadata,expected_inventory):
    raw=zip_path.read_bytes();assert len(raw)==ZIP_BYTES and sha(raw)==ZIP_SHA
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        assert z.testzip() is None;names=z.namelist();assert len(names)==len(set(names))==28
        for n in names:safe(n)
        assert set(names)==set(expected_inventory)
        parts={}
        for name in names:
            info=z.getinfo(name);assert not info.is_dir() and stat.S_IFMT(info.external_attr>>16) in (0,stat.S_IFREG) and not info.flag_bits&1 and info.file_size==expected_inventory[name]['bytes'];b=z.read(name);assert sha(b)==expected_inventory[name]['sha256'];parts[name]=b
    state=json.loads(parts['state.json']);request=json.loads(parts['request.json'])
    package=qualify_records(metadata['run'],metadata['jobs'],metadata['artifact'],state,request,parts)
    deb=deb_payload(parts['research.deb'])
    return {'schema':'issue403-failed-install-package-qualification-v1','run':RUN,'job':JOB,'attempt':1,'artifact':ARTIFACT,'originalRunConclusion':'failure','originalWorkPassed':False,'originalInstallExit':1,'originalNativeArms':0,'buildTypecheckSourceAuditExtractionExit':0,'ZIP':{'bytes':len(raw),'sha256':sha(raw),'members':28,'CRC':'PASS'},'research':{'source':S,'tree':TREE},'harness':H,'package':package,'DEB':deb,'reusableForBoundedNativeContinuation':True,'nativeAcceptance':False,'cause403':'OPEN'},parts
