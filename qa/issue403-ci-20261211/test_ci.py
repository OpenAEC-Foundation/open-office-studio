"""Pure authority, source, output and ownership controls. No Linux process, signal, SDK or host execution."""
import copy,datetime,hashlib,json,pathlib,tempfile,unittest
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
if __name__=='__main__':unittest.main()
