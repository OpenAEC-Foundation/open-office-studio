"""Pure V2 models + unmodified historical data. No synthetic receipt is native proof."""
import copy,hashlib,json,os,sys,tempfile,unittest
from pathlib import Path
from acquisition import binding,original_target,NoExactCandidate
from focus_contract import V1,V2,comparison
from test_acquisition import HERE,Harness,ocr,snapshot,identity,TARGET
from input import policy
from unittest.mock import patch
with patch.dict(sys.modules,{'policy':policy}):
    from input.test_policy import fixture as planner_fixture
from input.policy import plan

def historical(stem):return json.loads((HERE/'fixtures'/('focus-'+stem+'-47336285111.json')).read_bytes())
def ident(o):
    return {k:o[k] for k in ['pid','birth','executable','executableSha256','bundleIdentifier','version']} | {'documentName':'Mac496 Writer.docx'}
def model_receipt(o,pid=6001):
    """Explicit fabricated API results for a PURE test, never a runtime receipt."""
    now=o['at']
    def stage(name,start,end):return dict(phase='inspect.v2.'+name+'-focus',startedUTCSeconds=now+start,completedUTCSeconds=now+end,rawValue=0,typeValid=True)
    o['nativeFocusReadReceipt']=dict(contract=V2,status='NATIVE_FINAL_FOCUS_CONFIRMED',helperPid=pid,ownerPid=o['pid'],ownerBirth=o['birth'],noInputSent=True,
        treeComplete=True,focusIndex=o['focus'],nativeCFEqual=True,initialRead=stage('initial',-.4,-.3),finalRead=stage('final',-.02,-.01),deadlineUTCSeconds=now+.2,
        testOnlyModelledReceipt=True)
    return o
def key(o,version=V2,input_focus=True,context='writer'):
    b=binding(o,ident(o),'writer',input_focus,o['at']);return comparison(o,b,version,context=context,input_focus=input_focus)

class FocusContracts(unittest.TestCase):
    def test_explicit_allocation_version_unknown_rejected_missing_keeps_v1(self):
        from test_contract import authority
        from contract import validate_request
        a,env,root,now=authority();self.assertEqual(a['passiveFocusContract'],V2)
        for value in [None,True,'unknown']:
            bad=copy.deepcopy(a);bad['passiveFocusContract']=value
            with self.subTest(value=value),self.assertRaises(ValueError):validate_request(bad,env,root,now=now,verify_git=False)
        del a['passiveFocusContract'];validate_request(a,env,root,now=now,verify_git=False)
    def test_historical_pair_stays_v1_fail_and_v2_missing_receipt_is_not_proof(self):
        a,b=historical('041'),historical('043')
        self.assertNotEqual(key(a,V1)[0],key(b,V1)[0])
        for o in [a,b]:
            with self.assertRaisesRegex(PermissionError,'Missing V2'):key(o)
        # Caller cannot turn that old zero-exact OCR into a target via a mode.
        raw=json.loads((HERE/'fixtures/body-042-47336285111.ocr.json').read_bytes());w=b['window'];s=b['screen']
        legacy=dict(applicationActive=True,frontmostPid=b['pid'],screenCaptureAuthorized=True,
            ownedScreenWindows=[dict(pid=b['pid'],bounds=dict(X=w['x'],Y=w['y'],Width=w['width'],Height=w['height']))],
            mainDisplay=dict(bounds=dict(X=s['x'],Y=s['y'],Width=s['width'],Height=s['height'])))
        with self.assertRaises(NoExactCandidate):original_target(raw,legacy,b['pid'],raw['imageSha256'],'Een mooi woor',TARGET,
            diagnostics=[],provenance=dict(ocrSha256=hashlib.sha256((HERE/'fixtures/body-042-47336285111.ocr.json').read_bytes()).hexdigest(),capturedUTCSeconds=b['at']-.1))

    def test_model_only_ordinal_comparability_preserves_all_original_rows(self):
        a,b=model_receipt(historical('041')),model_receipt(historical('043'),6002);before=copy.deepcopy([a,b])
        ka,da=key(a);kb,db=key(b);self.assertEqual(ka,kb)
        self.assertEqual((da['rawLeafOrdinal'],db['rawLeafOrdinal']),(15,14));self.assertEqual([a,b],before)
        for d in [da,db]:self.assertFalse(d['actionAuthority']);self.assertFalse(d['persistentNativeObjectIdentityProven'])
        self.assertEqual([n['index'] for n in ka['focusChain'][1:]],[4,3,2,1,0])

    def test_bad_current_focus_index_and_complete_tree_indices_are_hard(self):
        for value in [None,-1,9999,True,14]:
            o=model_receipt(historical('041'));o['focus']=value
            with self.subTest(value=value),self.assertRaises((PermissionError,ValueError)):key(o)
        o=model_receipt(historical('041'));o['nodes'][15]['index']=14
        with self.assertRaises(PermissionError):key(o)

    def test_duplicate_or_impostor_current_input_never_gets_label_fallback(self):
        for fault in ['duplicate','wrongrole','wrongfocus','wronglabel']:
            o=model_receipt(historical('041'));f=o['nodes'][o['focus']]
            if fault=='duplicate':n=copy.deepcopy(f);n['index']=len(o['nodes']);o['nodes'].append(n)
            if fault=='wrongrole':f['role']='AXTextField'
            if fault=='wrongfocus':o['focus']=0
            if fault=='wronglabel':f.update(title='Other',description='Other')
            with self.subTest(fault=fault),self.assertRaises(PermissionError):key(o)

    def test_leaf_fields_and_caret_remain_in_hard_key(self):
        a=model_receipt(historical('041'));baseline=key(a)[0]
        for field,value in [('identifier','new'),('subrole','Other'),('title',''),('description',''),('frame',dict(x=323,y=377,width=2,height=19))]:
            o=copy.deepcopy(a);o['nodes'][15][field]=value
            with self.subTest(field=field):self.assertNotEqual(baseline,key(o)[0])
        for field,value in [('hidden',True),('secure',True),('enabled',False),('role','AXButton')]:
            o=copy.deepcopy(a);o['nodes'][15][field]=value
            with self.subTest(field=field),self.assertRaises(PermissionError):key(o)

    def test_parent_and_ancestor_indices_never_normalized(self):
        a=model_receipt(historical('041'));baseline=key(a)[0]
        for leaf_parent in [3,0]:
            o=copy.deepcopy(a);o['nodes'][15]['parent']=leaf_parent
            with self.subTest(leaf_parent=leaf_parent):self.assertNotEqual(baseline,key(o)[0])
        o=copy.deepcopy(a);o['nodes'][4]['identifier']='new-ancestor';self.assertNotEqual(baseline,key(o)[0])
        # Change a valid ancestry ordinal by inserting a separate own group.
        o=copy.deepcopy(a);n=copy.deepcopy(o['nodes'][4]);n.update(index=len(o['nodes']));o['nodes'].append(n);o['nodes'][15]['parent']=n['index']
        self.assertNotEqual(baseline,key(o)[0])

    def test_missing_nonfinite_nonpositive_leaf_or_ancestor_frames_stop(self):
        for index in [15,4,0]:
            for value in [None,dict(x=0,y=0,width=0,height=1),dict(x=float('nan'),y=0,width=1,height=1)]:
                o=model_receipt(historical('041'));o['nodes'][index]['frame']=value
                with self.subTest(index=index,value=value),self.assertRaises(PermissionError):key(o)

    def test_final_receipt_false_unknown_type_mismatch_owner_or_missing_stops(self):
        for field,value in [('nativeCFEqual',False),('nativeCFEqual',None),('treeComplete',False),('focusIndex',14),('focusIndex',True),('contract',V1),
                            ('helperPid',True),('ownerPid',999),('ownerBirth',1),('status','STARTED'),('noInputSent',False)]:
            o=model_receipt(historical('041'));o['nativeFocusReadReceipt'][field]=value
            with self.subTest(field=field,value=value),self.assertRaises(PermissionError):key(o)
        for stage in ['initialRead','finalRead']:
            for field,value in [('rawValue',-25204),('rawValue',True),('typeValid',False),('typeValid',None),('phase','other')]:
                o=model_receipt(historical('041'));o['nativeFocusReadReceipt'][stage][field]=value
                with self.subTest(stage=stage,field=field),self.assertRaises(PermissionError):key(o)
            o=model_receipt(historical('041'));del o['nativeFocusReadReceipt'][stage]
            with self.assertRaises(PermissionError):key(o)

    def test_receipt_stale_reversed_future_or_exhausted_clock_stops(self):
        for fault in ['stale','reverse','future','deadline','nan']:
            o=model_receipt(historical('041'));r=o['nativeFocusReadReceipt']
            if fault=='stale':r['finalRead'].update(startedUTCSeconds=o['at']-4,completedUTCSeconds=o['at']-3)
            if fault=='reverse':r['finalRead']['startedUTCSeconds']=o['at']+.1
            if fault=='future':r['finalRead']['completedUTCSeconds']=o['at']+.1
            if fault=='deadline':r['deadlineUTCSeconds']=o['at']
            if fault=='nan':r['finalRead']['completedUTCSeconds']=float('nan')
            with self.subTest(fault=fault),self.assertRaises(PermissionError):key(o)

    def test_v2_scope_and_unknown_version_never_fallback(self):
        o=model_receipt(historical('041'))
        with self.assertRaises(PermissionError):key(o,input_focus=False)
        with self.assertRaises(PermissionError):key(o,context='presentation')
        with self.assertRaises(PermissionError):key(o,version='unknown')
        self.assertEqual(key(o,V1)[0]['focusChain'][0]['index'],15)

    def test_other_identity_geometry_modal_corruption_or_focus_guards_still_stop(self):
        for field,value in [('pid',999),('birth',1),('executable','foreign'),('executableSha256','bad'),('windowId',0),('treeComplete',False),('capture',False),('frontmostPid',1)]:
            o=model_receipt(historical('041'));ident0=ident(o);o[field]=value
            with self.subTest(field=field),self.assertRaises(PermissionError):
                comparison(o,binding(o,ident0,'writer',True,o['at']),V2,context='writer',input_focus=True)
        o=model_receipt(historical('041'));o['nodes'][-1]['modal']=True
        with self.assertRaises(PermissionError):key(o)
        o=model_receipt(historical('041'));o['nodes'][4]['parent']=15
        with self.assertRaises(ValueError):key(o)

    def test_old_ordinal_injected_does_not_route_fresh_planner(self):
        r,o=planner_fixture(action='undo');old=o['nodes'][1];o['nodes']=[o['nodes'][0],dict(old,index=1,role='AXGroup',description='',title=''),dict(old,index=2)];o['focus']=2
        r['passiveFocusOrdinal']=1;r['proof']['targetIndex']=1
        result=plan(r,o,now=1000);self.assertEqual(result['targetIndex'],2)

    def test_pure_acquisition_ordinal_difference_still_requires_new_receipts(self):
        h=Harness([ocr('021')])
        def change(n,o):
            o['nodes'][0]['frame']=o['window'].copy()
            if n==2:
                old=o['nodes'][1];o['nodes']=[o['nodes'][0],dict(old,index=1,role='AXGroup',description='',title=''),dict(old,index=2)];o['focus']=2
            model_receipt(o,6000+n)
        h.change=change;h.run(contract_version=V2)
        row=h.receipts[0]['attempts'][0];self.assertEqual(row['beforeFocusOrdinalDiagnostic']['rawLeafOrdinal'],1);self.assertEqual(row['afterFocusOrdinalDiagnostic']['rawLeafOrdinal'],2)
        self.assertEqual(h.input_events,[])

    def test_v2_same_three_capture_ten_second_and_work_budget_no_extension(self):
        for seconds,work,expected in [(2.2,100,PermissionError),(3.5,100,TimeoutError),(2.2,3,TimeoutError)]:
            h=Harness([ocr('024')]);h.ocr_seconds=seconds;h.work_until=h.clock.wall()+work
            def change(n,o):o['nodes'][0]['frame']=o['window'].copy();model_receipt(o,6000+n)
            h.change=change
            with self.subTest(seconds=seconds,work=work),self.assertRaises(expected):h.run(contract_version=V2)
            self.assertLessEqual(h.captures,3);self.assertLessEqual(h.clock.t,min(10,work)+.00001);self.assertEqual(h.input_events,[])

    def test_body_wiring_focus_only_v1_focused_v2_and_no_ordinal_action_proof(self):
        from native import Session
        with tempfile.TemporaryDirectory() as temp:
            calls=[];s=Session.__new__(Session);s.acquisition_number=0;s.a={'passiveFocusContract':V2};s.proof=Path(temp)
            s.pid=1993;s.birth=identity()['birth'];s.exe=identity()['executable'];s.identity={'executableSha256':'a'*64}
            s.document=Path('/own/Mac496 Writer.docx');s.kind='writer';s.target=TARGET
            def inspect(timeout=30,**kwargs):calls.append(kwargs);return snapshot(1800000000.)
            s.inspect=inspect
            def fake_acquire(**kwargs):
                o=kwargs['inspect'](1);calls.append({'contract':kwargs['contract_version']})
                stem=str(s.proof/str(len(calls)))
                return dict(source='Vision OCR on untouched no-shadow native capture',confidence=1,point=dict(x=400,y=400)),dict(imageSha256='a'*64,stem=stem,capturedUTCSeconds=1800000000.,imagePath=stem+'.png',ocrPath=stem+'.json'),o
            with patch('native.acquire',side_effect=fake_acquire),patch.dict(os.environ,{'OOS_WORK_UNTIL':'1800000100'}):
                for focus in [False,True]:
                    result=s.body('Een mooi woord',input_focus=focus)
                    self.assertNotIn('targetIndex',result);self.assertNotIn('focus',result);self.assertNotIn('rawLeafOrdinal',result)
            self.assertEqual(calls,[{},{'contract':V1},{'passive_contract':V2},{'contract':V2}])

    def test_cannot_infer_cross_process_native_identity_from_matching_attributes(self):
        a=model_receipt(historical('041'));_,d=key(a)
        self.assertFalse(d['persistentNativeObjectIdentityProven'])
        # A hypothetical replacement with indistinguishable fields is NOT
        # detectable with this schema; no synthetic rejection/PASS is invented.

    def test_swift_final_read_and_perdown_source_contract_not_runtime_compile(self):
        swift=(HERE/'input/NativeInput.swift').read_text(encoding='utf-8');main=(HERE/'main.swift').read_text(encoding='utf-8')
        for code in ['AXUIElementCopyAttributeValue(app,kAXFocusedUIElementAttribute as CFString,&value)',
                     'if outcome != .success {throw C1AXReadFailure','guard let focus else',
                     'let same=CFEqual(focus,finalFocus)','Date()<deadline','Float(min(0.05,remaining))',
                     'CFEqual(focus, live.focus)','try stillOwned(request, live, preserveFocus: !clicking)']:
            self.assertIn(code,swift)
        self.assertIn('operation=="inspect"',main);self.assertIn('result["nativeFocusReadReceipt"]=receipt',main)

if __name__=='__main__':unittest.main()
