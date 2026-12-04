"""One separately allocated no-build consumer of the exact failed-install artifact."""
import argparse,hashlib,json,os,pathlib,re,signal,subprocess,sys,time,stat
from datetime import datetime
from qualify import qualify,RUN,JOB,ARTIFACT,H,S,TREE,ZIP_SHA,ZIP_BYTES,DEB_SHA,ELF_SHA,PACKAGE
from driver_tool import verify_driver
from apt_scope import create_scope,apt_argv,verify_dump,verify_scope,retain_static
HERE=pathlib.Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'issue403-keyring-trust'))
from trust import opt_in,read_fd,qualify_source,check_private,EMPTY
sha=lambda b:hashlib.sha256(b).hexdigest()
now=lambda:int(time.time()*1000)
utc=lambda s:int(datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()*1000)

def clock_for(start):return {'startedAtMs':start,'prep':min(start+7*60000,utc('2026-12-04T14:40:00Z')),'work':min(start+22*60000,utc('2026-12-04T14:40:00Z')),'cleanup':min(start+27*60000,utc('2026-12-04T14:50:00Z')),'upload':min(start+30*60000,utc('2026-12-04T14:55:00Z'))}
def host_context(platform,context):assert platform=='linux' and context.get('GITHUB_ACTIONS')=='true' and context.get('RUNNER_ENVIRONMENT')=='github-hosted' and re.fullmatch('[0-9]+',context.get('GITHUB_RUN_ID','')) and context['GITHUB_RUN_ID']!=str(RUN)
def validate(r,c,context,at,cleanup=False):
    assert r['schema']=='issue403-no-build-consumer-request-v1' and all(r[k] is True for k in ['executionApproved','reviewApproved','allocationApproved'])
    assert re.fullmatch('[0-9a-f]{32}',r['nonce']) and r['nonce']!='d5f50ed4dd406c36b969d5d7ec04fa33' and r['priorAuthorityConsumed'] is True
    assert r['issuedAtMs']<=r['startedAtMs']<=at and c==clock_for(r['startedAtMs'])
    assert r['startNotAfterMs']<=utc('2026-12-04T14:18:00Z') and at<=(c['cleanup'] if cleanup else r['startNotAfterMs'])
    assert context['GITHUB_ACTOR']=='jungle-diff' and context['GITHUB_RUN_ATTEMPT']=='1' and context['GITHUB_WORKFLOW_REF']==r['workflowRef']
    assert r['harness']['source']==context['GITHUB_SHA']==context['GITHUB_WORKFLOW_SHA'] and r['harness']['source']!=H
    assert r['research']=={'source':S,'tree':TREE}
    assert r['producer']=={'run':RUN,'job':JOB,'attempt':1,'harness':H,'artifact':ARTIFACT,'zipBytes':ZIP_BYTES,'zipSha256':ZIP_SHA,'DEBSha256':DEB_SHA,'ELFSha256':ELF_SHA}

def official_candidates(text,packages):
    blocks=re.split(r'(?m)^(?=\S[^\n]*:\n)',text)
    for package in packages:
        block=next((b for b in blocks if b.startswith(package+':\n')),None);assert block,package
        candidate=re.search(r'^\s*Candidate: (\S+)$',block,re.M);assert candidate and candidate[1]!='(none)',package
        lines=block.splitlines();start=next((i for i,line in enumerate(lines) if re.fullmatch(r'\s*(?:\*\*\*\s*)?'+re.escape(candidate[1])+r'\s+\d+',line)),None);assert start is not None,package
        urls=[];seen=set();installed=re.search(r'^\s*Installed: (\S+)$',block,re.M);assert installed,package
        for line in lines[start+1:]:
            if not line.strip():continue
            assert '\t' not in line,package
            indentation=len(line)-len(line.lstrip(' '))
            if indentation<8 and re.fullmatch(r' *(?:\*\*\* +)?\S+ +\d+',line):break
            assert indentation>=8 and line.strip() not in seen,'malformed/duplicate candidate origin';seen.add(line.strip())
            if re.fullmatch(r' {8,}100 /var/lib/dpkg/status',line):
                assert installed[1]==candidate[1] and installed[1]!='(none)','status does not belong to selected installed version';continue
            assert re.fullmatch(r' {8,}\d+ https?://(?:archive|security)\.ubuntu\.com/ubuntu jammy(?:-updates|-security|-backports)?/\S+ (?:amd64|all) Packages',line),'foreign/unknown candidate origin'
            urls.append(line)
        assert urls,package

def main(a):
    host_context(sys.platform,os.environ)
    r=json.loads(a.request.read_bytes());c=json.loads(a.clock.read_bytes());validate(r,c,os.environ,now(),a.cleanup);assert sha(a.request.read_bytes())==os.environ['REQUEST_SHA256']
    manifest=(HERE/'manifest.json').read_bytes();assert sha(manifest)==r['harness']['manifestSha256'];root=HERE.parents[1]
    for path,digest in json.loads(manifest)['files'].items():assert sha((root/path).read_bytes())==digest,path
    out=a.output.resolve();out.mkdir(parents=True,exist_ok=True);statepath=out/'state.json';assert a.cleanup or not statepath.exists(),'No replay/resume'
    state=json.loads(statepath.read_bytes()) if statepath.exists() else {'schema':'issue403-no-build-controller-v1','clock':c,'requestSha256':sha(a.request.read_bytes()),'stages':[],'package':None,'workPassed':False,'passed':False}
    assert state['clock']==c and state['requestSha256']==sha(a.request.read_bytes())
    def save():statepath.write_text(json.dumps(state,indent=2)+'\n')
    env=dict(os.environ,OOS_SCOPE=r['nonce']);active=None
    def stop(*_):
        if active and active.poll() is None:subprocess.run(['sudo','-n','kill','-TERM','--','-'+str(active.pid)],timeout=3)
        raise RuntimeError('Work authority ended')
    signal.signal(signal.SIGTERM,stop)
    def command(name,argv,cwd=None,rootcmd=False,limit=None,capture=False):
        nonlocal active
        end=min(c['cleanup'] if a.cleanup else c['work'],limit or c['upload']);remaining=(end-now())/1000;assert remaining>1,name+' deadline'
        if rootcmd:argv=['sudo','-n','env','OOS_SCOPE='+r['nonce'],'timeout','--signal=TERM','--kill-after=3s',str(max(1,int(remaining)-1)),*argv]
        row={'name':name,'argv':argv,'startedAtMs':now(),'deadline':end};state['stages'].append(row);save()
        with (out/(name+'.log')).open('wb') as log:
            active=subprocess.Popen(argv,cwd=cwd,env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True);row['pid']=active.pid;save()
            try:code=active.wait(timeout=remaining)
            except subprocess.TimeoutExpired:
                subprocess.run(['sudo','-n','kill','-TERM','--','-'+str(active.pid)],timeout=2)
                try:active.wait(timeout=2)
                except subprocess.TimeoutExpired:subprocess.run(['sudo','-n','kill','-KILL','--','-'+str(active.pid)],timeout=2);active.wait(timeout=2)
                raise RuntimeError(name+' timeout')
            finally:row.update(endedAtMs=now(),exit=active.poll());save()
        active=None;assert code==0 and now()<=end,(name,code);return (out/(name+'.log')).read_bytes() if capture else None
    try:
        if a.cleanup:
            seconds=(c['cleanup']-now())/1000;assert seconds>8
            subprocess.run(['sudo','-n','timeout','--kill-after=2s',str(int(seconds)-1),'python3',str(root/'qa/issue403-execution/cleanup_scope.py'),'--nonce',r['nonce'],'--output',str(out/'scope-cleanup.json')],check=True,timeout=seconds)
            if state['package']:command('remove-own-package',['dpkg','--remove',PACKAGE],rootcmd=True)
            state['scopeClosed']=json.loads((out/'scope-cleanup.json').read_bytes())['closed'];state['passed']=bool(state['workPassed'] and state['scopeClosed']);state['cleanupCompletedAtMs']=now();save();return 0
        osrelease=pathlib.Path('/etc/os-release').read_text();release=dict(line.split('=',1) for line in osrelease.splitlines() if '=' in line);assert release['ID'].strip('"')=='ubuntu' and release['VERSION_ID'].strip('"')=='22.04' and os.uname().machine=='x86_64';(out/'os-release.txt').write_text(osrelease)
        work=out.parent/'qa403-consumer-work';work.mkdir(exist_ok=False);app=work/'app';prep=c['prep']
        apt=None;use_pinned=opt_in(r)
        if use_pinned:
            status=command('pinned-keyring-package',['dpkg-query','-W','-f','${Package} ${db:Status-Status} ${Version} ${Architecture}\n','ubuntu-keyring'],limit=prep,capture=True).decode()
            assert command('pinned-keyring-verification',['dpkg','--verify','ubuntu-keyring'],limit=prep,capture=True)==b''
            owner=command('pinned-keyring-owner',['dpkg-query','--search','/usr/share/keyrings/ubuntu-archive-keyring.gpg'],limit=prep,capture=True).decode()
            data,record=read_fd('/usr/share/keyrings/ubuntu-archive-keyring.gpg');package_facts={'status':status,'verifyExit':0,'verifyStdoutSha256':EMPTY,'verifyStderrSha256':EMPTY,'search':owner}
            state['pinnedKeyringCandidate']={'source':record,'payloadBytes':len(data),'payloadSha256':sha(data),'package':package_facts};save()
            state['pinnedKeyringQualification']=qualify_source(r,record,data,package_facts)
            apt=create_scope(work,r['nonce'],data);state['pinnedKeyringPrivateCopy']=check_private(apt);state['aptBinding']=apt;save();retain_static(apt,out/'owned-apt');binding=work/'apt-binding.json';binding.write_text(json.dumps(apt))
        # All GETs use only the ephemeral Actions job token via gh; no credential argument/log.
        metadata={}
        for key,path in [('run',f'actions/runs/{RUN}/attempts/1'),('jobs',f'actions/runs/{RUN}/attempts/1/jobs'),('artifact',f'actions/artifacts/{ARTIFACT}')]:
            raw=command('api-'+key,['gh','api','repos/OpenAEC-Foundation/open-office-studio/'+path],limit=prep,capture=True);metadata[key]=json.loads(raw)
        archive=command('artifact-zip',['gh','api',f'repos/OpenAEC-Foundation/open-office-studio/actions/artifacts/{ARTIFACT}/zip'],limit=prep,capture=True);zip_path=work/'original-proof.zip';zip_path.write_bytes(archive);(out/'artifact-zip.log').unlink()
        expected=json.loads((HERE/'input-members.json').read_bytes());qualified,parts=qualify(zip_path,metadata,expected);(out/'input-qualification.json').write_text(json.dumps(qualified,indent=2)+'\n');assert qualified['reusableForBoundedNativeContinuation'];assert qualified['package']['frontend']==json.loads((HERE/'producer-frontend.json').read_bytes());del archive
        package=work/'research.deb';package.write_bytes(parts['research.deb']);assert sha(package.read_bytes())==DEB_SHA
        command('init',['git','init','--quiet',str(app)],limit=prep);command('remote',['git','remote','add','origin','https://github.com/OpenAEC-Foundation/open-office-studio.git'],app,limit=prep);command('source',['git','fetch','--no-tags','--depth=1','origin',S],app,limit=prep);command('checkout',['git','checkout','--detach',S],app,limit=prep)
        assert subprocess.check_output(['git','rev-parse','HEAD^{tree}'],cwd=app,text=True).strip()==TREE
        tc=json.loads((root/'qa/issue403-execution/typecheck.json').read_bytes());assert tc['source']==S and tc['tree']==TREE
        for path,digest in tc['sourceFiles'].items():assert sha((app/path).read_bytes())==digest,path
        assert sha((app/'pnpm-lock.yaml').read_bytes())==tc['lockSha256'] and sha((app/'package.json').read_bytes())==tc['packageSha256']
        config=json.loads((app/'src-tauri/tauri.conf.json').read_bytes());assert config['identifier']=='org.openaec.office-studio.qa403'
        assert not pathlib.Path('/usr/bin/open-office-studio').exists() and not pathlib.Path('/usr/bin/open-office-studio').is_symlink()
        check=subprocess.run(['dpkg-query','-W',PACKAGE],capture_output=True);assert check.returncode!=0,'Pre-existing private package'
        python=sorted(pathlib.Path('/opt/hostedtoolcache/Python').glob('3.12.*/x64/bin/python'),key=lambda p:tuple(map(int,p.parents[2].name.split('.'))))[-1];env['PATH']=str(python.parent)+os.pathsep+env['PATH'];state['python']={'path':str(python),'sha256':sha(python.read_bytes())};save()
        assert command('python-version',[str(python),'--version'],limit=prep,capture=True).decode().startswith('Python 3.12.')
        if apt is None:
            keyring=pathlib.Path('/usr/share/keyrings/ubuntu-archive-keyring.gpg');assert keyring.is_file() and not keyring.is_symlink() and keyring.stat().st_uid==0 and not stat.S_IMODE(keyring.stat().st_mode)&0o022
            keyring_status=command('archive-keyring-package',['dpkg-query','-W','-f','${Package} ${db:Status-Status} ${Version}\n','ubuntu-keyring'],limit=prep,capture=True);assert keyring_status.decode().startswith('ubuntu-keyring installed ')
            assert command('archive-keyring-verification',['dpkg','--verify','ubuntu-keyring'],limit=prep,capture=True)==b''
            apt=create_scope(work,r['nonce'],keyring.read_bytes());state['aptBinding']=apt;state['archiveKeyringSource']={'path':str(keyring),'sha256':sha(keyring.read_bytes()),'packageStatus':keyring_status.decode()};save();retain_static(apt,out/'owned-apt');binding=work/'apt-binding.json';binding.write_text(json.dumps(apt))
        def bound_apt(tool,args):
            if use_pinned:
                state.setdefault('privateKeyringAPTChecks',[]).append(check_private(apt));save()
            return apt_argv(apt,tool,args)
        dumped=command('owned-apt-effective-config',bound_apt('apt-config',['dump']),limit=prep,capture=True);verify_dump(apt,dumped)
        command('apt-update',bound_apt('apt-get',['update']),rootcmd=True,limit=prep);verify_scope(apt)
        list_argv=['python3',str(HERE/'apt_scope.py'),'--scope',str(binding)];updated_lists=command('owned-lists-after-update',list_argv,rootcmd=True,limit=prep,capture=True);assert any(name.endswith('_InRelease') for name in json.loads(updated_lists))
        dependencies=json.loads((HERE/'dependencies.json').read_bytes());policy=command('official-apt-candidates',bound_apt('apt-cache',['policy',*dependencies['install']]),limit=prep,capture=True).decode();official_candidates(policy,dependencies['install'])
        assert command('owned-lists-after-policy',list_argv,rootcmd=True,limit=prep,capture=True)==updated_lists
        command('declared-and-baseline-dependencies',bound_apt('apt-get',['install','-y','--no-install-recommends',*dependencies['install']]),rootcmd=True,limit=prep);verify_scope(apt)
        assert command('owned-lists-after-install',list_argv,rootcmd=True,limit=prep,capture=True)==updated_lists
        statuses=command('installed-dependency-status',['dpkg-query','-W','-f','${Package} ${db:Status-Status} ${Version}\n',*dependencies['install']],limit=prep,capture=True).decode().splitlines();assert len(statuses)==len(dependencies['install']) and all(line.split()[1]=='installed' for line in statuses)
        command('pillow',[str(python),'-m','pip','install','Pillow==12.0.0'],limit=prep);driver_install=command('tauri-driver-tool',['cargo','install','tauri-driver','--version','2.1.0','--locked','--root',str(work/'driver')],limit=prep,capture=True);env['PATH']=str(work/'driver/bin')+os.pathsep+env['PATH'];driver_list=command('driver-package-list',['cargo','install','--list','--root',str(work/'driver')],limit=prep,capture=True);state['driverQualification']=verify_driver(driver_install,driver_list,work/'driver',env['PATH']);save()
        assert not pathlib.Path('/usr/bin/open-office-studio').exists() and not pathlib.Path('/usr/bin/open-office-studio').is_symlink()
        state['package']={'name':PACKAGE,'sha256':DEB_SHA,'ELFSha256':ELF_SHA,'source':r['research']};save();command('install-exact-existing-deb',['dpkg','--install',str(package)],rootcmd=True,limit=prep);installed=pathlib.Path('/usr/bin/open-office-studio');assert sha(installed.read_bytes())==ELF_SHA
        installed_status=command('installed-package-status',['dpkg-query','-W','-f','${Package} ${Version} ${Architecture} ${db:Status-Status}\n',PACKAGE],limit=prep,capture=True).decode();assert installed_status==PACKAGE+' 2026.49.7 amd64 installed\n'
        assert command('installed-payload-audit',['dpkg','--verify',PACKAGE],limit=prep,capture=True)==b''
        for path,entry in qualified['DEB']['payload'].items():
            actual=pathlib.Path('/'+path);assert actual.is_file() and not actual.is_symlink() and sha(actual.read_bytes())==entry['sha256'] and stat.S_IMODE(actual.stat().st_mode)==entry['mode'],path
        assert now()<prep;native_end=min(c['work'],now()+15*60000)
        command('native',['dbus-run-session','--','xvfb-run','-a','-s','-screen 0 1280x900x24',str(python),str(HERE/'native.py'),'--app-root',str(app),'--app',str(installed),'--elf-sha',ELF_SHA,'--entry','/assets/index-CYeeBMap.js','--output',str(out/'native'),'--work-deadline-ms',str(native_end)],limit=native_end)
        result=json.loads((out/'native/native-report.json').read_bytes());assert result['passed'] and result['ownProcessesClosed'] and result['sourceUnchanged']
        command('source-unchanged-after-native',['git','diff','--exit-code','HEAD','--','src','scripts','src-tauri/tauri.conf.json','package.json','pnpm-lock.yaml','vite.config.ts','tests/fixtures/presentatie-403.pptx'],app)
        state['workPassed']=True;state['verdict']='NOT_REPRODUCED';save();return 0
    except BaseException as e:
        state['error']=str(e);native=out/'native/native-report.json'
        if native.exists():state['nativeVerdict']=json.loads(native.read_bytes()).get('verdict','INCONCLUSIVE');state['nativeReportSha256']=sha(native.read_bytes())
        save();return 1

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--request',type=pathlib.Path,required=True);p.add_argument('--clock',type=pathlib.Path,required=True);p.add_argument('--output',type=pathlib.Path,required=True);p.add_argument('--cleanup',action='store_true');sys.exit(main(p.parse_args()))
