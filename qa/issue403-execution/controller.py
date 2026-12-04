"""One-host Suite research controller. Closed input cannot execute. No publishing."""
import argparse, datetime as dt, hashlib, json, os, pathlib, re, shutil, signal, subprocess, sys, time

HERE=pathlib.Path(__file__).resolve().parent
def sha(b):return hashlib.sha256(b).hexdigest()
def now():return int(time.time()*1000)
def dump(p,v):p.write_text(json.dumps(v,indent=2)+'\n')
def utc(s):return int(dt.datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()*1000)
def validate(r,clock,cleanup=False,context=None,at=None):
    context=os.environ if context is None else context;at=now() if at is None else at
    assert r['executionApproved'] is True and r['reviewApproved'] is True and r['allocationApproved'] is True,'Closed request'
    assert re.fullmatch('[0-9a-f]{32}',r['nonce'])
    assert r['issuedAtMs']<=r['startedAtMs']
    assert r['harness']['source']==context['GITHUB_SHA']==context['GITHUB_WORKFLOW_SHA']
    assert context['GITHUB_ACTOR']=='jungle-diff' and context['GITHUB_RUN_ATTEMPT']=='1'
    assert context['GITHUB_WORKFLOW_REF']==r['workflowRef']
    assert r['startedAtMs']==clock['startedAtMs'] and r['startedAtMs']<=at
    assert r['startNotAfterMs']<=utc('2026-12-04T13:25:00Z')
    assert at<=(clock['cleanup'] if cleanup else r['startNotAfterMs'])
    assert r['research']['source']!='25ab02b9cd386c62b81e61abd2f25c44d403aefe'
    for key in ('source','tree'):assert re.fullmatch('[0-9a-f]{40}',r['research'][key])
    assert r['typecheck']['source']==r['research']['source'] and r['typecheck']['tree']==r['research']['tree'] and r['typecheck']['status']=='PASS' and r['typecheck']['fullProject'] is True
    assert clock['work']==min(r['startedAtMs']+75*60000,utc('2026-12-04T14:40:00Z'))
    assert clock['cleanup']==min(r['startedAtMs']+85*60000,utc('2026-12-04T14:50:00Z'))
    assert clock['upload']==min(r['startedAtMs']+90*60000,utc('2026-12-04T14:55:00Z'))

def main(a):
    assert sys.platform=='linux' and os.getenv('GITHUB_RUN_ID') and os.getenv('GITHUB_ACTIONS')=='true' and os.getenv('RUNNER_ENVIRONMENT')=='github-hosted','Hosted Linux CI only'
    raw=a.request.read_bytes();r=json.loads(raw);clock=json.loads(a.clock.read_bytes());validate(r,clock,a.cleanup)
    assert sha(raw)==os.environ['REQUEST_SHA256']
    manifest=(HERE/'manifest.json').read_bytes();assert sha(manifest)==r['harness']['manifestSha256']
    harness=HERE.parents[1]
    for path,digest in json.loads(manifest)['files'].items():assert sha((harness/path).read_bytes())==digest,path
    tcpath=(harness/r['typecheck']['receiptPath']).resolve();assert tcpath.is_relative_to(harness.resolve());tcraw=tcpath.read_bytes();assert sha(tcraw)==r['typecheck']['receiptSha256'];tc=json.loads(tcraw);assert tc['source']==r['research']['source'] and tc['tree']==r['research']['tree'] and tc['exitCode']==0 and tc['fullProject'] is True
    reviewraw=(HERE/'observer-review.json').read_bytes();assert sha(reviewraw)==r['observerReviewSha256'];assert json.loads(reviewraw)['status']=='PASS_SOURCE_PURE_PROPOSAL_ONLY'
    out=a.output.resolve();out.mkdir(parents=True,exist_ok=True);statepath=out/'state.json'
    assert a.cleanup or not statepath.exists(),'Refuse allocation replay/resume'
    state=json.loads(statepath.read_bytes()) if statepath.exists() else {'schema':'issue403-controller-v1','stages':[],'package':None,'workPassed':False,'passed':False,'clock':clock,'requestSha256':sha(raw)}
    env=dict(os.environ,OOS_SCOPE=r['nonce']);active=None
    def stop(*_):
        if active and active.poll() is None:
            try:os.killpg(active.pid,signal.SIGTERM)
            except PermissionError:subprocess.run(['sudo','-n','kill','-TERM','--','-'+str(active.pid)],timeout=3)
            except ProcessLookupError:pass
        raise RuntimeError('Absolute work authority ended')
    signal.signal(signal.SIGTERM,stop)
    work=out.parent/'qa403-work';work.mkdir(exist_ok=True);app=work/'app';tools=work/'tools';tools.mkdir(exist_ok=True)
    def run(name,cmd,cwd=None,root=False,cleanup=False,limit=None):
        nonlocal active
        end=clock['cleanup' if cleanup else 'work'];remaining=(end-now())/1000
        if limit:end=min(end,limit);remaining=(end-now())/1000
        assert remaining>1,name+' deadline'
        if root:cmd=['sudo','-n','env','OOS_SCOPE='+r['nonce'],'timeout','--signal=TERM','--kill-after=3s',str(max(1,int(remaining)-1))]+cmd
        row={'name':name,'argv':cmd,'startedAtMs':now(),'deadline':end};state['stages'].append(row);dump(statepath,state)
        with (out/(name+'.log')).open('wb') as log:
            active=subprocess.Popen(cmd,cwd=cwd,env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
            row['pid']=active.pid;dump(statepath,state)
            try:code=active.wait(timeout=remaining)
            except subprocess.TimeoutExpired:
                try:os.killpg(active.pid,signal.SIGTERM)
                except PermissionError:subprocess.run(['sudo','-n','kill','-TERM','--','-'+str(active.pid)],timeout=3)
                except ProcessLookupError:pass
                try:active.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    subprocess.run(['sudo','-n','kill','-KILL','--','-'+str(active.pid)],timeout=2);active.wait(timeout=2)
                raise RuntimeError(name+' timeout')
            finally:row['endedAtMs']=now();row['exit']=active.poll();dump(statepath,state)
        active=None;assert code==0,(name,code);assert now()<=end,name+' over deadline'
    try:
      if a.cleanup:
        assert state['requestSha256']==sha(raw) and state['clock']==clock
        remaining=(clock['cleanup']-now())/1000;assert remaining>8
        subprocess.run(['sudo','-n','timeout','--kill-after=2s',str(int(remaining)-1),'python3',str(HERE/'cleanup_scope.py'),'--nonce',r['nonce'],'--output',str(out/'scope-cleanup.json')],check=True,timeout=remaining)
        if state.get('package'):
            pkg=state['package']['name'];assert re.fullmatch('[a-z0-9][a-z0-9+.-]*',pkg)
            run('remove-own-package',['dpkg','--remove',pkg],root=True,cleanup=True)
        state['cleanupCompletedAtMs']=now();state['scopeClosed']=json.loads((out/'scope-cleanup.json').read_bytes())['closed'];state['passed']=bool(state.get('workPassed') and state['scopeClosed']);dump(statepath,state);return 0
      setup_end=min(clock['work'],r['startedAtMs']+15*60000)
      run('init',['git','init','--quiet',str(app)],limit=setup_end)
      run('remote',['git','remote','add','origin','https://github.com/OpenAEC-Foundation/open-office-studio.git'],app,limit=setup_end)
      run('source',['git','fetch','--no-tags','--depth=1','origin',r['research']['source']],app,limit=setup_end)
      run('checkout',['git','checkout','--detach',r['research']['source']],app,limit=setup_end)
      assert subprocess.check_output(['git','rev-parse','HEAD^{tree}'],cwd=app,text=True).strip()==r['research']['tree']
      for path,digest in tc['sourceFiles'].items():assert sha((app/path).read_bytes())==digest,path
      trace_source=json.loads((HERE/'trace-source-contract.json').read_bytes());assert trace_source['source']==r['research']['source']
      for path,digest in trace_source['files'].items():assert sha((app/path).read_bytes())==digest,path
      assert sha((app/'pnpm-lock.yaml').read_bytes())==tc['lockSha256'] and sha((app/'package.json').read_bytes())==tc['packageSha256']
      config=json.loads((app/'src-tauri/tauri.conf.json').read_bytes());assert config['identifier']=='org.openaec.office-studio.qa403' and 'QA403' in config['productName']
      versions=[]
      for kind,major,tail in [('node','22','x64/bin/node'),('Python','3.12','x64/bin/python')]:
        candidates=sorted(pathlib.Path('/opt/hostedtoolcache',kind).glob(major+'.*/'+tail),key=lambda p:tuple(map(int,p.parents[2].name.split('.'))));assert candidates,'missing hosted '+kind;binary=candidates[-1];env['PATH']=str(binary.parent)+os.pathsep+env['PATH'];version=subprocess.check_output([str(binary),'--version'],text=True).strip();assert version.startswith('v22.' if kind=='node' else 'Python 3.12.');versions.append({'tool':kind,'version':version,'path':str(binary),'sha256':sha(binary.read_bytes())})
      dump(out/'host-tools.json',versions)
      run('pnpm-tool',['npm','install','--prefix',str(tools),'--ignore-scripts','--no-audit','--no-fund','pnpm@11.25.0'],limit=setup_end)
      env['PATH']=str(tools/'node_modules/.bin')+os.pathsep+env['PATH']
      run('apt-source',['python3',str(app/'scripts/gebruik-ubuntu-hoofdarchief.py'),'/etc/apt'],root=True,limit=setup_end)
      run('apt-update',['apt-get','update'],root=True,limit=setup_end)
      run('apt',['apt-get','install','-y','--no-install-recommends','libwebkit2gtk-4.1-dev','libgtk-3-dev','libayatana-appindicator3-dev','librsvg2-dev','patchelf','squashfs-tools','poppler-utils','webkit2gtk-driver','xvfb','dbus-x11','tesseract-ocr','tesseract-ocr-eng'],root=True,limit=setup_end)
      env['RUSTUP_TOOLCHAIN']='stable';run('rust-version',['rustc','--version'],limit=setup_end)
      run('rust-target',['rustup','target','add','--toolchain','stable','wasm32-unknown-unknown'],limit=setup_end)
      run('tauri-driver',['cargo','install','tauri-driver','--version','2.1.0','--locked','--root',str(work/'driver')],limit=setup_end);env['PATH']=str(work/'driver/bin')+os.pathsep+env['PATH']
      run('dependencies',['pnpm','install','--frozen-lockfile'],app,limit=setup_end)
      run('pillow',['python','-m','pip','install','Pillow==12.0.0'],limit=setup_end)
      for helper in ['haal-lettertypen.mjs','haal-woordenboeken.mjs']:run(helper,['node','scripts/'+helper],app,limit=setup_end)
      run('full-typecheck',['pnpm','exec','tsc','--noEmit'],app,limit=setup_end)
      env.update(VITE_PPTX_SAVE_TRACE='1',VITE_STUDIO_VARIANT='office')
      build_end=min(clock['work'],now()+45*60000)
      run('one-suite-build',['pnpm','desktop:build','--bundles','deb','--','--locked'],app,limit=build_end)
      source_paths=['src','scripts','src-tauri/tauri.conf.json','src-tauri/Cargo.toml','src-tauri/Cargo.lock','package.json','pnpm-lock.yaml','vite.config.ts','tests/fixtures/presentatie-403.pptx']
      run('source-unchanged-before-native',['git','diff','--exit-code','HEAD','--',*source_paths],app)
      packages=list((app/'src-tauri/target/release/bundle/deb').glob('*.deb'));assert len(packages)==1
      package=packages[0];shutil.copyfile(package,out/'research.deb');name=subprocess.check_output(['dpkg-deb','-f',str(package),'Package'],text=True).strip();assert re.fullmatch('[a-z0-9][a-z0-9+.-]*',name)
      extracted=work/'payload';run('extract',['dpkg-deb','-x',str(package),str(extracted)])
      elf=extracted/'usr/bin/open-office-studio';assert elf.is_file();elfsha=sha(elf.read_bytes());assert not pathlib.Path('/usr/bin/open-office-studio').exists(),'pre-existing app'
      state['package']={'name':name,'sha256':sha(package.read_bytes()),'ELFSha256':elfsha,'source':r['research'],'flags':{'VITE_PPTX_SAVE_TRACE':'1','VITE_STUDIO_VARIANT':'office'},'frontend':{str(p.relative_to(app/'dist')):sha(p.read_bytes()) for p in (app/'dist').rglob('*') if p.is_file()}};dump(statepath,state)
      run('install',['dpkg','--install',str(package)],root=True);assert sha(pathlib.Path('/usr/bin/open-office-studio').read_bytes())==elfsha
      entries=re.findall(r'<script[^>]+type="module"[^>]+src="([^"]+)"',(app/'dist/index.html').read_text());assert len(entries)==1
      native_end=min(clock['work'],now()+15*60000)
      run('native',['dbus-run-session','--','xvfb-run','-a','-s','-screen 0 1280x900x24','python',str(HERE/'native.py'),'--app-root',str(app),'--app','/usr/bin/open-office-studio','--elf-sha',elfsha,'--entry',entries[0].removeprefix('.'),'--output',str(out/'native'),'--work-deadline-ms',str(native_end)],limit=native_end)
      for path,digest in tc['sourceFiles'].items():assert sha((app/path).read_bytes())==digest,path
      run('source-unchanged-after-native',['git','diff','--exit-code','HEAD','--',*source_paths],app)
      native=json.loads((out/'native/native-report.json').read_bytes());assert native['passed'] and native['ownProcessesClosed'];state['workPassed']=True;state['verdict']='NOT_REPRODUCED';dump(statepath,state);return 0
    except BaseException as e:
        state['error']=str(e)
        proof=out/'native/native-report.json'
        if proof.exists():state['nativeVerdict']=json.loads(proof.read_bytes()).get('verdict','INCONCLUSIVE');state['nativeReportSha256']=sha(proof.read_bytes())
        dump(statepath,state);return 1

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--request',type=pathlib.Path,required=True);p.add_argument('--clock',type=pathlib.Path,required=True);p.add_argument('--output',type=pathlib.Path,required=True);p.add_argument('--cleanup',action='store_true');sys.exit(main(p.parse_args()))
