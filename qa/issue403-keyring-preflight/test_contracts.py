import base64,copy,hashlib,json,pathlib,re,tempfile,unittest
from authority import validate,clock,WORKFLOW,CONSUMER
from observe import COMMANDS,KEYRING,read_keyring,original_gate,inspect_path
HERE=pathlib.Path(__file__).parent
class Contracts(unittest.TestCase):
    def setUp(self):
        self.start=1796388000000;self.sha=hashlib.sha256((HERE/'observe.py').read_bytes()).hexdigest()
        self.r={'schema':'issue403-keyring-preflight-request-v1','executionApproved':True,'reviewApproved':True,'allocationApproved':True,'nonce':'a'*32,'priorAuthorityConsumed':True,'issuedAtMs':self.start,'startedAtMs':self.start,'startNotAfterMs':self.start+15000,'workflowRef':WORKFLOW,'harnessSource':'b'*40,'observerSha256':self.sha,'investigatedConsumer':CONSUMER,'readOnly':True,'appArtifactsAllowed':False}
        self.env={'GITHUB_ACTOR':'jungle-diff','GITHUB_RUN_ATTEMPT':'1','GITHUB_ACTIONS':'true','RUNNER_ENVIRONMENT':'github-hosted','RUNNER_OS':'Linux','RUNNER_ARCH':'X64','GITHUB_WORKFLOW_REF':WORKFLOW,'GITHUB_SHA':'b'*40,'GITHUB_WORKFLOW_SHA':'b'*40}
    def test_exact_fresh_readonly_authority(self):self.assertEqual(validate(self.r,self.env,self.start+1,self.sha)['upload'],self.start+120000)
    def test_disabled_or_old_source_refused(self):
        for field,value in [('executionApproved',False),('reviewApproved',False),('allocationApproved',False),('harnessSource',CONSUMER),('observerSha256','wrong'),('appArtifactsAllowed',True),('readOnly',False)]:
            r=copy.deepcopy(self.r);r[field]=value
            with self.subTest(field=field),self.assertRaises(AssertionError):validate(r,self.env,self.start,self.sha)
    def test_wrong_host_context_refused(self):
        for field,value in [('GITHUB_RUN_ATTEMPT','2'),('GITHUB_WORKFLOW_REF',WORKFLOW.replace('preflight','old')),('GITHUB_SHA','c'*40),('RUNNER_OS','Windows'),('RUNNER_ENVIRONMENT','self-hosted'),('GITHUB_ACTOR','other')]:
            e=dict(self.env);e[field]=value
            with self.subTest(field=field),self.assertRaises(AssertionError):validate(self.r,e,self.start,self.sha)
    def test_stale_future_or_extended_clock_refused(self):
        for at in [self.start-1,self.start+15001]:
            with self.assertRaises(AssertionError):validate(self.r,self.env,at,self.sha)
        r=dict(self.r,startNotAfterMs=self.start+16000)
        with self.assertRaises(AssertionError):validate(r,self.env,self.start,self.sha)
        with self.assertRaises(AssertionError):clock(1796395080001)
    def test_exact_commands_are_only_dpkg_reads(self):
        self.assertEqual(COMMANDS,[['dpkg-query','-W','-f','${Package} ${db:Status-Status} ${Version}\n','ubuntu-keyring'],['dpkg','--verify','ubuntu-keyring'],['dpkg-query','--search',KEYRING]])
    def test_regular_file_metadata_and_hash_are_facts_not_authority(self):
        with tempfile.TemporaryDirectory() as t:
            p=pathlib.Path(t)/'key';p.write_bytes(b'ONLY SYNTHETIC PUBLIC KEY TEST INPUT');facts=read_keyring(p)
            self.assertTrue(facts['stableBeforeAfter']);self.assertEqual(facts['sha256'],hashlib.sha256(p.read_bytes()).hexdigest());self.assertEqual(facts['openedFD']['inode'],facts['before']['stat']['inode']);self.assertFalse(original_gate(facts)['consumerAuthorization'])
    def test_missing_path_retains_errors(self):
        with tempfile.TemporaryDirectory() as t:
            facts=read_keyring(pathlib.Path(t)/'absent');self.assertIn('error',facts['before']['lstat']);self.assertIn('readError',facts);self.assertIsNone(original_gate(facts)['result'])
    def test_predicates_do_not_silently_allow_symlink_or_writable(self):
        base={'before':{'stat':{'regular':True,'uid':0,'mode':0o100644},'lstat':{'symlink':False}}}
        self.assertTrue(original_gate(base)['result'])
        for field,value in [('symlink',True),('mode',0o100666),('uid',1000),('regular',False)]:
            f=copy.deepcopy(base);f['before']['lstat' if field=='symlink' else 'stat'][field]=value;self.assertFalse(original_gate(f)['result'])
    def test_live_template_closed(self):
        r=json.loads((HERE/'request.disabled.json').read_bytes());self.assertFalse(any(r[k] for k in ['executionApproved','reviewApproved','allocationApproved']));self.assertTrue(all(r[k] is None for k in ['nonce','issuedAtMs','startedAtMs','startNotAfterMs','harnessSource']))
    def test_bounded_keyring_read(self):
        with tempfile.TemporaryDirectory() as t:
            p=pathlib.Path(t)/'key';p.write_bytes(b'X'*(2*1024*1024+1));facts=read_keyring(p);self.assertIn('readError',facts);self.assertNotIn('sha256',facts)
    def test_single_workflow_embeds_exact_reviewed_scripts(self):
        raw=(HERE/'workflow.disabled.yml').read_bytes();self.assertEqual(raw,(HERE.parents[1]/'.github/workflows/office-tab-focus.yml').read_bytes())
        for label,name in [('OBSERVER','observe.py'),('AUTHORITY','authority.py'),('INFRA','infra.py')]:self.assertEqual(base64.b64decode(re.search(label.encode()+b"_B64='([^']+)'",raw)[1],validate=True),(HERE/name).read_bytes())
        text=raw.decode();self.assertIn('timeout-minutes: 2',text);self.assertNotIn('actions/checkout',text);self.assertNotIn('GH_TOKEN',text);self.assertNotIn('on: push',text)
if __name__=='__main__':unittest.main()
