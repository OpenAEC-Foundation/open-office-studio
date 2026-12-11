"""Pure authority, source, output and ownership controls. No Linux process, signal, SDK or host execution."""
import copy,datetime,hashlib,json,pathlib,tempfile,unittest,time,signal,sys,runpy
from unittest.mock import patch
import authority,controller,processes
HERE=pathlib.Path(__file__).resolve().parent
def now():return authority.utc('2026-12-11T09:30:00Z')
def request():
    r=json.loads((HERE/'request.disabled.json').read_bytes())
    r.update(executionApproved=True,reviewApproved=True,allocationApproved=True,allowBuild=True,allowNative=True,allowFingerprint=True,sourceCommit='a'*40,sourceTree='b'*40,nonce='c'*32,manifestSha256='d'*64,issuedAtUTC='2026-12-11T09:29:30Z',latestStartUTC='2026-12-11T09:34:30Z',stopAtUTC='2026-12-11T11:00:00Z',inputStopAtUTC='2026-12-11T10:45:00Z');return r
def env():
    return dict(CI='true',GITHUB_ACTIONS='true',RUNNER_ENVIRONMENT='github-hosted',RUNNER_OS='Linux',GITHUB_EVENT_NAME='workflow_dispatch',GITHUB_JOB='private403',GITHUB_RUN_ATTEMPT='1',GITHUB_ACTOR='jungle-diff',GITHUB_TRIGGERING_ACTOR='jungle-diff',GITHUB_REPOSITORY='OpenAEC-Foundation/open-office-studio',GITHUB_REF=authority.REF,GITHUB_SHA='a'*40,GITHUB_WORKFLOW_SHA='a'*40,GITHUB_WORKFLOW_REF='OpenAEC-Foundation/open-office-studio/.github/workflows/desktop.yml@'+authority.REF,GITHUB_RUN_ID='123')
def call(r=None,e=None,at=None):
    raw=json.dumps(request() if r is None else r).encode();return authority.authorize(raw,authority.sha(raw),env() if e is None else e,now() if at is None else at)
class Controls(unittest.TestCase):
    def test_actual_authority_first_clock_has_full_separate_phases(self):
        p=call();self.assertEqual([p[k]-now() for k in ['setupEndMs','buildEndMs','qualifyEndMs','nativeEndMs','cleanupEndMs','uploadEndMs']],[x*60000 for x in [15,40,45,60,61,65]])
    def test_disabled_request_stops(self):
        with self.assertRaises((AssertionError,TypeError)):call(json.loads((HERE/'request.disabled.json').read_bytes()))
    def test_all_authority_and_scope_bits_are_real_guards(self):
        for key in ['executionApproved','reviewApproved','allocationApproved','allowBuild','allowNative','allowFingerprint','allowRetry','allowMain','allowPublish']:
            with self.subTest(key=key),self.assertRaises(AssertionError):r=request();r[key]=not r[key];call(r)
    def test_actual_platform_source_actor_attempt_fields_refuse_mutants(self):
        for key in env():
            with self.subTest(key=key),self.assertRaises(AssertionError):e=env();e[key]='foreign';call(e=e)
    def test_request_pins_nonce_day_latest_start_and_clock_mutants(self):
        values={'sourceCommit':'main','sourceTree':None,'observerBase':'e'*40,'nonce':'abc','manifestSha256':'abc','issuedAtUTC':'2026-12-10T09:29:30Z','latestStartUTC':'2026-12-11T09:29:59Z','stopAtUTC':'2026-12-11T14:10:01Z','inputStopAtUTC':'2026-12-11T14:00:01Z'}
        for k,v in values.items():
            with self.subTest(key=k),self.assertRaises((AssertionError,TypeError,ValueError)):r=request();r[k]=v;call(r)
    def test_not_enough_full_reserve_does_not_shrink_budgets(self):
        r=request();r['stopAtUTC']='2026-12-11T10:34:59Z'
        with self.assertRaises(AssertionError):call(r)
        r=request();r['inputStopAtUTC']='2026-12-11T10:29:59Z'
        with self.assertRaises(AssertionError):call(r)
    def test_duplicate_keys_unknown_fields_and_raw_hash_do_not_authorize(self):
        raw=json.dumps(request()).encode()
        with self.assertRaises(AssertionError):authority.authorize(raw,'f'*64,env(),now())
        with self.assertRaises(AssertionError):authority.decode(b'{"a":1,"a":2}')
        r=request();r['allowOtherApps']=True
        with self.assertRaises(AssertionError):call(r)
    def test_original_plan_reverification_refuses_reset_and_expiry(self):
        p=call();raw=json.dumps(request()).encode();h=authority.sha(raw)
        authority.verify(p,raw,h,env(),now(),'setup',300000)
        changed=copy.deepcopy(p);changed['buildEndMs']+=1
        with self.assertRaises(AssertionError):authority.verify(changed,raw,h,env(),now(),'build')
        with self.assertRaises(AssertionError):authority.verify(p,raw,h,env(),p['nativeEndMs'],'native')
        authority.verify(p,raw,h,env(),p['nativeEndMs']+1,'cleanup')
        with self.assertRaises(AssertionError):authority.verify(p,raw,h,env(),p['uploadEndMs']-239999,'upload',240000)
    def test_actual_ownership_and_birth_filters_do_not_use_names_or_mutable_state(self):
        leader=dict(pid=10,start=100,uid=1001);i=dict(pid=11,sid=10,pgid=10,start=101,uid=1001,state='S',ppid=10)
        self.assertTrue(processes.owned(i,leader));self.assertTrue(processes.same(i,{**i,'state':'R','ppid':1}))
        for k,v in [('sid',12),('start',99),('uid',2000)]:self.assertFalse(processes.owned({**i,k:v},leader))
        self.assertFalse(processes.same(i,{**i,'start':102}));self.assertFalse(processes.same(i,{**i,'uid':0}));self.assertFalse(processes.same(None,i))
    def test_real_bounded_regular_file_hash_and_inventory(self):
        with tempfile.TemporaryDirectory(prefix='issue403-pure-') as name:
            p=pathlib.Path(name)/'one';p.write_bytes(b'abc');self.assertEqual(controller.file_hash(p,3)['sha256'],hashlib.sha256(b'abc').hexdigest())
            with self.assertRaises(AssertionError):controller.file_hash(p,2)
            self.assertEqual(controller.inventory(pathlib.Path(name))[0]['path'],'one')
    def test_actual_payload_header_rejects_class_endianness_and_wrong_machine(self):
        b=bytearray(64);b[:6]=b'\x7fELF\x02\x01';b[18:20]=(62).to_bytes(2,'little');self.assertEqual(controller.elf_header(b)['machine'],62)
        for at,value in [(0,0),(4,1),(5,2),(18,183)]:
            bad=bytearray(b);bad[at]=value
            with self.assertRaises(AssertionError):controller.elf_header(bad)
    def test_actual_package_metadata_gate_rejects_wrong_private_name_version_arch(self):
        self.assertEqual(controller.package_control('open-office-studio-qa403-shared-context','2026.50.1','amd64')['Version'],'2026.50.1')
        for args in [('open-office-studio','2026.50.1','amd64'),('open-office-studio-qa403-shared-context','2026.50.101','amd64'),('open-office-studio-qa403-shared-context','2026.50.1','arm64')]:
            with self.assertRaises(AssertionError):controller.package_control(*args)
    def test_actual_image_and_tool_hash_gate_with_no_tool_execution(self):
        self.assertEqual(controller.qualify_image('ID=ubuntu\nVERSION_ID="22.04"\n')['ID'],'ubuntu')
        for text in ['ID=ubuntu\nVERSION_ID="24.04"','ID=debian\nVERSION_ID=22.04','ID=ubuntu']:
            with self.assertRaises(AssertionError):controller.qualify_image(text)
        with tempfile.TemporaryDirectory(prefix='issue403-tool-model-') as name:
            p=pathlib.Path(name)/'tool';p.write_bytes(b'not executed');tools={'model':{'path':str(p.resolve()),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}}
            with patch.object(controller.shutil,'which',return_value=str(p)):
                controller.qualify_tools(tools,'unused-model-path');p.write_bytes(b'changed')
                with self.assertRaises(AssertionError):controller.qualify_tools(tools,'unused-model-path')
    def test_actual_readonly_app_metadata_gate_requires_private_identifier_and_both_versions(self):
        value=dict(identifier='org.openaec.office-studio.qa403',version='2026.50.1',tauriVersion='2.12.0')
        self.assertIs(controller.app_metadata(value,'2.12.0'),value)
        for key,bad in [('identifier','org.openaec.office-studio'),('version','2026.50.101'),('tauriVersion','2.1.0')]:
            with self.assertRaises(AssertionError):controller.app_metadata({**value,key:bad},'2.12.0')
    def test_actual_scope_scan_uses_only_fake_proc_files_and_never_retains_unrelated_environment(self):
        with tempfile.TemporaryDirectory(prefix='issue403-proc-model-') as name:
            root=pathlib.Path(name);nonce='c'*32
            for pid,tag in [(123,nonce),(124,'d'*32)]:
                p=root/str(pid);p.mkdir();fields=['S','1',str(pid),str(pid)]+['0']*16;fields[19]='100'
                (p/'stat').write_text(str(pid)+' (model) '+' '.join(fields));(p/'exe').write_text('never executed');(p/'environ').write_bytes(b'SYNTHETIC_TOKEN=do-not-retain\0OOS_SCOPE='+tag.encode()+b'\0')
            rows=controller.scoped_survivors(nonce,root,deadline=time.time()+1)
            self.assertEqual(len(rows),1);self.assertEqual(rows[0]['identity']['pid'],123);self.assertNotIn('do-not-retain',json.dumps(rows))
            with self.assertRaises(AssertionError):controller.scoped_survivors(nonce,root,deadline=time.time()-1)
    def test_actual_frontend_contract_requires_exact_unique_native_entry(self):
        with tempfile.TemporaryDirectory(prefix='issue403-frontend-') as name:
            root=pathlib.Path(name);(root/'dist/assets').mkdir(parents=True);(root/'dist/assets/index-a.js').write_bytes(b'export {};')
            (root/'dist/index.html').write_text('<script type="module" src="/assets/index-a.js"></script>')
            with patch.object(controller,'ROOT',root):
                c=controller.frontend_contract();self.assertEqual(c['moduleLiteral'],'/assets/index-a.js');self.assertEqual(c['moduleSha256'],hashlib.sha256(b'export {};').hexdigest())
                for content in ['<html></html>','<script type="module" src="https://evil/a.js"></script>','<script type="module" src="/assets/a.js"></script><script type="module" src="/assets/b.js"></script>']:
                    (root/'dist/index.html').write_text(content)
                    with self.assertRaises(AssertionError):controller.frontend_contract()
    def test_real_overlay_keeps_main_version_and_only_drops_proposed_override(self):
        overlay=json.loads((controller.RESEARCH/'overlay.proposed.json').read_bytes());self.assertNotIn('version',overlay)
        self.assertEqual(json.loads((controller.ROOT/'package.json').read_bytes())['version'],'2026.50.1')
        self.assertEqual(json.loads((controller.ROOT/'src-tauri/tauri.conf.json').read_bytes())['version'],'2026.50.1')

class LeaseControls(unittest.TestCase):
    def setUp(self):
        # Windows local source review: the Linux signal number is modeled, never delivered.
        self.kill_number=patch.object(processes.signal,'SIGKILL',9,create=True);self.kill_number.start();self.addCleanup(self.kill_number.stop)
    def fake_process(self,root,pid,start,sid=123,pgid=123):
        p=root/str(pid);p.mkdir(exist_ok=True);fields=['S','1',str(pgid),str(sid)]+['0']*16;fields[19]=str(start)
        (p/'stat').write_text(str(pid)+' (lease-model) '+' '.join(fields))
        return processes.identity(pid,root)
    def test_actual_owned_refuses_same_numeric_leader_from_later_birth(self):
        old=dict(pid=123,sid=123,pgid=123,start=10,uid=1001,state='S',ppid=1)
        self.assertTrue(processes.owned(old,old));self.assertFalse(processes.owned({**old,'start':900},old))
    def test_actual_members_and_close_refuse_reused_sid_and_foreign_descendant_without_signals(self):
        with tempfile.TemporaryDirectory(prefix='issue403-lease-reuse-') as name:
            proc=pathlib.Path(name);old=self.fake_process(proc,123,10);new=self.fake_process(proc,123,900);self.fake_process(proc,124,901)
            with patch.object(processes.os,'kill',create=True) as kill,patch.object(processes.subprocess,'run') as sudo:
                with self.assertRaises(processes.OwnershipLeaseError) as error:processes.members(old,proc)
                self.assertEqual(error.exception.observed,new)
                with self.assertRaises(processes.OwnershipLeaseError):processes.close_owned(old,time.time()+1,proc)
                kill.assert_not_called();sudo.assert_not_called()
    def test_actual_own_orphan_descendant_still_closes_with_no_live_leader(self):
        with tempfile.TemporaryDirectory(prefix='issue403-lease-orphan-') as name:
            proc=pathlib.Path(name);old=self.fake_process(proc,123,10);child=self.fake_process(proc,124,11);(proc/'123/stat').unlink()
            self.assertEqual(processes.members(old,proc),[child]);sent=[]
            def signal_model(pid,sig):sent.append((pid,int(sig)));(proc/str(pid)/'stat').unlink()
            with patch.object(processes.os,'getuid',return_value=child['uid'],create=True),patch.object(processes.os,'kill',side_effect=signal_model,create=True),patch.object(processes.subprocess,'run') as sudo:
                result=processes.close_owned(old,time.time()+1,proc);sudo.assert_not_called()
            self.assertEqual(sent,[(124,int(signal.SIGTERM))]);self.assertEqual(result['remaining'],[])
    def test_actual_close_rechecks_leader_birth_after_candidate_enumeration_before_signal(self):
        with tempfile.TemporaryDirectory(prefix='issue403-lease-signal-fence-') as name:
            proc=pathlib.Path(name);old=self.fake_process(proc,123,10);child=self.fake_process(proc,124,11);self.fake_process(proc,123,900)
            with patch.object(processes,'members',return_value=[child]),patch.object(processes.os,'kill',create=True) as kill,patch.object(processes.subprocess,'run') as sudo:
                with self.assertRaises(processes.OwnershipLeaseError):processes.close_owned(old,time.time()+1,proc)
                kill.assert_not_called();sudo.assert_not_called()
    def test_terminal_lease_refuses_legacy_receipt_and_unobserved_new_orphan_member(self):
        with tempfile.TemporaryDirectory(prefix='issue403-terminal-lease-model-') as name:
            proc=pathlib.Path(name);old=self.fake_process(proc,123,10);child=self.fake_process(proc,124,11);(proc/'123/stat').unlink()
            with self.assertRaises(AssertionError):processes.cleanup_lease({'leader':old,'normal':True})
            lease=processes.cleanup_lease({'leader':old,'ownershipQualified':True,'leaseClosed':False,'remaining':[child]})
            self.assertEqual(processes.members(lease,proc),[child]);self.fake_process(proc,125,901)
            with patch.object(processes.os,'kill',create=True) as kill,patch.object(processes.subprocess,'run') as sudo:
                with self.assertRaises(processes.OwnershipLeaseError):processes.close_owned(lease,time.time()+1,proc)
                kill.assert_not_called();sudo.assert_not_called()
    def test_terminal_closed_receipt_never_reopens_a_later_reused_session(self):
        with tempfile.TemporaryDirectory(prefix='issue403-closed-receipt-model-') as name:
            root=pathlib.Path(name);commands=root/'commands';commands.mkdir();(root/'result.json').write_text('{}')
            old=dict(pid=123,sid=123,pgid=123,start=10,uid=1001,state='S',ppid=1)
            (commands/'closed.json').write_text(json.dumps({'leader':old,'ownershipQualified':True,'leaseClosed':True,'remaining':[],'ownedRootExitObserved':True}))
            with patch.object(controller,'OUT',root),patch.object(controller,'members') as members,patch.object(controller,'close_owned') as close,patch.object(controller,'scoped_survivors',return_value=[]):
                controller.cleanup({'cleanupEndMs':int(time.time()*1000)+1000,'request':{'nonce':'c'*32}});members.assert_not_called();close.assert_not_called()
            receipt=json.loads((root/'cleanup.json').read_bytes());self.assertEqual(receipt['alreadyClosedReceipts'],[str(commands/'closed.json')]);self.assertEqual(receipt['commands'],[])
    def test_actual_controller_stale_receipt_cannot_claim_closed_for_reused_session(self):
        with tempfile.TemporaryDirectory(prefix='issue403-stale-command-receipt-') as name:
            root=pathlib.Path(name);proc=root/'fakeproc';proc.mkdir();old=self.fake_process(proc,123,10);self.fake_process(proc,123,900);self.fake_process(proc,124,901)
            commands=root/'commands';commands.mkdir();(commands/'old.json').write_text(json.dumps({'leader':old,'normal':False,'ownershipQualified':True,'leaseClosed':False,'remaining':[old]}))
            def actual_members(leader):return processes.members(leader,proc)
            with patch.object(controller,'OUT',root),patch.object(controller,'members',side_effect=actual_members),patch.object(controller,'close_owned') as close,patch.object(controller,'scoped_survivors') as scan:
                with self.assertRaises(processes.OwnershipLeaseError):controller.cleanup({'cleanupEndMs':int(time.time()*1000)+1000,'request':{'nonce':'c'*32}})
                close.assert_not_called();scan.assert_not_called()
            self.assertFalse((root/'cleanup.json').exists(),'No closed/PASS receipt for unknown lease')

class StdinModel:
    def __init__(self,receipt):self.closed=False;self.writes=[];self.receipt=receipt
    def write(self,b):
        assert self.receipt.exists(),'Ownership receipt must precede exec acknowledgement'
        self.writes.append(b)
    def close(self):self.closed=True
class ChildModel:
    def __init__(self,receipt,code):self.pid=123;self.stdin=StdinModel(receipt);self.returncode=code
    def poll(self):return self.returncode
    def wait(self,timeout=None):
        if self.returncode is None:self.returncode=0
        return self.returncode
class ExecutorModels(unittest.TestCase):
    def test_actual_native_entry_wires_consumer_import_path_with_signal_and_execution_faked(self):
        with tempfile.TemporaryDirectory(prefix='issue403-entry-model-') as name:
            request=pathlib.Path(name)/'request.json';request.write_text(json.dumps({'workDeadlineMs':int(time.time()*1000)+60000}))
            old_path=list(sys.path);seen=[]
            def no_consumer_execution(target,run_name):
                seen.append((target,run_name,sys.path[0]));return {}
            try:
                with patch.object(sys,'argv',['native-entry.py','--request',str(request)]),patch.object(signal,'SIGALRM',999,create=True),patch.object(signal,'ITIMER_REAL',999,create=True),patch.object(signal,'signal'),patch.object(signal,'setitimer',create=True) as timer,patch.object(runpy,'run_path',side_effect=no_consumer_execution):
                    source=HERE/'native-entry.py';exec(compile(source.read_text(),str(source),'exec'),{'__file__':str(source),'__name__':'__main__'})
                self.assertEqual(len(seen),1);self.assertEqual(pathlib.Path(seen[0][0]),controller.RESEARCH/'native.py');self.assertEqual(seen[0][1],'__main__');self.assertEqual(pathlib.Path(seen[0][2]),controller.RESEARCH)
                self.assertEqual(timer.call_count,2);self.assertEqual(timer.call_args.args[1],0)
            finally:sys.path[:]=old_path
    def run_model(self,d,code=0,birth=None,cleanup_error=False,expired=False):
        output=pathlib.Path(d)/'command';child=ChildModel(output.with_suffix('.json'),code)
        birth=birth or dict(pid=123,sid=123,pgid=123,start=10,uid=1001,state='S',ppid=1)
        def fake_spawn(*args,**kwargs):kwargs['stdout'].write(b'model stdout');kwargs['stdout'].flush();return child
        with patch.object(processes.subprocess,'Popen',side_effect=fake_spawn),patch.object(processes,'identity',return_value=birth),patch.object(processes.os,'getuid',return_value=1001,create=True),patch.object(processes,'members',return_value=[]),patch.object(processes,'close_owned',side_effect=RuntimeError('secondary cleanup failure') if cleanup_error else lambda *_:{'remaining':[]}) as close:
            if expired:
                with patch.object(processes.time,'time',side_effect=[100,100,200,200,200,200,200,200,200]):
                    with self.assertRaisesRegex(AssertionError,'Original command deadline'):processes.execute(['never-executed'],d,{},150,output)
            elif code!=0 or birth['uid']!=1001:
                with self.assertRaises(AssertionError):processes.execute(['never-executed'],d,{},time.time()+5,output)
            else:processes.execute(['never-executed'],d,{},time.time()+5,output)
            state=json.loads(output.with_suffix('.json').read_bytes())
            return child,state,close.call_count
    def test_actual_executor_ack_precedes_no_command_execution_and_records_natural_model_exit(self):
        with tempfile.TemporaryDirectory(prefix='issue403-executor-model-') as d:
            child,s,_=self.run_model(d);self.assertEqual(child.stdin.writes,[b'1']);self.assertTrue(s['normal']);self.assertTrue(s['ownedRootExitObserved']);self.assertTrue(s['ownershipQualified'])
    def test_actual_executor_refuses_foreign_birth_before_ack_and_never_closes_foreign_session(self):
        with tempfile.TemporaryDirectory(prefix='issue403-executor-model-') as d:
            child,s,c=self.run_model(d,birth=dict(pid=123,sid=123,pgid=123,start=10,uid=2000,state='S',ppid=1));self.assertEqual(child.stdin.writes,[]);self.assertTrue(child.stdin.closed);self.assertEqual(c,0);self.assertFalse(s['ownershipQualified'])
    def test_actual_executor_preserves_primary_command_error_when_cleanup_also_fails(self):
        with tempfile.TemporaryDirectory(prefix='issue403-executor-model-') as d:
            _,s,_=self.run_model(d,code=1,cleanup_error=True);self.assertIn('First command failure',s['primaryError']);self.assertIn('secondary cleanup failure',s['cleanupError']);self.assertFalse(s['normal'])
    def test_actual_executor_original_deadline_is_not_reset_in_model(self):
        with tempfile.TemporaryDirectory(prefix='issue403-executor-model-') as d:
            _,s,_=self.run_model(d,code=None,expired=True);self.assertIn('Original command deadline',s['primaryError']);self.assertFalse(s['normal'])
    def test_actual_executor_keeps_first_error_and_unknown_lease_when_final_membership_fails(self):
        with tempfile.TemporaryDirectory(prefix='issue403-final-lease-model-') as name:
            output=pathlib.Path(name)/'command';child=ChildModel(output.with_suffix('.json'),1);birth=dict(pid=123,sid=123,pgid=123,start=10,uid=1001,state='S',ppid=1);foreign={**birth,'start':900}
            error=processes.OwnershipLeaseError(birth,foreign)
            with patch.object(processes.subprocess,'Popen',return_value=child),patch.object(processes,'identity',return_value=birth),patch.object(processes.os,'getuid',return_value=1001,create=True),patch.object(processes,'members',side_effect=error),patch.object(processes,'close_owned',side_effect=error):
                with self.assertRaisesRegex(AssertionError,'First command failure'):processes.execute(['never-executed'],name,{},time.time()+1,output)
            state=json.loads(output.with_suffix('.json').read_bytes());self.assertIn('First command failure',state['primaryError']);self.assertIn('Foreign/reused',state['leaseClosureUnknown']);self.assertFalse(state['normal']);self.assertNotIn('remaining',state)
    def test_actual_executor_refuses_replayed_receipt_before_any_spawn(self):
        with tempfile.TemporaryDirectory(prefix='issue403-executor-model-') as d:
            p=pathlib.Path(d)/'command';p.with_suffix('.json').write_text('{}')
            with patch.object(processes.subprocess,'Popen') as spawn,self.assertRaises(AssertionError):processes.execute(['never-executed'],d,{},time.time()+1,p)
            spawn.assert_not_called()
    def test_actual_executor_first_error_is_not_replaced_by_final_receipt_write_error(self):
        with tempfile.TemporaryDirectory(prefix='issue403-proof-write-model-') as d:
            output=pathlib.Path(d)/'command';child=ChildModel(output.with_suffix('.json'),1);birth=dict(pid=123,sid=123,pgid=123,start=10,uid=1001,state='S',ppid=1)
            original=pathlib.Path.write_text;calls=[]
            def write(path,*args,**kwargs):
                if path==output.with_suffix('.json'):
                    calls.append(path)
                    if len(calls)>1:raise OSError('secondary final write failure')
                return original(path,*args,**kwargs)
            with patch.object(processes.subprocess,'Popen',return_value=child),patch.object(processes,'identity',return_value=birth),patch.object(processes.os,'getuid',return_value=1001,create=True),patch.object(processes,'members',return_value=[]),patch.object(processes,'close_owned',return_value={'remaining':[]}),patch.object(pathlib.Path,'write_text',write),patch.object(processes.sys,'stderr') as stderr:
                with self.assertRaisesRegex(AssertionError,'First command failure'):processes.execute(['never-executed'],d,{},time.time()+5,output)
            self.assertTrue(stderr.write.called);self.assertEqual(len(calls),2)
    def test_actual_executor_does_not_call_proof_finalization_failure_normal(self):
        with tempfile.TemporaryDirectory(prefix='issue403-executor-model-') as d:
            output=pathlib.Path(d)/'command';child=ChildModel(output.with_suffix('.json'),0);birth=dict(pid=123,sid=123,pgid=123,start=10,uid=1001,state='S',ppid=1)
            with patch.object(processes.subprocess,'Popen',return_value=child),patch.object(processes,'identity',return_value=birth),patch.object(processes.os,'getuid',return_value=1001,create=True),patch.object(processes,'members',return_value=[]),patch.object(processes.hashlib,'file_digest',side_effect=OSError('model proof error')):
                with self.assertRaisesRegex(RuntimeError,'proof finalization'):processes.execute(['never-executed'],d,{},time.time()+5,output)
            state=json.loads(output.with_suffix('.json').read_bytes());self.assertFalse(state['normal']);self.assertTrue(state['commandExitNormal']);self.assertEqual(len(state['finalizeErrors']),2)
if __name__=='__main__':unittest.main()
