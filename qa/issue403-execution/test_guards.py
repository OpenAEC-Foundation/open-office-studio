"""Pure synthetic guard tests. No environment spoof, SDK/native initialization."""
import copy,importlib.util,json,pathlib,tempfile,unittest,zipfile,io
import controller as c
from native import verify_trace,qualified_error,validate_document,SOURCE
from cleanup_scope import match
from launcher import normal_exit
HERE=pathlib.Path(__file__).resolve().parent
def context_and_request():
    start=c.utc('2026-12-04T09:00:00Z');r={'executionApproved':True,'reviewApproved':True,'allocationApproved':True,'nonce':'a'*32,'issuedAtMs':start,'startedAtMs':start,'startNotAfterMs':start+60000,'harness':{'source':'b'*40},'workflowRef':'synthetic-test-only','research':{'source':'c'*40,'tree':'d'*40},'typecheck':{'source':'c'*40,'tree':'d'*40,'status':'PASS','fullProject':True}}
    env={'GITHUB_SHA':'b'*40,'GITHUB_WORKFLOW_SHA':'b'*40,'GITHUB_ACTOR':'jungle-diff','GITHUB_RUN_ATTEMPT':'1','GITHUB_WORKFLOW_REF':'synthetic-test-only'}
    clock={'startedAtMs':start,'work':start+75*60000,'cleanup':start+85*60000,'upload':start+90*60000};return r,clock,env,start
def positive_trace():
    rows=[{'stage':'editor.ready','owner':'native-api','fields':{'handle':'h'}}]
    for _ in range(2):
        rows += [{'stage':s,'owner':'h' if s.startswith('sdk.') else 'file' if s.startswith('native.') else 'proxy-api' if s.startswith('editor.') else 'store','fields':{'disposed':False,'bytes':1,'document':'doc','renderer':'render','handle':'proxy-h','status':'afgerond' if s=='shell.save.exit' else 'opgeslagen'}} for s in ['shell.save.enter','storage.request','storage.prepare.enter','storage.prepare.exit','storage.serialize.enter','editor.flush.enter','editor.flush.exit','editor.save.enter','sdk.save.enter','sdk.save.exit','editor.save.exit','editor.postprocess.exit','storage.serialize.exit','storage.write.enter','shell.write.callback','native.write.enter','native.write.exit','storage.write.exit','storage.finish','shell.save.exit']]
    for n,r in enumerate(rows,1):r['seq']=n
    return {'enabled':True,'complete':True,'lost':0,'rows':rows}

def failed_trace():
    t=positive_trace()
    t['rows'] += [{'stage':'storage.serialize.enter','owner':'store','fields':{}},{'stage':'editor.flush.enter','owner':'proxy-api','fields':{'handle':'proxy-h'}},{'stage':'editor.flush.exit','owner':'proxy-api','fields':{}},{'stage':'editor.save.enter','owner':'proxy-api','fields':{}},{'stage':'sdk.save.enter','owner':'h','fields':{'disposed':False,'document':'doc','renderer':'render'}},{'stage':'sdk.save.error','owner':'h','fields':{},'error':{'message':'Unreachable code','stack':'at pptxrenderer_saveBytes'}}]
    for n,r in enumerate(t['rows'],1):r['seq']=n
    return t
class Guards(unittest.TestCase):
    def test_closed_request(self):
        r=json.loads((HERE/'request.disabled.json').read_bytes())
        with self.assertRaises((AssertionError,TypeError,KeyError)):c.validate(r,{},context={},at=0)
    def test_context_positive_is_pure(self):
        r,k,e,n=context_and_request();c.validate(r,k,context=e,at=n)
    def test_wrong_actor_attempt_head_ref(self):
        for field in ['GITHUB_ACTOR','GITHUB_RUN_ATTEMPT','GITHUB_SHA','GITHUB_WORKFLOW_SHA','GITHUB_WORKFLOW_REF']:
            r,k,e,n=context_and_request();e[field]='wrong'
            with self.subTest(field=field),self.assertRaises(AssertionError):c.validate(r,k,context=e,at=n)
    def test_expired_start(self):
        r,k,e,n=context_and_request()
        with self.assertRaises(AssertionError):c.validate(r,k,context=e,at=n+60001)
    def test_cleanup_keeps_original_clock(self):
        r,k,e,n=context_and_request();c.validate(r,k,cleanup=True,context=e,at=k['work']+1000)
        with self.assertRaises(AssertionError):c.validate(r,k,cleanup=True,context=e,at=k['cleanup']+1)
    def test_clock_uplift(self):
        r,k,e,n=context_and_request();k['work']+=1
        with self.assertRaises(AssertionError):c.validate(r,k,context=e,at=n)
    def test_wrong_typecheck(self):
        r,k,e,n=context_and_request();r['typecheck']['source']='f'*40
        with self.assertRaises(AssertionError):c.validate(r,k,context=e,at=n)
    def test_uninstrumented_c7af_baseline_is_not_research_source(self):
        r,k,e,n=context_and_request();r['research']['source']=r['typecheck']['source']='c7af5fa2f819170377308043476acc8090b76884'
        with self.assertRaises(AssertionError):c.validate(r,k,context=e,at=n)
    def test_trace_positive(self):self.assertTrue(verify_trace(positive_trace())['complete'])
    def test_missing_lifetime_identity_is_inconclusive(self):
        for field in ('document','renderer'):
            t=positive_trace();next(r for r in t['rows'] if r['stage']=='sdk.save.enter')['fields'][field]=None
            with self.subTest(field=field),self.assertRaises(AssertionError):verify_trace(t)
    def test_same_day_caps_cannot_be_extended(self):
        r,k,e,n=context_and_request();r['startNotAfterMs']=c.utc('2026-12-04T13:25:00Z')+1
        with self.assertRaises(AssertionError):c.validate(r,k,context=e,at=n)
    def test_trace_wrong_order_or_duplicate_sdk_save_rejected(self):
        t=positive_trace();left=next(r for r in t['rows'] if r['stage']=='native.write.exit');left['stage']='native.write.enter'
        with self.assertRaises((AssertionError,StopIteration)):verify_trace(t)
        t=positive_trace();sdk=next(r for r in t['rows'] if r['stage']=='editor.flush.exit');sdk['stage']='sdk.save.enter'
        with self.assertRaises((AssertionError,StopIteration)):verify_trace(t)
    def test_loss_missing_hook_wrong_owner(self):
        for variant in ['loss','hook','owner']:
            t=positive_trace()
            if variant=='loss':t['complete']=False;t['lost']=1
            elif variant=='hook':t['rows']=[r for r in t['rows'] if r['stage']!='native.write.exit']
            else:
                for r in t['rows']:
                    if r['stage']=='sdk.save.enter':r['owner']='foreign'
            with self.subTest(variant=variant),self.assertRaises(AssertionError):verify_trace(t)
    def test_qualified_renderer_trap_requires_full_join(self):
        t=failed_trace()
        self.assertTrue(qualified_error(t))
        for field,value in [('stack',''),('message','different')]:
            q=copy.deepcopy(t);q['rows'][-1]['error'][field]=value
            if field=='message':q['rows'][-1]['error']['stack']='generic failure'
            self.assertFalse(qualified_error(q))
        t['rows'][-1]['owner']='foreign';self.assertFalse(qualified_error(t))
    def test_failed_call_changed_document_is_inconclusive(self):
        t=failed_trace();[r for r in t['rows'] if r['stage']=='sdk.save.enter'][-1]['fields']['document']='different-lifetime';self.assertFalse(qualified_error(t))
    def test_failed_call_changed_renderer_is_inconclusive(self):
        t=failed_trace();[r for r in t['rows'] if r['stage']=='sdk.save.enter'][-1]['fields']['renderer']='different-lifetime';self.assertFalse(qualified_error(t))
    def test_completed_save_cannot_qualify_later_unrelated_error(self):
        t=positive_trace();t['rows'].append({'seq':len(t['rows'])+1,'stage':'sdk.save.error','owner':'h','fields':{},'error':{'message':'unreachable','stack':'at saveBytes'}})
        self.assertFalse(qualified_error(t))
    def test_review_455_ready_must_precede_saves(self):
        t=positive_trace();t['rows'].append(t['rows'].pop(0))
        for n,r in enumerate(t['rows'],1):r['seq']=n
        with self.assertRaises(AssertionError):verify_trace(t)
    def test_review_455_unrelated_flush_owner(self):
        t=positive_trace()
        for r in t['rows']:
            if r['stage']=='editor.flush.exit':r['owner']='foreign-api'
        with self.assertRaises(AssertionError):verify_trace(t)
    def test_review_455_non_success_writes(self):
        for stage,status in [('native.write.exit','readonly'),('storage.write.exit','mislukt'),('shell.save.exit','mislukt')]:
            t=positive_trace();next(r for r in t['rows'] if r['stage']==stage)['fields']['status']=status
            with self.subTest(stage=stage),self.assertRaises(AssertionError):verify_trace(t)
    def test_review_455_disposed_sdk_handle(self):
        for place in [1,9,10]:
            t=positive_trace();t['rows'].insert(place,{'stage':'sdk.dispose.enter','owner':'h','fields':{'alreadyDisposed':False}})
            for n,r in enumerate(t['rows'],1):r['seq']=n
            with self.subTest(place=place),self.assertRaises(AssertionError):verify_trace(t)
    def test_facade_mapping_is_explicit_not_identity_equality(self):
        j=verify_trace(positive_trace())['joins'][0];self.assertEqual(j['nativeApi'],'native-api');self.assertEqual(j['facadeApi'],'proxy-api');self.assertEqual(j['nativeHandle'],'h');self.assertEqual(j['facadeHandle'],'proxy-h')
    def test_overlapping_or_mismatched_editor_spans(self):
        for stage in ['editor.flush.enter','editor.save.enter','editor.save.exit','editor.postprocess.exit']:
            t=positive_trace();r=next(r for r in t['rows'] if r['stage']==stage);r['owner']='foreign'
            with self.subTest(stage=stage),self.assertRaises(AssertionError):verify_trace(t)
    def test_sdk_document_renderer_must_remain_stable(self):
        for field in ['document','renderer']:
            t=positive_trace();[r for r in t['rows'] if r['stage']=='sdk.save.enter'][1]['fields'][field]='foreign'
            with self.subTest(field=field),self.assertRaises(AssertionError):verify_trace(t)
    def test_scope_is_exact_nonce_not_partial(self):
        self.assertTrue(match(b'X=1\0OOS_SCOPE='+b'a'*32+b'\0','a'*32));self.assertFalse(match(b'OOS_SCOPE='+b'a'*33,'a'*32));self.assertFalse(match(b'OTHER=OOS_SCOPE='+b'a'*32,'a'*32))
    def test_normal_exit_requires_actual_wait_zero_without_forwarding(self):
        self.assertTrue(normal_exit(0,[]));self.assertFalse(normal_exit(1,[]));self.assertFalse(normal_exit(-15,[15]));self.assertFalse(normal_exit(0,[15]))
    def test_real_fixture_xml_and_wrong_title(self):
        fixture=HERE.parents[1]/'tests/fixtures/presentatie-403.pptx';validate_document(fixture,fixture,SOURCE,'Een mooi woord')
        with self.assertRaises(AssertionError):validate_document(fixture,fixture,SOURCE,'other')
    def test_no_model_or_forced_error_route(self):
        code=(HERE/'native.py').read_text();self.assertNotIn('Object.defineProperty',code);self.assertNotIn('.click()',code);self.assertNotIn('setSelection(',code);self.assertNotIn('herstelOpslagproef',code)
    def test_independent_other_shape_guard(self):
        from xml.etree import ElementTree as E
        import hashlib
        fixture=HERE.parents[1]/'tests/fixtures/presentatie-403.pptx'
        with zipfile.ZipFile(fixture) as z:parts={n:z.read(n) for n in z.namelist()}
        root=E.fromstring(parts['ppt/slides/slide1.xml']);ns='{http://schemas.openxmlformats.org/presentationml/2006/main}';tree=root.find('.//'+ns+'spTree');tree.remove(tree.findall(ns+'sp')[1]);parts['ppt/slides/slide1.xml']=E.tostring(root)
        with tempfile.TemporaryDirectory() as d:
            path=pathlib.Path(d)/'mutated.pptx'
            with zipfile.ZipFile(path,'w') as z:
                for n,b in parts.items():z.writestr(n,b)
            with self.assertRaises(AssertionError):validate_document(path,fixture,hashlib.sha256(path.read_bytes()).hexdigest(),'Een mooi woord')
if __name__=='__main__':unittest.main()
