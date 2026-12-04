"""One explicitly allocated C2 Suite baseline host. No app build or dispatch."""
from pathlib import Path
import argparse,json,os,platform,shutil,signal,sys,time,runpy,zipfile,xml.etree.ElementTree as ET
from contract import *
from commands import Commands
from package import obtain,qualify,same_identity
from oracles import exact,read,writer_endpoint
from darwin_xattr import DarwinXattrReader
from planner_role import bind_role,role_env
from acquisition import acquire
from max_readiness import maximize_once


class Session:
    def __init__(self,a,own,proof,app,exe,identity,commands,helper,ocr,planner=None):
        self.a=a;self.own=own;self.proof=proof;self.app=app;self.exe=exe;self.identity=identity
        self.commands=commands;self.helper=helper;self.ocr=ocr;self.pid=0;self.birth=0.;self.kind='writer';self.document=None;self.number=0;self.quit_attempted=set()
        self.target=runpy.run_path(str(HERE/'vendor/body-target.py'))['visible_body_target']
        self.env=safe_env(a['nonce']);self.policy=HERE/'input/policy.py'
        self.planner=planner;self.acquisition_number=0
        if planner:self.env=role_env(self.env,planner)
        require(digest(HERE/'files.json')==a['filesManifestSha256'],'Authenticated consumer manifest changed')
        self.policy_sha=json.loads((HERE/'files.json').read_bytes())['qa/mac-release496-native/input/policy.py']
        self.helper_sha=digest(helper)
    def request(self,action=None,proof=None,feedback=False):
        require(self.planner is not None,'Bound setup-python planner role required')
        return {'approved':True,'allowInput':True,'source':APP,'tree':TREE,'nonce':self.a['nonce'],
            'plannerExecutable':self.planner['path'],'plannerExecutableSha256':self.planner['sha256'],'plannerVersion':self.planner['version'],
            'issued':utc(self.a['issuedUTC']),'expires':min(utc(self.a['expiresUTC']),float(os.environ['OOS_WORK_UNTIL'])),'pid':self.pid,'birth':self.birth,
            'root':str(self.own),'document':str(self.document or self.own/'documents/Mac496 Writer.docx'),
            'executable':str(self.exe),'executableSha256':self.identity['executableSha256'],
            'windowTitle':getattr(self,'window_title',''),'packageSha256':pins()['package']['sha256'],
            'packageGatesVerified':True,'signatureQualificationMode':self.a['signatureQualificationMode'],
            'signatureVerificationPassed':self.identity['signatureVerificationPassed'],'notarized':self.identity['notarized'],'teamIdentifier':self.identity['teamIdentifier'],'signedReleaseAcceptance':False,
            'context':'feedback' if feedback else self.kind,'action':action,'proof':proof}
    def invoke(self,op,request=None,check=True,timeout=30,with_command=False):
        self.number+=1;n=self.number;request=self.request() if request is None else request
        path=self.proof/'requests'/f'{n:03d}.json';write_json(path,request)
        args=[self.helper,op,path]
        require(digest(self.helper)==self.helper_sha,'Compiled helper bytes changed')
        if op=='perform':
            require(digest(self.policy)==self.policy_sha,'Planner differs from approved immutable manifest')
            args += [self.policy,self.policy_sha]
        record,out,err=self.commands.run(args,env=self.env,timeout=timeout,check=False)
        try:value=json.loads(out)
        except (ValueError,UnicodeDecodeError):value={'status':'invalid-helper-output'}
        write_json(self.proof/'responses'/f'{n:03d}.json',value)
        if check:require(record['exitCode']==0,'Native helper blocked; see response '+str(n))
        return (record['exitCode'],value) if with_command else value
    def inspect(self,timeout=30,passive_contract=None):
        if passive_contract is None:o=self.invoke('inspect',timeout=timeout)
        else:
            require(passive_contract==V2,'Only explicit V2 passive inspect extension')
            request=self.request();request['passiveFocusContract']=V2
            o=self.invoke('inspect',request,timeout=timeout)
        require(o.get('treeComplete') is True and o.get('active') is True and o.get('frontmostPid')==self.pid,'Actual native tree/focus not ready')
        name=self.document.name
        require(o.get('windowTitle','').startswith(name+' ') and 'Open Office Studio' in o['windowTitle'],'Actual native window is not own opened file')
        self.window_title=o['windowTitle'];return o
    def body(self,expected,input_focus=False):
        self.acquisition_number+=1
        selected=getattr(self,'a',{}).get('passiveFocusContract',V1)
        require(selected in VERSIONS,'Unknown passive focus contract')
        selected=V2 if selected==V2 and input_focus else V1
        def capture(budget,row):
            self.number+=1;stem=self.proof/'images'/f'{self.number:03d}'
            stem.parent.mkdir(parents=True,exist_ok=True);png=stem.with_suffix('.png');ocr=stem.with_suffix('.ocr.json')
            # Timestamp precedes the actual screenshot command, never OCR end.
            # Each original frame and rejection survives the separate cleanup.
            row.update(imagePath=str(png),ocrPath=str(ocr),capturedUTCSeconds=time.time())
            self.commands.run(['/usr/sbin/screencapture','-x','-o','-l',str(self.window_id),png],env=self.env,timeout=budget.remaining())
            row['captureCompletedUTCSeconds']=time.time();image_sha=digest(png);row['imageSha256']=image_sha
            budget.remaining();row['ocrStartedUTCSeconds']=time.time()
            self.commands.run([self.ocr,png,ocr],env=self.env,timeout=budget.remaining())
            row['ocrCompletedUTCSeconds']=time.time();row['ocrElapsedSeconds']=row['ocrCompletedUTCSeconds']-row['ocrStartedUTCSeconds']
            raw=ocr.read_bytes();row['ocrSha256']=sha(raw)
            return {'ocr':json.loads(raw),'ocrSha256':row['ocrSha256'],'imageSha256':image_sha,'imagePath':str(png),
                    'ocrPath':str(ocr),'stem':str(stem),'capturedUTCSeconds':row['capturedUTCSeconds']}
        def inspect(timeout):
            o=self.inspect(timeout=timeout,passive_contract=V2) if selected==V2 else self.inspect(timeout=timeout)
            self.window_id=o['windowId'];return o
        identity={'pid':self.pid,'birth':self.birth,'executable':str(self.exe),'executableSha256':self.identity['executableSha256'],
                  'bundleIdentifier':'org.openaec.office-studio','version':VERSION,'documentName':self.document.name}
        target,frame,o=acquire(inspect=inspect,capture=capture,identity=identity,context=self.kind,input_focus=input_focus,
            text=expected.strip(),target=self.target,save=lambda row:write_json(self.proof/'acquisitions'/f'{self.acquisition_number:03d}.json',row),
            work_until=float(os.environ['OOS_WORK_UNTIL']),contract_version=selected)
        w=o['window'];image_sha=frame['imageSha256'];stem=Path(frame['stem'])
        proof={'pid':self.pid,'windowId':o['windowId'],'kind':'writer-body' if self.kind=='writer' else 'slide-body',
            'source':target['source'],'confidence':target['confidence'],'text':expected.strip(),'at':frame['capturedUTCSeconds'],
            'imagePath':frame['imagePath'],'imageSha256':image_sha,'window':w,'x':target['point']['x'],'y':target['point']['y'],
            'body':{'x':w['x'],'y':w['y']+235,'width':w['width'],'height':w['height']-270}}
        write_json(stem.with_suffix('.target.json'),{'originalOCR':frame['ocrPath'],'target':target,'proof':proof,'imageModified':False})
        return proof
    def act(self,action,expected=None,feedback=False):
        endpoint=None
        if action=='document-end':
            require(self.kind=='writer' and expected=='Een mooi woord','Document-end only for the fixed Writer baseline')
            endpoint=writer_endpoint(self.document.read_bytes())
        visual=None if feedback else self.body(expected,input_focus=action!='focus-body')
        request=self.request(action,visual,feedback)
        if endpoint:
            require(digest(self.document)==endpoint['fileSha256'],'Document-end file changed during visual acquisition')
            request['writerEndpoint']=endpoint
        value=self.invoke('perform',request,timeout=90)
        require(value.get('status')=='input-sent-not-functional-proof','Native action aborted; never a functional pass')
        if action in ('focus-body','focus-feedback'):require(value.get('focusMatchedAfterClick') is True,'Real focus did not match after native click')
        return value
    def launch(self,document,kind):
        self.document=document;self.kind=kind;self.pid=0;self.birth=0.;self.window_title=''
        before=self.invoke('list');require(before.get('apps')==[],'An existing Suite process would overlap this own case')
        started=time.time();work_until=float(os.environ['OOS_WORK_UNTIL']);deadline=min(started+45,work_until)
        end=time.monotonic()+max(0,deadline-started)
        require(deadline>started,'No original launch budget remains')
        def remaining():
            value=min(deadline-time.time(),end-time.monotonic(),work_until-time.time())
            require(value>0,'Original45s launch/work budget exhausted');return value
        original=digest(document);self.commands.run(['/usr/bin/open','-n','-a',self.app,document],env=self.env,timeout=min(20,remaining()))
        ready=None
        while time.monotonic()<end:
            apps=self.invoke('list',timeout=remaining()).get('apps',[])
            owned=[app for app in apps if app['executable']==str(self.exe)]
            if len(owned)==1:
                self.pid=owned[0]['pid'];self.birth=owned[0]['birth']
                record=self.own/'processes'/(str(self.pid)+'.json')
                if not record.exists():write_json(record,self.request())
            require(len(apps)<=1 and len(owned)==len(apps),'Unexpected or foreign Suite process')
            if owned and owned[0]['active']:
                try:ready=self.inspect(timeout=remaining());break
                except (ValueError,OSError):pass
            time.sleep(min(.25,remaining()))
        require(ready is not None,'Normal LaunchServices/active own native window blocked; no direct executable fallback')
        recent=Path.home()/'Library/Application Support/org.openaec.office-studio/recent.json'
        rows=json.loads(recent.read_bytes())
        require(any(Path(row.get('pad','')).resolve()==document.resolve() for row in rows),'Native open did not record the actual own document path')
        require(digest(document)==original,'Ordinary native opening changed the source')
        write_json(self.proof/f'launch-{self.pid}.json',{'pid':self.pid,'birth':self.birth,'nativeRoute':'LaunchServices open -n -a app document (no direct binary/IPC stub)','actualRecentPath':str(document),'documentSha256':original,'windowTitle':ready['windowTitle'],'executableSha256':self.identity['executableSha256']})
        if not self.onscreen(ready):
            scope={'pid':self.pid,'birth':self.birth,'executable':str(self.exe),'executableSha256':self.identity['executableSha256'],
                   'document':str(document),'windowTitle':ready['windowTitle'],'windowId':ready['windowId'],'window':ready['window'],'screen':ready['screen']}
            def step(attempt,timeout):
                request=self.request();request['maxReadiness']={'attempt':attempt,'identity':scope,'launchStartedUTCSeconds':started,'launchDeadlineUTCSeconds':deadline}
                return self.invoke('maximize-prepared-step',request,check=False,timeout=timeout,with_command=True)
            maximize_once(step=step,save=lambda row:write_json(self.proof/f'max-readiness-{self.pid}.json',row),identity=scope,
                launch_started=started,launch_deadline=deadline,launch_monotonic_deadline=end,work_until=work_until)
        require(self.onscreen(self.inspect(timeout=remaining())),'One native Maximize did not produce a wholly onscreen window')
        remaining()
        return self.pid
    @staticmethod
    def onscreen(o):
        w=o['window'];s=o['screen']
        return s['x']<=w['x'] and s['y']<=w['y'] and w['x']+w['width']<=s['x']+s['width'] and w['y']+w['height']<=s['y']+s['height']
    def save(self,expected,stage):
        before=digest(self.document);value=self.act('save',expected)
        nodes=value.get('after',{}).get('nodes',[])
        require(not any(n.get('role') in ('AXDialog','AXSheet') or 'Dialog' in n.get('subrole','') or n.get('modal') for n in nodes),'SaveAs/modal on an existing file is a FAIL')
        end=time.monotonic()+20;record=None
        while time.monotonic()<end:
            try:
                raw=self.document.read_bytes();candidate=exact(raw,self.kind,expected)
                if candidate['fileSha256']!=before:record=candidate;break
            except (ValueError,OSError,zipfile.BadZipFile,ET.ParseError):pass
            time.sleep(.2)
        require(record is not None,'One native CmdS did not independently change own saved bytes to exact expected XML')
        target=self.proof/'saved'/(self.kind+'-'+stage+self.document.suffix);target.parent.mkdir(parents=True,exist_ok=True)
        with target.open('xb') as output:output.write(raw)
        require(digest(target)==record['fileSha256'],'Retained saved bytes differ from independent oracle snapshot')
        write_json(target.with_suffix('.oracle.json'),record);return record
    def quit(self,expected):
        pid=self.pid;require(pid not in self.quit_attempted,'No repeated CmdQ attempt')
        self.quit_attempted.add(pid);self.act('quit',expected)
        end=time.monotonic()+15
        while time.monotonic()<end:
            state=self.invoke('identity-cleanup')
            if state.get('status')=='not-running':
                write_json(self.proof/f'normal-quit-{pid}.json',{'pid':pid,'birth':self.birth,'normalCommandQPosted':True,'ownedPidTerminated':True,'forcedStop':False,'exitCodeObserved':False,'limit':'LaunchServices owns the child; no invented waitpid exit0 claim.'});self.pid=0;return
            time.sleep(.2)
        raise ValueError('Own PID did not terminate after one normal CmdQ')
    def document_case(self,document,kind):
        require(kind=='writer','This frozen case is Writer-only')
        source=digest(document);writer_endpoint(document.read_bytes())
        preflight_pid=self.launch(document,kind);self.act('focus-body','Een mooi woord');self.act('document-end','Een mooi woord')
        self.act('backspace','Een mooi woord');self.save('Een mooi woor','ordinary-delete')
        self.act('undo','Een mooi woor');self.save('Een mooi woord','preflight-undo')
        self.act('redo','Een mooi woord');self.save('Een mooi woor','preflight-redo')
        self.act('undo','Een mooi woor');self.save('Een mooi woord','preflight-final-undo')
        self.quit('Een mooi woord');first=self.launch(document,kind)
        require(first!=preflight_pid,'Ordinary-delete preflight cold reopen requires a new PID')
        self.body('Een mooi woord')
        self.act('focus-body','Een mooi woord');self.act('document-end','Een mooi woord')
        self.act('option-backspace','Een mooi woord');self.save('Een mooi ','word-delete')
        self.act('undo','Een mooi ');self.save('Een mooi woord','undo')
        self.act('redo','Een mooi woord');final=self.save('Een mooi ','redo')
        self.quit('Een mooi ');second=self.launch(document,kind)
        require(second!=first,'Cold reopen requires a new actual PID');self.body('Een mooi ')
        require(digest(document)==final['fileSha256'],'Cold reopen changed independently verified saved bytes')
        exact(document.read_bytes(),kind,'Een mooi ');self.quit('Een mooi ')
        write_json(self.proof/(kind+'-case.json'),{'status':'PASS','kind':kind,'sourceInputSha256':source,'final':final,'ordinaryPreflightPids':[preflight_pid,first],'pidsBeforeFinalColdReopen':[first,second],'normalLifecycle':True,'ordinaryDeletePreflight':True,'optionDeleteUndoRedo':True,'notSignedReleaseAcceptance':True})

def main():
    parser=argparse.ArgumentParser();parser.add_argument('approval');parser.add_argument('application');parser.add_argument('proof');args=parser.parse_args()
    a=json.loads(Path(args.approval).read_bytes());root=Path(os.environ['PRODUCER_ROOT']).resolve();p=validate_request(a,os.environ,root)
    require(sys.platform=='darwin' and platform.machine()=='arm64','Real own ARM64 Mac only')
    application=Path(args.application).resolve();validate_app(application)
    proof=Path(args.proof).resolve();proof.mkdir(exist_ok=False)
    own=under(Path(os.environ['RUNNER_TEMP'])/('mac496-'+a['nonce']),os.environ['RUNNER_TEMP']);own.mkdir(mode=0o700,exist_ok=False)
    owner={'nonce':a['nonce'],'source':APP,'consumerCommit':a['producerCommit'],'approvalSha256':sha(Path(args.approval).read_bytes())}
    write_json(own/'owner.json',owner)
    for n in ['proof','installed','documents']:(own/n).mkdir()
    # Originals used by the input helper must stay within its nonce-root proof directory.
    activeproof=own/'proof';commands=Commands(activeproof/'commands');session=None;mount=None
    def interrupted(number,frame):raise KeyboardInterrupt('Own native consumer interrupted; always-cleanup remains required')
    signal.signal(signal.SIGTERM,interrupted);signal.signal(signal.SIGINT,interrupted)
    report={'status':'RUNNING','appCommit':APP,'appTree':TREE,'requestSha256':sha(Path(args.approval).read_bytes()),'signatureQualificationMode':a['signatureQualificationMode'],'signatureVerificationPassed':None,'signedReleaseAcceptance':False,'fullProductAcceptance':False,'openCoverage':p['openCoverage'],'requestedCases':CASES,'cases':[],'cleanup':None}
    try:
        report['phase']='READ_ONLY_DARWIN_METADATA_PREFLIGHT'
        probe=DarwinXattrReader().preflight(own/'owner.json')
        write_json(activeproof/'darwin-xattr-preflight.json',probe)
        report['phase']='PINNED_SYNTHETIC_PLANNER_TRANSPORT_PREFLIGHT'
        planner=bind_role();write_json(activeproof/'planner-role.json',planner)
        helper=own/'mac496-helper';ocr=own/'mac496-ocr'
        commands.run(['/usr/bin/xcrun','swiftc',HERE/'input/NativeInput.swift',HERE/'input/PlannerTransport.swift',HERE/'main.swift','-o',helper],timeout=120)
        commands.run(['/usr/bin/xcrun','swiftc',HERE/'vendor/body-ocr.swift','-o',ocr],timeout=120)
        transport_request={'approved':True,'allowInput':True,'source':APP,'nonce':a['nonce'],'root':str(own),
            'issued':utc(a['issuedUTC']),'expires':min(utc(a['expiresUTC']),float(os.environ['OOS_WORK_UNTIL'])),
            'plannerExecutable':planner['path'],'plannerExecutableSha256':planner['sha256'],'plannerVersion':planner['version'],'syntheticTransportOnly':True}
        path=activeproof/'synthetic-transport-request.json';write_json(path,transport_request)
        policy_sha=json.loads((HERE/'files.json').read_bytes())['qa/mac-release496-native/input/policy.py']
        require(digest(HERE/'input/policy.py')==policy_sha,'Synthetic planner differs from approved immutable manifest')
        _,raw,_=commands.run([helper,'planner-transport-preflight',path,HERE/'input/policy.py',policy_sha],env=role_env(safe_env(a['nonce']),planner),timeout=15)
        transport=json.loads(raw);write_json(activeproof/'synthetic-transport-preflight.json',transport)
        require(transport.get('status')=='synthetic-transport-denial-only' and transport.get('noNativeInput') is True,'Synthetic pure channel failed; no app input')
        report['phase']='AUTHENTICATED_PACKAGE_AND_NATIVE_GATES'
        dmg=obtain(own,activeproof,commands,float(os.environ['OOS_WORK_UNTIL']))
        mount=own/'mount';mount.mkdir();commands.run(['hdiutil','attach','-readonly','-nobrowse','-mountpoint',mount,dmg],timeout=90)
        apps=list(mount.glob('*.app'));require(len(apps)==1,'Exactly one Suite app in own C2 DMG')
        mounted,_=qualify(apps[0],commands,phase='mounted-before');installed=own/'installed'/apps[0].name
        commands.run(['/bin/cp','-R',apps[0],installed],timeout=90)
        identity,exe=qualify(installed,commands,phase='installed-before')
        same_identity(mounted,identity)
        require(identity['signatureType']==SIGNATURE_MODE and identity['signatureVerificationPassed'] is True and identity['notarized'] is True,'Actual valid current signed/notarized lane required')
        write_json(activeproof/'identity-anchor.json',identity)
        report['signatureVerificationPassed']=True
        write_json(activeproof/'actual-package.json',{'dmgSha256':p['package']['sha256'],'mounted':mounted,'installed':identity,'normalLaunchRequired':True})
        session=Session(a,own,activeproof,installed,exe,identity,commands,helper,ocr,planner)
        write_json(own/'guard/base-request.json',session.request())
        require(session.invoke('list').get('apps')==[],'Preexisting Suite process: profiles/app remain untouched')
        caps=session.invoke('capabilities');require(all(caps.get(k) is True for k in ['accessibility','eventPosting','screenCapture']),'Current native capabilities unavailable; no grant requested')
        write_json(activeproof/'compile-capabilities.json',{'actualSwiftCompile':True,'helperSha256':digest(helper),'ocrSha256':digest(ocr),'capabilities':caps,'appNotStartedYet':True})
        profiles=[Path.home()/'Library'/directory/'org.openaec.office-studio' for directory in ['Application Support','Caches','WebKit']]
        for path in profiles:
            require(not path.exists() and not path.is_symlink() and path.parent.resolve()==path.parent,'Fresh canonical Suite profile required; preexisting path untouched')
        profile_record={'allAbsentBefore':True,'paths':[str(x) for x in profiles]}
        write_json(own/'profiles.json',profile_record);write_json(activeproof/'own-profiles.json',profile_record)
        prefs=profiles[0];prefs.mkdir();write_json(prefs/'.mac496-owner.json',owner)
        write_json(prefs/'voorkeuren.json',{'taal':'en','updates':{'automatisch':False}})
        for kind in ['writer']:
            filename=p['caseBasenames'][kind]
            row=next(r for r in p['fixtures'] if r['role']==kind);source=application/row['path'];document=own/'documents'/filename;shutil.copyfile(source,document)
            require(digest(document)==row['sha256'],'Own source copy differs');session.document_case(document,kind)
            require(digest(source)==row['sha256'],'Immutable C2 source fixture changed');report['cases'].append(kind)
        mounted_after,_=qualify(apps[0],commands,phase='mounted-after')
        installed_after,_=qualify(installed,commands,phase='installed-after')
        same_identity(mounted,mounted_after);same_identity(identity,installed_after);same_identity(mounted_after,installed_after)
        write_json(activeproof/'post-test-identity.json',{'mounted':mounted_after,'installed':installed_after,'allPrePostIdentityFieldsEqual':True,'signatureVerificationPassed':True,'sameCurrentSignerAndPayload':True})
        require(digest(dmg)==p['package']['sha256'],'Immutable released DMG changed')
        report.update(status='BOUNDED_SIGNED_RELEASE_NATIVE_WRITER_PASS',baselineFunctionalPass=True,packageIdentityUnchangedAfterTrial=True)
    except (Exception,KeyboardInterrupt) as error:
        report.update(status='FAIL_OR_DRIVER_BLOCKED',errorType=type(error).__name__,error=str(error)[:600])
    finally:
        report['cleanup']={'status':'PENDING_SEPARATE_ALWAYS_STEP','localComputerUseSession':False}
        write_json(activeproof/'report.json',report)
        # Cleanup owns the final evidence copy/index, even if this process is interrupted.
    return 0 if report.get('baselineFunctionalPass') else 1

if __name__=='__main__':raise SystemExit(main())
