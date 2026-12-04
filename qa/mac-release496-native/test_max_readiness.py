"""Pure orchestration and synthetic native receipts; no Swift/native PASS."""
import copy,json,unittest
from pathlib import Path
from max_readiness import maximize_once

HERE=Path(__file__).resolve().parent
IDENTITY={'pid':1965,'birth':100.,'executable':'/own/app/exe','executableSha256':'a'*64,
          'document':'/own/documents/Mac496 Writer.docx','windowTitle':'Mac496 Writer.docx — Open Office Studio (Text)',
          'windowId':34,'window':{'x':-208,'y':31,'width':1440,'height':950},'screen':{'x':0,'y':0,'width':1024,'height':768}}

class Harness:
    def __init__(self,modes=None):
        self.t=0.;self.start=1800000000.;self.end=self.start+45;self.work=self.end+100;self.calls=[];self.press_calls=0
        self.modes=modes or ['readmiss','success'];self.receipts=[];self.mutate=lambda r:None;self.delay=.5
    def wall(self):return self.start+self.t
    def mono(self):return self.t
    def state(self,attempt):
        return {'identity':copy.deepcopy(IDENTITY),'attempt':attempt,'launchStartedUTCSeconds':self.start,'launchDeadlineUTCSeconds':self.end,
                'phase':'maximize.pre.observe','markerExistsBefore':False,'markerCreated':False,'markerPresent':False,
                'inputNotReached':True,'actionNotReached':True,'axPressCalled':False,'axPressResult':None,'ledgerDurable':True,'event':'failure'}
    def step(self,attempt,timeout):
        self.calls.append((attempt,timeout))
        if timeout<=self.delay:self.t+=timeout;raise TimeoutError('Synthetic clipped native read')
        self.t+=self.delay;mode=self.modes[min(attempt-1,len(self.modes)-1)];state=self.state(attempt)
        failure={'rawValue':-25204,'name':'cannotComplete','readUnavailable':True,'attribute':'AXSubrole',
                 'phase':'maximize.pre.observe','nodeIndex':4,'path':[0,2],'role':'AXWebArea','successWithoutValue':False}
        state['axReadFailure']=failure
        result={'status':'blocked','functionalPass':False,'maxReadiness':state,'axReadFailure':failure}
        code=3
        if mode=='success':
            self.press_calls+=1;state.update(phase='maximize.post.observe',markerCreated=True,markerPresent=True,inputNotReached=False,actionNotReached=False,axPressCalled=True,axPressResult=0)
            result.update(status='maximize-attempted');result.pop('axReadFailure');state.pop('axReadFailure');code=0
        if mode=='postmarker':state.update(phase='maximize.finalChecks',markerCreated=True,markerPresent=True);failure['phase']=state['phase']
        if mode=='pressfailed':
            self.press_calls+=1;state.update(phase='maximize.press',markerCreated=True,markerPresent=True,inputNotReached=False,actionNotReached=False,axPressCalled=True,axPressResult=-25204)
            result.pop('axReadFailure');state.pop('axReadFailure')
        if mode=='pressunknown':state.update(phase='maximize.press',markerCreated=True,markerPresent=True,inputNotReached=False,actionNotReached=False,axPressCalled=None)
        if mode=='duplicatemarker':state.update(markerExistsBefore=True,markerPresent=True)
        self.mutate(result)
        return code,result
    def run(self):
        return maximize_once(step=self.step,save=self.receipts.append,identity=IDENTITY,launch_started=self.start,launch_deadline=self.end,
            launch_monotonic_deadline=self.end-self.start,work_until=self.work,wall=self.wall,monotonic=self.mono)

class Readiness(unittest.TestCase):
    def test_typed_pre_marker_miss_then_fresh_complete_one_press_only(self):
        h=Harness();r=h.run();self.assertEqual(h.press_calls,1);self.assertEqual(len(h.calls),2)
        self.assertEqual(h.receipts[0]['attempts'][0]['verdict'],'UNKNOWN_AX_READ_NO_INPUT_NEW_PREPARATION_ONLY')
        self.assertFalse(r['maxReadiness']['inputNotReached']);self.assertLess(h.calls[1][1],h.calls[0][1])
    def test_original_untyped_failure_is_insufficient_not_backfilled(self):
        old=json.loads((HERE/'fixtures/untyped-ax-failure-47316537343.json').read_bytes())['value'];h=Harness()
        h.mutate=lambda r:(r.clear(),r.update(old))
        with self.assertRaises(PermissionError):h.run()
        self.assertEqual(len(h.calls),1);self.assertEqual(h.press_calls,0);self.assertNotIn('axReadFailure',old)
    def test_three_full_preparations_total_not_three_retries(self):
        h=Harness(['readmiss'])
        with self.assertRaisesRegex(PermissionError,'Three'):h.run()
        self.assertEqual([a for a,_ in h.calls],[1,2,3]);self.assertEqual(h.press_calls,0)
    def test_third_complete_success_can_press_once(self):
        h=Harness(['readmiss','readmiss','success']);h.run();self.assertEqual(h.press_calls,1);self.assertEqual(len(h.calls),3)
    def test_no_new45_second_timer_when_maximize_is_called_late(self):
        h=Harness();h.t=44.75
        with self.assertRaises(TimeoutError):h.run()
        self.assertEqual(len(h.calls),1);self.assertAlmostEqual(h.calls[0][1],.25);self.assertEqual(h.press_calls,0)
    def test_expired_launch_never_calls_native_helper(self):
        h=Harness();h.t=45
        with self.assertRaises(TimeoutError):h.run()
        self.assertEqual(h.calls,[])
    def test_workclock_remains_stricter_and_no_budget_extension(self):
        h=Harness();h.end=h.start+1;h.work=h.end
        with self.assertRaises(TimeoutError):h.run()
        self.assertEqual(len(h.calls),2);self.assertEqual(h.press_calls,0)
        h=Harness();h.end=h.start+45.01
        with self.assertRaises(PermissionError):h.run()
        self.assertEqual(h.calls,[])
    def test_non_ax_errors_and_malformed_results_stop(self):
        for change in [lambda r:r.pop('axReadFailure'),lambda r:r.update(status='invalid-helper-output'),lambda r:r.update(maxReadiness=[]),lambda r:r['maxReadiness'].update(ledgerDurable=False)]:
            h=Harness();h.mutate=change
            with self.subTest(change=change),self.assertRaises(PermissionError):h.run()
            self.assertEqual(len(h.calls),1);self.assertEqual(h.press_calls,0)
    def test_only_exact_cannot_complete_read_code_is_eligible(self):
        for key,value in [('rawValue',-25211),('rawValue',-25205),('rawValue',-25202),('rawValue',0),('rawValue',True),('name','other'),('readUnavailable',False),('successWithoutValue',True),('attribute',''),('attribute',[])]:
            h=Harness();h.mutate=lambda r,k=key,v=value:r['axReadFailure'].update({k:v})
            with self.subTest(field=key,value=value),self.assertRaises(PermissionError):h.run()
            self.assertEqual(len(h.calls),1)
    def test_missing_node_path_or_error_join_stops(self):
        for key,value in [('nodeIndex',None),('nodeIndex',-1),('nodeIndex',True),('path',None),('path',[-1])]:
            h=Harness();h.mutate=lambda r,k=key,v=value:r['axReadFailure'].update({k:v})
            with self.subTest(field=key),self.assertRaises(PermissionError):h.run()
            self.assertEqual(len(h.calls),1)
        h=Harness();h.mutate=lambda r:r['maxReadiness'].update(axReadFailure={})
        with self.assertRaises(PermissionError):h.run()
        self.assertEqual(len(h.calls),1)
    def test_known_modal_role_cannot_be_hidden_by_later_unreadable_attribute(self):
        for role in ['AXDialog','AXSheet']:
            h=Harness();h.mutate=lambda r:r['axReadFailure'].update(role=role)
            with self.subTest(role=role),self.assertRaisesRegex(PermissionError,'Known modal'):h.run()
            self.assertEqual(len(h.calls),1);self.assertEqual(h.press_calls,0)
    def test_native_known_modal_discriminators_stop_before_later_attributes_or_siblings(self):
        # Source-only ordering assertion; not a Swift/AX execution claim.
        swift=(HERE/'input/NativeInput.swift').read_text(encoding='utf-8')
        modal=swift[swift.index('static func isModal('):swift.index('static func element(')]
        for guard,next_read in [('rejectKnownMaxModal(context,role:role)','let sub ='),('rejectKnownMaxModal(context,subrole:sub)','let id ='),('rejectKnownMaxModal(context,identifier:id)','let declared =')]:
            self.assertLess(modal.index(guard),modal.index(next_read))
        observe=swift[swift.index('static func observe('):swift.index('static func guardedPlan(')]
        self.assertLess(observe.index('rejectKnownMaxModal(context,role:observedRole)'),observe.index('let observedSubrole'))
        self.assertLess(observe.index('rejectKnownMaxModal(context,subrole:observedSubrole)'),observe.index('let title:String'))
        self.assertLess(observe.index('rejectKnownMaxModal(context,identifier:observedIdentifier)'),observe.index('let declaredModal'))
        self.assertLess(observe.index('rejectKnownMaxModal(context,declared:declaredModal)'),observe.index('AXUIElementCopyAttributeValue(e, kAXChildrenAttribute'))
        self.assertIn('if context.phase.hasPrefix("maximize.")',swift)
    def test_impostor_pid_root_document_window_and_geometry_stop(self):
        for field in ['pid','birth','executable','executableSha256','document','windowTitle','windowId','window','screen']:
            h=Harness();h.mutate=lambda r,f=field:r['maxReadiness']['identity'].update({f:'different'})
            with self.subTest(field=field),self.assertRaises(PermissionError):h.run()
            self.assertEqual(len(h.calls),1);self.assertEqual(h.press_calls,0)
    def test_capability_focus_modal_and_non_ax_guards_cannot_hide_behind_read_error(self):
        for reason in ['privacy','focus','modal','PID','root','source','geometry','bad tree']:
            h=Harness();h.mutate=lambda r:r['maxReadiness'].update(readinessGuardFailure=reason)
            with self.subTest(reason=reason),self.assertRaises(PermissionError):h.run()
            self.assertEqual(len(h.calls),1)
    def test_every_post_marker_or_possible_press_error_is_terminal(self):
        for mode,presses in [('postmarker',0),('pressfailed',1),('pressunknown',0),('duplicatemarker',0)]:
            h=Harness([mode,'success'])
            with self.subTest(mode=mode),self.assertRaises(PermissionError):h.run()
            self.assertEqual(len(h.calls),1);self.assertEqual(h.press_calls,presses)
    def test_inconsistent_marker_or_action_flags_are_not_eligible(self):
        for key,value in [('markerCreated',True),('markerPresent',True),('markerExistsBefore',True),('inputNotReached',False),('actionNotReached',False),('axPressCalled',None),('axPressResult',0)]:
            h=Harness();h.mutate=lambda r,k=key,v=value:r['maxReadiness'].update({k:v})
            with self.subTest(field=key),self.assertRaises(PermissionError):h.run()
            self.assertEqual(len(h.calls),1)
    def test_unscoped_or_post_action_read_failure_never_retries(self):
        for phase in ['unscoped','observe','maximize.marker','maximize.finalChecks','maximize.post.observe']:
            h=Harness()
            def mutate(r):r['maxReadiness']['phase']=phase;r['axReadFailure']['phase']=phase
            h.mutate=mutate
            with self.subTest(phase=phase),self.assertRaises(PermissionError):h.run()
            self.assertEqual(len(h.calls),1)
    def test_late_completed_success_is_not_late_acceptance_or_retry(self):
        h=Harness(['success']);original=h.step
        def late(attempt,timeout):r=original(attempt,timeout);h.t=46;return r
        h.step=late
        with self.assertRaises(TimeoutError):h.run()
        self.assertEqual(h.press_calls,1);self.assertEqual(len(h.calls),1);self.assertEqual(h.receipts[0]['status'],'BLOCKED')
    def test_source_has_one_press_no_old_blind_operation_and_preserves_optional_semantics(self):
        main=(HERE/'main.swift').read_text(encoding='utf-8');swift=(HERE/'input/NativeInput.swift').read_text(encoding='utf-8')
        self.assertEqual(main.count('AXUIElementPerformAction(target,'),1)
        self.assertLess(main.index('write(to:ledger.marker,options:.withoutOverwriting)'),main.index('AXUIElementPerformAction(target,'))
        self.assertIn('case "maximize-prepared-step"',main);self.assertNotIn('case "maximize-once"',main)
        self.assertIn('!preparationAlreadyPresent,"Existing Maximize preparation number"',main)
        self.assertIn('canonical(directory.path).path==directory.path',main)
        self.assertIn('if !required && (error == .attributeUnsupported || error == .noValue) { return nil }',swift)
        self.assertIn('throw C1AXReadFailure(error:error,attribute:name,context:context)',swift)
        self.assertIn('AXUIElementSetMessagingTimeout(e, 0.05)',swift)

if __name__=='__main__':unittest.main()
