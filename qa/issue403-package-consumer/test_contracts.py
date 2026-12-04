"""Pure closed-input, actual proof-record and passive frontend-contract tests."""
import base64,copy,hashlib,json,pathlib,subprocess,unittest,ast
import controller as c
from qualify import qualify_records,ZIP_SHA,H,S,TREE
from frontend import validate,native_url,INDEX_SHA,LITERAL
HERE=pathlib.Path(__file__).resolve().parent;ROOT=HERE.parents[1];RAW=ROOT/'docs/tests/issue403-research-47318665402/raw'

def records():
    parts={p.name:p.read_bytes() for p in RAW.iterdir() if p.is_file()};return json.loads(parts['run.json']),json.loads(parts['jobs.json']),json.loads(parts['artifacts.json'])['artifacts'][0],json.loads(parts['state.json']),json.loads(parts['request.json']),parts
def authority():
    r=json.loads((HERE/'request.disabled.json').read_bytes());start=c.utc('2026-12-04T11:00:00Z');r.update(executionApproved=True,reviewApproved=True,allocationApproved=True,nonce='a'*32,issuedAtMs=start,startedAtMs=start,startNotAfterMs=start+60000,workflowRef='synthetic-context-only');r['harness']['source']='f'*40
    ctx={'GITHUB_ACTOR':'jungle-diff','GITHUB_RUN_ATTEMPT':'1','GITHUB_WORKFLOW_REF':r['workflowRef'],'GITHUB_SHA':'f'*40,'GITHUB_WORKFLOW_SHA':'f'*40};return r,c.clock_for(start),ctx,start
def frontend():
    value={'ok':True,'tauri':True,'platform':'Linux x86_64','ua':'AppleWebKit/fixture','windowHref':'tauri://localhost','indexURL':'tauri://localhost/index.html','loadedLiteral':LITERAL,'indexLiteral':LITERAL,'loadedURL':'tauri://localhost'+LITERAL,'moduleURL':'tauri://localhost'+LITERAL};return value,(HERE/'expected-index.html').read_bytes(),b'// synthetic resource bytes, never executed',None

class ContractTests(unittest.TestCase):
    def test_exact_original_records_qualify(self):self.assertEqual(qualify_records(*records())['sha256'],c.DEB_SHA)
    def test_failed_build_is_not_install_reuse(self):
        args=records();next(r for r in args[3]['stages'] if r['name']=='one-suite-build')['exit']=1
        with self.assertRaises(AssertionError):qualify_records(*args)
    def test_changed_typecheck_or_source_audit_rejected(self):
        for stage in ['full-typecheck','source-unchanged-before-native']:
            args=records();next(r for r in args[3]['stages'] if r['name']==stage)['exit']=1
            with self.subTest(stage=stage),self.assertRaises(AssertionError):qualify_records(*args)
    def test_nonempty_typecheck_log_rejected(self):
        args=records();args[5]['full-typecheck.log']=b'error'
        with self.assertRaises(AssertionError):qualify_records(*args)
    def test_wrong_original_source_rejected(self):
        args=records();args[4]['research']['source']='0'*40
        with self.assertRaises(AssertionError):qualify_records(*args)
    def test_wrong_artifact_or_digest_rejected(self):
        for key,value in [('id',1),('digest','sha256:'+'0'*64),('expired',True)]:
            args=records();args[2][key]=value
            with self.subTest(key=key),self.assertRaises(AssertionError):qualify_records(*args)
    def test_wrong_package_binding_rejected(self):
        for key in ['sha256','ELFSha256']:
            args=records();args[3]['package'][key]='0'*64
            with self.subTest(key=key),self.assertRaises(AssertionError):qualify_records(*args)
    def test_closed_request_rejected(self):
        with self.assertRaises((AssertionError,TypeError,KeyError)):c.validate(json.loads((HERE/'request.disabled.json').read_bytes()),{}, {},0)
    def test_only_fresh_hosted_linux_context(self):
        context={'GITHUB_ACTIONS':'true','RUNNER_ENVIRONMENT':'github-hosted','GITHUB_RUN_ID':'999'};c.host_context('linux',context)
        for platform in ['win32','darwin']:
            with self.subTest(platform=platform),self.assertRaises(AssertionError):c.host_context(platform,context)
        for key,value in [('GITHUB_ACTIONS','false'),('RUNNER_ENVIRONMENT','self-hosted'),('GITHUB_RUN_ID','47318665402')]:
            other={**context,key:value}
            with self.subTest(key=key),self.assertRaises(AssertionError):c.host_context('linux',other)
    def test_fresh_authority_is_pure(self):r,k,e,n=authority();c.validate(r,k,e,n)
    def test_consumed_nonce_rejected(self):
        r,k,e,n=authority();r['nonce']='d5f50ed4dd406c36b969d5d7ec04fa33'
        with self.assertRaises(AssertionError):c.validate(r,k,e,n)
    def test_wrong_host_context_head_ref_attempt(self):
        for key in ['GITHUB_ACTOR','GITHUB_RUN_ATTEMPT','GITHUB_WORKFLOW_REF','GITHUB_SHA','GITHUB_WORKFLOW_SHA']:
            r,k,e,n=authority();e[key]='wrong'
            with self.subTest(key=key),self.assertRaises(AssertionError):c.validate(r,k,e,n)
    def test_expired_authority_rejected(self):
        r,k,e,n=authority()
        with self.assertRaises(AssertionError):c.validate(r,k,e,n+60001)
    def test_clock_uplift_rejected(self):
        for key in ['prep','work','cleanup','upload']:
            r,k,e,n=authority();k[key]+=1
            with self.subTest(key=key),self.assertRaises(AssertionError):c.validate(r,k,e,n)
    def test_cleanup_keeps_new_original_clock(self):
        r,k,e,n=authority();c.validate(r,k,e,k['work']+1,True)
        with self.assertRaises(AssertionError):c.validate(r,k,e,k['cleanup']+1,True)
    def test_changed_producer_or_research_rejected(self):
        for key in ['harness','run','artifact','DEBSha256','ELFSha256']:
            r,k,e,n=authority();r['producer'][key]='wrong'
            with self.subTest(key=key),self.assertRaises(AssertionError):c.validate(r,k,e,n)
        r,k,e,n=authority();r['research']['source']='0'*40
        with self.assertRaises(AssertionError):c.validate(r,k,e,n)
    def test_exact_frontend_bytes(self):
        v,index,module,_=frontend();validate(v,index,module,hashlib.sha256(module).hexdigest());self.assertEqual(hashlib.sha256(index).hexdigest(),INDEX_SHA)
    def test_index_or_module_tampering_rejected(self):
        v,index,module,_=frontend();digest=hashlib.sha256(module).hexdigest()
        for a,b in [(index+b' ',module),(index,module+b' ' )]:
            with self.assertRaises(AssertionError):validate(v,a,b,digest)
    def test_no_opaque_origin_alias_or_credentials(self):
        for url in ['https://localhost/index.html','tauri://evil/index.html','tauri://user@localhost/index.html','tauri://localhost:80/index.html','tauri://localhost/index.html?x=1','tauri://localhost/index.html#x','data:text/html,test']:
            with self.subTest(url=url),self.assertRaises((AssertionError,ValueError)):native_url(url)
    def test_dom_index_module_identity_is_strict(self):
        for key in ['loadedLiteral','indexLiteral','loadedURL','moduleURL']:
            v,index,module,_=frontend();v[key]='tauri://localhost/assets/other.js'
            with self.subTest(key=key),self.assertRaises(AssertionError):validate(v,index,module,hashlib.sha256(module).hexdigest())
    def test_native_functional_code_is_unchanged(self):
        original=subprocess.check_output(['git','show',H+':qa/issue403-execution/native.py']);text=(HERE/'native.py').read_text();text=text.replace('\nfrom frontend import qualify_frontend','',1);text=text.replace('qualify_frontend(d,armout,label,item,deadline);yield','yield',1);self.assertEqual(text.encode(),original)
    def test_no_builder_or_unsafe_dependency_repair(self):
        text=(HERE/'controller.py').read_text();self.assertNotIn('desktop:build',text);self.assertNotIn('--force',text);self.assertNotIn('apt-get -f',text)
        for node in ast.walk(ast.parse(text)):
            if isinstance(node,ast.Call) and isinstance(node.func,ast.Name) and node.func.id=='command' and len(node.args)>1 and isinstance(node.args[1],ast.List):
                first=node.args[1].elts[0]
                if isinstance(first,ast.Constant):self.assertNotIn(first.value,['pnpm','npm','npx','node','tauri'])
    def test_passive_script_no_fetched_code_execution(self):
        text=(HERE/'frontend.js').read_text();self.assertNotIn('eval(',text);self.assertNotIn('import(',text);self.assertNotIn('.click(',text);self.assertNotIn('setSelection',text)
    def test_official_package_candidate(self):c.official_candidates('zenity:\n  Installed: (none)\n  Candidate: 3.42.1\n  Version table:\n     3.42.1 500\n        500 http://archive.ubuntu.com/ubuntu jammy/universe amd64 Packages\n',['zenity'])
    def test_foreign_candidate_not_excused_by_old_ubuntu_version(self):
        text='zenity:\n  Installed: (none)\n  Candidate: 9.0\n  Version table:\n     9.0 500\n        500 https://example.invalid jammy/universe amd64 Packages\n     3.42.1 500\n        500 http://archive.ubuntu.com/ubuntu jammy/universe amd64 Packages\n'
        with self.assertRaises(AssertionError):c.official_candidates(text,['zenity'])
    def test_exact_review_mixed_file_origin_rejected(self):
        raw=ROOT/'docs/tests/issue403-research-47318665402/review-8fc/apt-origin-negative-8fc91852.json';finding=json.loads(raw.read_bytes());self.assertTrue(finding['mixedForeignCandidateAccepted'])
        with self.assertRaises(AssertionError):c.official_candidates(finding['policy'],['zenity'])
    def test_every_selected_origin_is_checked(self):
        base='zenity:\n  Installed: (none)\n  Candidate: 3.42.1\n  Version table:\n     3.42.1 500\n        500 http://archive.ubuntu.com/ubuntu jammy/universe amd64 Packages\n'
        for origin in ['500 file:/tmp/foreign jammy/universe amd64 Packages','500 ssh://example.invalid jammy/universe amd64 Packages','500 ftp://example.invalid jammy/universe amd64 Packages','500 unknown-origin','500 500','malformed origin','500 http://archive.ubuntu.com/ubuntu jammy/universe amd64 Packages']:
            with self.subTest(origin=origin),self.assertRaises(AssertionError):c.official_candidates(base+'        '+origin+'\n',['zenity'])
    def test_exact_dpkg_status_for_same_installed_candidate_allowed(self):
        c.official_candidates('zenity:\n  Installed: 3.42.1\n  Candidate: 3.42.1\n  Version table:\n *** 3.42.1 500\n        500 http://archive.ubuntu.com/ubuntu jammy/universe amd64 Packages\n        100 /var/lib/dpkg/status\n',['zenity'])
    def test_dpkg_status_is_not_a_general_origin_escape(self):
        base='zenity:\n  Installed: (none)\n  Candidate: 3.42.1\n  Version table:\n     3.42.1 500\n        500 http://archive.ubuntu.com/ubuntu jammy/universe amd64 Packages\n'
        for origin in ['100 /var/lib/dpkg/status','500 /var/lib/dpkg/status','100 /tmp/dpkg/status','100 /var/lib/dpkg/status extra']:
            with self.subTest(origin=origin),self.assertRaises(AssertionError):c.official_candidates(base+'        '+origin+'\n',['zenity'])
if __name__=='__main__':unittest.main()
