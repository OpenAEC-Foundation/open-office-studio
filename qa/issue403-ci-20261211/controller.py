"""Private Linux Suite-only producer. Import is pure; execution requires root's fresh CI request."""
import base64,hashlib,importlib.util,json,os,pathlib,re,shutil,subprocess,sys,time,traceback,tomllib
from authority import load,verify,sha,OBSERVER
from processes import execute,members,close_owned,identity,same
ROOT=pathlib.Path(__file__).resolve().parents[2]
HERE=pathlib.Path(__file__).resolve().parent
OUT=ROOT/'.local/issue403-ci'
RESEARCH=ROOT/'qa/issue403-research-20261211'
def dump(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,indent=2)+'\n')
def file_hash(p,maximum=1024*1024*1024):
    a=p.stat();assert p.is_file() and not p.is_symlink() and 0<=a.st_size<=maximum
    with p.open('rb') as f:h=hashlib.file_digest(f,'sha256').hexdigest()
    b=p.stat();assert (a.st_dev,a.st_ino,a.st_size,a.st_mtime_ns)==(b.st_dev,b.st_ino,b.st_size,b.st_mtime_ns)
    return dict(bytes=b.st_size,sha256=h,stat=[b.st_dev,b.st_ino,b.st_size,b.st_mtime_ns])
def inventory(root):
    rows=[];total=0
    for p in sorted(root.rglob('*')):
        assert len(rows)<8192
        if p.is_symlink():
            assert p.resolve().is_relative_to(root.resolve());rows.append(dict(path=p.relative_to(root).as_posix(),symlink=os.readlink(p)));continue
        if p.is_file():
            f=file_hash(p);total+=f['bytes'];assert total<=1024*1024*1024
            rows.append(dict(path=p.relative_to(root).as_posix(),**f))
    return rows
def elf_header(data):
    assert len(data)>=64 and data[:6]==b'\x7fELF\x02\x01' and int.from_bytes(data[18:20],'little')==62,'Not an ELF64 little-endian x86-64 payload'
    return dict(classBits=64,endianness='little',machine=62)
def capture(argv,limit=8*1024*1024):
    try:b=subprocess.check_output(argv,cwd=ROOT,timeout=10,stderr=subprocess.PIPE);assert len(b)<=limit;return b
    except BaseException as e:
        OUT.mkdir(parents=True,exist_ok=True)
        if not (OUT/'first-capture-error.json').exists():dump(OUT/'first-capture-error.json',dict(argv=argv,error=repr(e),stdout=(getattr(e,'stdout',None) or b'').decode(errors='replace')[:65536],stderr=(getattr(e,'stderr',None) or b'').decode(errors='replace')[:65536]))
        raise
def source_gate(plan):
    r=plan['request'];git=lambda *a:capture(['git',*a])
    assert git('rev-parse','HEAD').decode().strip()==r['sourceCommit']
    assert git('rev-parse','HEAD^{tree}').decode().strip()==r['sourceTree']
    assert not git('status','--porcelain').strip()
    paths=git('diff','--name-only',OBSERVER,'HEAD').decode().splitlines()
    assert all(p=='.github/workflows/desktop.yml' or p=='qa/issue403-research-20261211/overlay.proposed.json' or p.startswith('qa/issue403-ci-20261211/') for p in paths),'Frozen observer/product input changed'
    manifest=git('show','HEAD:qa/issue403-ci-20261211/manifest.json');assert sha(manifest)==r['manifestSha256']
    for row in json.loads(manifest)['inputs']:
        canonical=git('show','HEAD:'+row['path']);assert sha(canonical)==row['sha256'] and len(canonical)==row['bytes']
        assert (ROOT/row['path']).read_bytes()==canonical
    conf=json.loads((ROOT/'src-tauri/tauri.conf.json').read_bytes());pkg=json.loads((ROOT/'package.json').read_bytes());overlay=json.loads((RESEARCH/'overlay.proposed.json').read_bytes())
    original_overlay=json.loads(git('show',OBSERVER+':qa/issue403-research-20261211/overlay.proposed.json'));assert original_overlay.pop('version')=='2026.50.101';assert overlay==original_overlay
    assert conf['version']==pkg['version']=='2026.50.1' and 'version' not in overlay
    assert tomllib.loads((ROOT/'src-tauri/Cargo.toml').read_text())['package']['version']=='2026.50.1'
    assert overlay['identifier']=='org.openaec.office-studio.qa403'
    assert {k:v for k,v in overlay['app']['windows'][0].items() if k!='title'}=={k:v for k,v in conf['app']['windows'][0].items() if k!='title'}
    return dict(source=r['sourceCommit'],tree=r['sourceTree'],lock=file_hash(ROOT/'pnpm-lock.yaml'),cargoLock=file_hash(ROOT/'src-tauri/Cargo.lock'),flags={'VITE_STUDIO_VARIANT':'office','VITE_PPTX_SAVE_TRACE':'1'},config=conf,overlay=overlay,fullGitInputs=git('ls-tree','-r','HEAD').decode().splitlines())
def run(plan,phase,label,argv,extra=None,max_seconds=None):
    deadline=verify(plan,base64.b64decode(os.environ['ISSUE403_REQUEST_BASE64']),os.environ['ISSUE403_REQUEST_SHA256'],os.environ,int(time.time()*1000),phase)/1000
    if max_seconds:deadline=min(deadline,time.time()+max_seconds)
    # Keep the fresh ownership nonce even in root-owned apt descendants; a sudo PTY/session escape is not silently closed.
    if argv[:2]==['sudo','-n']:argv=[*argv[:2],'--preserve-env=OOS_SCOPE',*argv[2:]]
    return execute(argv,ROOT,{**os.environ,'OOS_SCOPE':plan['request']['nonce'],**(extra or {})},deadline,OUT/'commands'/label)
def asset_contract():
    fonts=json.loads((ROOT/'assets/lettertypen.json').read_bytes());dictionaries=json.loads((ROOT/'assets/woordenboeken.json').read_bytes());rows=[]
    for family in fonts['families']:
        for f in family['bestanden']:
            p=ROOT/'public/fonts/extra'/f['bestand'];actual=file_hash(p);assert actual['sha256']==f['sha256'];rows.append(dict(path=str(p.relative_to(ROOT)),**actual))
        license_file=ROOT/'public/licenses/fonts-extra'/(re.sub(r'\s+','',family['familie'])+'-'+family['licentie']+'.txt');assert file_hash(license_file)['sha256']==family['licentiebestand']['sha256']
    for item in dictionaries['woordenboeken']:
        for ext in ['aff','dic']:
            p=ROOT/'public/woordenboeken'/(item['id']+'.'+ext);actual=file_hash(p);assert actual['sha256']==item[ext]['sha256'];rows.append(dict(path=str(p.relative_to(ROOT)),**actual))
        assert file_hash(ROOT/'public/licenses/woordenboeken'/(item['id']+'-LICENSE.txt'))['sha256']==item['licentiebestand']['sha256']
    return dict(manifests={p:file_hash(ROOT/p) for p in ['assets/lettertypen.json','assets/woordenboeken.json']},qualified=rows,allFonts=inventory(ROOT/'public/fonts'),dictionaries=inventory(ROOT/'public/woordenboeken'),licenses=inventory(ROOT/'public/licenses'))
def frontend_contract():
    index=(ROOT/'dist/index.html').read_bytes();assert 0<len(index)<=65536
    literals=re.findall(r'<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"',index.decode())
    assert len(literals)==1 and re.fullmatch(r'/assets/[A-Za-z0-9_.-]+\.js',literals[0])
    module=ROOT/'dist'/literals[0].lstrip('/');data=module.read_bytes();assert 0<len(data)<=8*1024*1024
    return dict(moduleLiteral=literals[0],indexSha256=sha(index),indexBase64=base64.b64encode(index).decode(),moduleSha256=sha(data))
def prepare(p):
    assert sys.platform=='linux' and os.uname().machine=='x86_64'
    OUT.mkdir(parents=True,exist_ok=False)
    dump(OUT/'source.json',source_gate(p));shutil.copyfile(os.environ['ISSUE403_RAW_REQUEST'],OUT/'root-request.json');shutil.copyfile(os.environ['ISSUE403_PLAN'],OUT/'first-clock.json')
    dump(OUT/'host-image.json',dict(osRelease=pathlib.Path('/etc/os-release').read_text(),uname=list(os.uname()),image={k:os.getenv(k) for k in ['ImageOS','ImageVersion','RUNNER_OS','RUNNER_ARCH','RUNNER_ENVIRONMENT']}))
    key=pathlib.Path('/usr/share/keyrings/ubuntu-archive-keyring.gpg');assert 0<key.stat().st_size<=2*1024*1024
    with key.open('rb') as f:
        before=os.fstat(f.fileno());keybytes=f.read(2*1024*1024+1);after=os.fstat(f.fileno())
    assert len(keybytes)<=2*1024*1024 and (before.st_dev,before.st_ino,before.st_size,before.st_mtime_ns)==(after.st_dev,after.st_ino,after.st_size,after.st_mtime_ns)
    dump(OUT/'keyring-facts.json',dict(path=str(key),realpath=str(key.resolve()),symlink=key.is_symlink(),lstat=list(key.lstat()),targetStat=list(key.stat()),sha256=sha(keybytes)))
    # Fresh standard apt authentication; no old symlink/type allowance or previous run's result.
    run(p,'setup','ubuntu-main',['sudo','-n',sys.executable,'scripts/gebruik-ubuntu-hoofdarchief.py','/etc/apt'])
    run(p,'setup','apt-update',['sudo','-n','apt-get','-o','Acquire::Retries=0','update'])
    packages=['libwebkit2gtk-4.1-dev','libgtk-3-dev','libayatana-appindicator3-dev','librsvg2-dev','patchelf','webkit2gtk-driver','xvfb','dbus-x11','tesseract-ocr','tesseract-ocr-eng','zenity']
    run(p,'setup','apt-install',['sudo','-n','env','DEBIAN_FRONTEND=noninteractive','apt-get','install','-y','--no-install-recommends',*packages])
    run(p,'setup','pnpm-install',['pnpm','install','--frozen-lockfile'])
    run(p,'setup','fonts',['node','scripts/haal-lettertypen.mjs']);run(p,'setup','dictionaries',['node','scripts/haal-woordenboeken.mjs'])
    run(p,'setup','tauri-driver',['cargo','install','tauri-driver','--version','2.1.0','--locked','--root',str(OUT/'tools')])
    envpath=str(OUT/'tools/bin')+os.pathsep+os.environ['PATH'];dump(OUT/'toolchain.json',{name:capture(argv).decode() for name,argv in [('node',['node','--version']),('pnpm',['pnpm','--version']),('rustc',['rustc','--version']),('cargo',['cargo','--version']),('python',[sys.executable,'--version'])]})
    tools={name:dict(path=str(pathlib.Path(shutil.which(name,path=envpath)).resolve()),**file_hash(pathlib.Path(shutil.which(name,path=envpath)).resolve())) for name in ['tauri-driver','WebKitWebDriver','Xvfb','dbus-run-session','zenity']}
    dump(OUT/'tools.json',tools)
    run(p,'setup','fresh-package-versions',['dpkg-query','-W','ubuntu-keyring','libwebkit2gtk-4.1-0','webkit2gtk-driver','xvfb','dbus-x11','zenity'])
    run(p,'setup','keyring-package-verify',['dpkg','--verify','ubuntu-keyring'])
    assert not (OUT/'commands/keyring-package-verify.stdout').read_bytes().strip(),'Unexpected package verification facts'
    dump(OUT/'prepared.json',dict(complete=True,assets=asset_contract(),tauriDriverVersionOutput=capture([tools['tauri-driver']['path'],'--version']).decode().strip()))
def build(p):
    assert json.loads((OUT/'prepared.json').read_bytes())['complete'];source_gate(p)
    run(p,'build','suite-deb-build',['pnpm','exec','tauri','build','--bundles','deb','--config',str(RESEARCH/'overlay.proposed.json'),'--','--locked'],{'VITE_STUDIO_VARIANT':'office','VITE_PPTX_SAVE_TRACE':'1','OOS_LETTERTYPEN_OFFLINE':'1','OOS_WOORDENBOEKEN_OFFLINE':'1'},1500)
    source_gate(p);dump(OUT/'frontend.json',frontend_contract());dump(OUT/'frontend-files.json',inventory(ROOT/'dist'));dump(OUT/'built-assets.json',asset_contract())
    candidates=list((ROOT/'src-tauri/target/release/bundle/deb').glob('*.deb'));assert len(candidates)==1
    original=file_hash(candidates[0])
    deb=OUT/'package/original.deb';deb.parent.mkdir();shutil.copyfile(candidates[0],deb)
    assert file_hash(deb)['sha256']==original['sha256'] and file_hash(candidates[0])==original
    dump(OUT/'built-package.json',dict(debPath=str(deb),**file_hash(deb),frontend=frontend_contract()))
def package(p):
    source_gate(p);b=json.loads((OUT/'built-package.json').read_bytes());deb=pathlib.Path(b['debPath']);assert file_hash(deb)['sha256']==b['sha256']
    field=lambda name:capture(['dpkg-deb','--field',str(deb),name]).decode().strip()
    package_name=field('Package');assert package_name=='open-office-studio-qa403-shared-context';assert field('Version')=='2026.50.1' and field('Architecture')=='amd64'
    temp=pathlib.Path(os.environ['RUNNER_TEMP'])/('issue403-extracted-'+p['request']['nonce']);assert not temp.exists()
    run(p,'qualify','independent-deb-extract',['dpkg-deb','--extract',str(deb),str(temp)])
    elf=temp/'usr/bin/open-office-studio';payload=file_hash(elf)
    with elf.open('rb') as f:header=elf_header(f.read(64))
    dump(OUT/'package/control.json',{name:field(name) for name in ['Package','Version','Architecture','Depends']});dump(OUT/'package/payload-files.json',inventory(temp))
    run(p,'qualify','install-own-deb',['sudo','-n','env','DEBIAN_FRONTEND=noninteractive','apt-get','install','-y','--no-install-recommends',str(deb)])
    installed=pathlib.Path('/usr/bin/open-office-studio');assert file_hash(installed)['sha256']==payload['sha256']
    actual=capture(['dpkg-query','-W','-f=${Package}\t${Version}\n',package_name]).decode();assert actual.strip()==package_name+'\t2026.50.1'
    ledger=dict(sourceCommit=p['request']['sourceCommit'],sourceTree=p['request']['sourceTree'],version='2026.50.1',identity='org.openaec.office-studio.qa403',traceFlag='1',debSha256=b['sha256'],debBytes=b['bytes'],elfSha256=payload['sha256'],elfBytes=payload['bytes'],elfHeader=header,installed=str(installed),frontend=b['frontend'],dpkgInstalled=actual)
    dump(OUT/'package-ledger.json',ledger)
def native(p):
    ledger=json.loads((OUT/'package-ledger.json').read_bytes());tools=json.loads((OUT/'tools.json').read_bytes())
    env={'OOS_SCOPE':p['request']['nonce'],'PATH':str(OUT/'tools/bin')+os.pathsep+os.environ['PATH'],'GDK_BACKEND':'x11','LIBGL_ALWAYS_SOFTWARE':'1','WEBKIT_DISABLE_DMABUF_RENDERER':'1','TAURI_WEBVIEW_AUTOMATION':'true'}
    # Fresh actual UA/native index/module qualification is not borrowed from B1 or interpreted as functional proof.
    run(p,'qualify','fresh-fingerprint',['dbus-run-session','--','xvfb-run','-a','-s','-screen 0 1600x1200x24',sys.executable,str(HERE/'fingerprint.py')],env,180)
    fp=json.loads((OUT/'fingerprint/report.json').read_bytes());assert fp['normalExit'] and fp['driverClosed'] and fp['frontendQualified'];assert fp['elfSha256']==ledger['elfSha256']
    now=int(time.time()*1000);assert now+16*60000+10000<=p['cleanupEndMs'] and now+15*60000<=p['nativeEndMs'],'Full native15m + cleanup60s + own hard-closure reserve unavailable'
    sys.path.insert(0,str(RESEARCH));from policy import INPUTS,DIR
    own=capture(['git','ls-tree','-r','--name-only','HEAD','--',DIR]).decode().splitlines();files={name:sha(capture(['git','show','HEAD:'+name])) for name in sorted(set(INPUTS+own))}
    tools_hashes={name:tools[name]['sha256'] for name in ['tauri-driver','WebKitWebDriver']}
    host=dict(platform=fp['platform'],ua=fp['ua'],tauriDriver='2.1.0',tauriDriverVersionOutput=json.loads((OUT/'prepared.json').read_bytes())['tauriDriverVersionOutput'],webkitVersion=capture(['dpkg-query','-W','libwebkit2gtk-4.1-0','webkit2gtk-driver']).decode().strip(),prerequisitesQualified=True,toolHashes=tools_hashes)
    req=dict(executionApproved=True,reviewApproved=True,allocationApproved=True,allowNative=True,allowBuild=False,allowRetry=False,allowMain=False,allowPublish=False,allowFeedbackSend=False,scope='ISSUE403_SHARED_CONTEXT_PAIR_V1',nonce=p['request']['nonce'],sourceCommit=p['request']['sourceCommit'],sourceTree=p['request']['sourceTree'],package=ledger,host=host,startedAtMs=now,workDeadlineMs=now+15*60000,cleanupDeadlineMs=now+16*60000,hardStopMs=p['uploadEndMs'],files=files)
    request=OUT/'native-request.json';dump(request,req)
    run(p,'cleanup','shared-context-pair',['dbus-run-session','--','xvfb-run','-a','-s','-screen 0 1600x1200x24',sys.executable,str(HERE/'native-entry.py'),'--request',str(request),'--app-root',str(ROOT),'--app',ledger['installed'],'--deb',str(OUT/'package/original.deb'),'--elf-sha',ledger['elfSha256'],'--entry',ledger['frontend']['moduleLiteral'],'--output',str(OUT/'native'),'--work-deadline-ms',str(req['workDeadlineMs'])],env,max(.1,req['cleanupDeadlineMs']/1000-time.time()))
    report=json.loads((OUT/'native/native-report.json').read_bytes());assert report['passed'] and report['ownProcessesClosed'] and not report['cleanupErrors']
    assert len(report['normalExit'])==4 and len({x['pid'] for x in report['processes']})==4 and fp['pid'] not in [x['pid'] for x in report['processes']]
    fp_profile=pathlib.Path(fp['profile']).resolve();pair_profile=pathlib.Path(report['sharedContext']['profile']).resolve()
    assert fp_profile!=pair_profile and not fp_profile.is_relative_to(pair_profile) and not pair_profile.is_relative_to(fp_profile)
    assert file_hash(pathlib.Path(ledger['installed']))['sha256']==ledger['elfSha256'];source_gate(p)
    dump(OUT/'result.json',dict(status='DIAGNOSTIC_NOT_REPRODUCED_SHARED_CONTEXT_ONLY',source=p['request']['sourceCommit'],tree=p['request']['sourceTree'],fingerprintFunctionalPass=False,issueFixed=False,stableRelease=False,native=report['verdict']))
def cleanup(p):
    # No app/window input, no names/global kill. Only previously spawned and birth-bound own command sessions.
    report=dict(commands=[],unknownScopedProcesses=[],remaining=[],closed=False)
    end=p['cleanupEndMs']/1000
    for path in sorted((OUT/'commands').glob('*.json')):
        value=json.loads(path.read_bytes());leader=value.get('leader')
        if leader and members(leader):report['commands'].append(dict(receipt=str(path),closure=close_owned(leader,min(end,time.time()+8))))
    nonce=os.fsencode('OOS_SCOPE='+p['request']['nonce'])
    for path in pathlib.Path('/proc').glob('[0-9]*'):
        try:
            if nonce in path.joinpath('environ').read_bytes().split(b'\0'):
                # Escaped-session processes are retained as an explicit unknown, never guessed safe to kill.
                report['unknownScopedProcesses'].append(dict(identity=identity(path.name),exe=str(path.joinpath('exe').resolve())))
        except OSError:pass
    for path in sorted((OUT/'commands').glob('*.json')):
        value=json.loads(path.read_bytes())
        if value.get('leader'):report['remaining']+=members(value['leader'])
    report['closed']=not report['remaining'] and not report['unknownScopedProcesses'];report['finishedMs']=int(time.time()*1000)
    report['executionComplete']=(OUT/'result.json').is_file() and not (OUT/'primary-error.json').exists()
    dump(OUT/'cleanup.json',report)
    assert report['closed'] and report['finishedMs']<p['cleanupEndMs'],'Own cleanup unconfirmed or late'
def main():
    phase=sys.argv[1];assert phase in ['prepare','build','package','native','cleanup']
    clock={'prepare':'setup','build':'build','package':'qualify','native':'qualify','cleanup':'cleanup'}[phase]
    try:
        reserve={'prepare':300000,'build':1500000,'package':240000,'native':180000,'cleanup':0}[phase]
        p=load(clock,reserve)
        if phase!='cleanup':source_gate(p)
        {'prepare':prepare,'build':build,'package':package,'native':native,'cleanup':cleanup}[phase](p)
    except BaseException as e:
        OUT.mkdir(parents=True,exist_ok=True)
        error=OUT/'primary-error.json'
        if not error.exists():dump(error,dict(phase=phase,type=type(e).__name__,message=str(e),stack=traceback.format_exc()))
        return 1
    return 0
if __name__=='__main__':sys.exit(main())
