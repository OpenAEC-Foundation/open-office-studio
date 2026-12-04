"""Pure clocks/callbacks and retained OCR. No Mac, capture, input or authority."""
from pathlib import Path
import copy, hashlib, json, os, runpy, tempfile, unittest
from unittest.mock import patch
from acquisition import acquire, original_target, NoExactCandidate, Budget

HERE=Path(__file__).resolve().parent
TARGET=runpy.run_path(str(HERE/'vendor/body-target.py'))['visible_body_target']

def ocr(stem): return json.loads((HERE/'fixtures'/('body-'+stem+'-47310611915.ocr.json')).read_bytes())
def identity():
    return dict(pid=1993,birth=1796378091.725944,executable='/own/app/exe',executableSha256='a'*64,
                bundleIdentifier='org.openaec.office-studio',version='2026.49.6',documentName='Mac496 Writer.docx')
def snapshot(now):
    return identity() | dict(active=True,trusted=True,posting=True,capture=True,ownRootVerified=True,documentOwned=True,onscreen=True,
        frontmostPid=1993,unsafeModifiers=[],at=now,treeComplete=True,windowId=32,
        windowTitle='Mac496 Writer.docx — Open Office Studio (Text)',window=dict(x=0,y=31,width=1024,height=677),screen=dict(x=0,y=0,width=1024,height=768),
        focus=1,nodes=[dict(index=0,parent=None,role='AXWindow',discriminatorsComplete=True),
        dict(index=1,parent=0,role='AXTextArea',description='Document input',title='Document input',identifier='',
             enabled=True,hidden=False,secure=False,subrole='',discriminatorsComplete=True,frame=dict(x=277,y=377,width=2,height=19))])
def legacy():
    return dict(applicationActive=True,frontmostPid=1993,screenCaptureAuthorized=True,
        ownedScreenWindows=[dict(pid=1993,id=32,bounds=dict(X=0,Y=31,Width=1024,Height=677))],
        mainDisplay=dict(bounds=dict(X=0,Y=0,Width=1024,Height=768)))

class Clock:
    def __init__(self):self.t=0.
    def mono(self):return self.t
    def wall(self):return 1800000000.+self.t
    def tick(self,n):self.t+=n

class Harness:
    def __init__(self,frames=None):
        self.clock=Clock();self.frames=frames or [ocr('024'),ocr('021')];self.captures=0;self.reads=0
        self.receipts=[];self.timeouts=[];self.input_events=[];self.change=lambda n,s:None
        self.ocr_seconds=2.2;self.work_until=self.clock.wall()+100
    def stage(self,timeout,seconds):
        self.timeouts.append(timeout)
        if timeout<=seconds:self.clock.tick(timeout);raise TimeoutError('Synthetic clipped read-only command')
        self.clock.tick(seconds)
    def inspect(self,timeout):
        self.stage(timeout,.1);self.reads+=1;s=snapshot(self.clock.wall());self.change(self.reads,s);return s
    def capture(self,budget,row):
        self.captures+=1;stamp=self.clock.wall();self.stage(budget.remaining(),.2);self.stage(budget.remaining(),self.ocr_seconds)
        raw=copy.deepcopy(self.frames[min(self.captures-1,len(self.frames)-1)])
        row.update(capturedUTCSeconds=stamp,imageSha256=raw['imageSha256'])
        return dict(ocr=raw,ocrSha256=hashlib.sha256(json.dumps(raw).encode()).hexdigest(),imageSha256=raw['imageSha256'],capturedUTCSeconds=stamp,imagePath='synthetic-replay-only')
    def run(self,**kwargs):
        return acquire(inspect=self.inspect,capture=self.capture,identity=identity(),context='writer',input_focus=kwargs.pop('input_focus',True),
                       text='Een mooi woord',target=TARGET,save=self.receipts.append,work_until=self.work_until,
                       monotonic=self.clock.mono,wall=self.clock.wall,**kwargs)

class Acquisition(unittest.TestCase):
    def test_original021_positive_and_original024_still_rejected(self):
        good,bad=ocr('021'),ocr('024')
        self.assertEqual(TARGET(good,legacy(),1993,good['imageSha256'],'Een mooi woord')['confidence'],1)
        with self.assertRaises(PermissionError):TARGET(bad,legacy(),1993,bad['imageSha256'],'Een mooi woord')
        with self.assertRaises(NoExactCandidate):original_target(bad,legacy(),1993,bad['imageSha256'],'Een mooi woord',TARGET)
    def test_retained_miss_then_fresh_mock_exact_zero_input(self):
        h=Harness();target,frame,_=h.run();self.assertEqual(h.captures,2);self.assertEqual(target['text'],'Een mooi woord')
        self.assertEqual(h.input_events,[]);r=h.receipts[0];self.assertTrue(r['noInputSent']);self.assertEqual(len(r['attempts']),2)
        self.assertEqual(r['attempts'][0]['status'],'ZERO_EXACT_CANDIDATE_REJECTED');self.assertEqual(r['status'],'EXACT_ORIGINAL_BODY_TARGET')
        self.assertLess(frame['capturedUTCSeconds'],h.clock.wall());self.assertLess(r['elapsedSeconds'],10)
    def test_initial_exact_uses_only_one_frame(self):
        h=Harness([ocr('021')]);h.run();self.assertEqual(h.captures,1);self.assertEqual(h.reads,2)
    def test_three_including_initial_maximum_not_four(self):
        h=Harness([ocr('024')])
        with self.assertRaisesRegex(PermissionError,'three'):h.run()
        self.assertEqual(h.captures,3);self.assertEqual(len(h.receipts[0]['attempts']),3);self.assertEqual(h.input_events,[])
    def test_third_exact_is_permitted_only_inside_same_total_budget(self):
        h=Harness([ocr('024'),ocr('024'),ocr('021')]);h.run();self.assertEqual(h.captures,3)
        self.assertAlmostEqual(h.receipts[0]['elapsedSeconds'],7.8);self.assertEqual(h.receipts[0]['maximumSeconds'],10)
    def test_absolute_ten_second_clock_does_not_reset(self):
        h=Harness([ocr('024')]);h.ocr_seconds=3.5
        with self.assertRaises(TimeoutError):h.run()
        self.assertAlmostEqual(h.clock.t,10);self.assertEqual(h.receipts[0]['absoluteMonotonicDeadline'],10)
        self.assertLess(h.timeouts[-1],3.5)
    def test_original_work_deadline_is_stricter_than_local_cap(self):
        h=Harness();h.work_until=h.clock.wall()+3
        with self.assertRaises(TimeoutError):h.run()
        self.assertAlmostEqual(h.clock.t,3,places=6);self.assertLess(h.timeouts[-1],1)
    def test_budget_remaining_clips_each_operation(self):
        h=Harness();h.run();self.assertTrue(all(a>b for a,b in zip(h.timeouts,h.timeouts[1:])))
        self.assertLessEqual(max(h.timeouts),10);self.assertEqual(len(h.timeouts),8)
    def test_identity_change_never_turns_into_candidate_miss(self):
        for field,new in [('pid',1994),('birth',1.),('executable','/foreign'),('executableSha256','b'*64),('windowTitle','other'),('windowId',99)]:
            h=Harness();h.change=lambda n,s,f=field,v=new:s.update({f:v}) if n==3 else None
            with self.subTest(field=field),self.assertRaises(PermissionError):h.run()
            self.assertEqual(h.captures,1)
    def test_focus_changed_after_capture_is_immediate_failure(self):
        h=Harness();h.change=lambda n,s:s.update(focus=0) if n==2 else None
        with self.assertRaises(PermissionError):h.run()
        self.assertEqual(h.captures,1)
    def test_other_initial_safe_focus_only_for_focus_only_acquisition(self):
        h=Harness([ocr('021')])
        def change(n,s):s['nodes'][1].update(role='AXButton',description='Home',title='Home')
        h.change=change;h.run(input_focus=False)
        h=Harness([ocr('021')]);h.change=change
        with self.assertRaisesRegex(PermissionError,'intended'):h.run()
        self.assertEqual(h.captures,0)
    def test_safe_initial_focus_must_still_remain_same_across_attempts(self):
        h=Harness();h.change=lambda n,s:s['nodes'][1].update(role='AXButton',title='Home',description='Home') if n>=3 else None
        with self.assertRaisesRegex(PermissionError,'focus'):h.run(input_focus=False)
        self.assertEqual(h.captures,1)
    def test_modal_and_geometry_changes_stop_even_if_ocr_would_miss(self):
        for field in ['modal','window','screen','focusframe']:
            h=Harness()
            def change(n,s):
                if n!=2:return
                if field=='modal':s['nodes'][1]['modal']=True
                if field=='window':s['window']['width']=1000
                if field=='screen':s['screen']['width']=1100
                if field=='focusframe':s['nodes'][1]['frame']['x']+=1
            h.change=change
            with self.subTest(field=field),self.assertRaises(PermissionError):h.run()
            self.assertEqual(h.captures,1)
    def test_unavailable_capability_incomplete_tree_stale_ax_stop_before_capture(self):
        for field in ['capture','posting','trusted','treeComplete','documentOwned','ownRootVerified','active','onscreen','at']:
            h=Harness();h.change=lambda n,s:s.update({field:False if field!='at' else h.clock.wall()-2.01})
            with self.subTest(field=field),self.assertRaises(PermissionError):h.run()
            self.assertEqual(h.captures,0)
    def test_corrupt_hash_mode_size_or_box_never_retries(self):
        for fault in ['hash','mode','dimensions','box','confidence','texttype']:
            bad=ocr('024')
            if fault=='hash':bad['imageSha256']='invalid'
            if fault=='mode':bad['imageModified']=True
            if fault=='dimensions':bad['width']=100
            if fault=='box':bad['observations'][0]['normalizedBottomLeft']['width']=-1
            if fault=='confidence':bad['observations'][0]['confidence']=float('nan')
            if fault=='texttype':bad['observations'][0]['text']=None
            h=Harness([bad,ocr('021')])
            with self.subTest(fault=fault),self.assertRaises(PermissionError):h.run()
            self.assertEqual(h.captures,1)
    def test_ocr_expected_hash_mismatch_never_retries(self):
        h=Harness();original=h.capture
        def capture(budget,row):r=original(budget,row);r['imageSha256']='e'*64;return r
        h.capture=capture
        with self.assertRaisesRegex(PermissionError,'hash'):h.run()
        self.assertEqual(h.captures,1)
    def test_exact_low_confidence_is_not_replaced(self):
        bad=ocr('021');next(n for n in bad['observations'] if n['text']=='Een mooi woord')['confidence']=.79
        h=Harness([bad,ocr('021')])
        with self.assertRaisesRegex(PermissionError,'low confidence'):h.run()
        self.assertEqual(h.captures,1)
    def test_duplicate_exact_and_conflicting_known_body_state_are_hard_failures(self):
        for fault in ['duplicate','conflict']:
            bad=ocr('021');other=copy.deepcopy(next(n for n in bad['observations'] if n['text']=='Een mooi woord'))
            if fault=='conflict':other['text']='Een mooi woor'
            bad['observations'].append(other);h=Harness([bad,ocr('021')])
            with self.subTest(fault=fault),self.assertRaisesRegex(PermissionError,'Ambiguous|Conflicting'):h.run()
            self.assertEqual(h.captures,1)
    def test_conflicting_known_state_with_zero_expected_candidates_still_stops(self):
        bad=ocr('024');next(n for n in bad['observations'] if n['text']=='Een mopi woord')['text']='Een mooi woor'
        h=Harness([bad,ocr('021')])
        with self.assertRaisesRegex(PermissionError,'Conflicting'):h.run()
        self.assertEqual(h.captures,1)
    def test_ambiguous_second_exact_even_low_confidence_stops(self):
        bad=ocr('021');other=copy.deepcopy(next(n for n in bad['observations'] if n['text']=='Een mooi woord'));other['confidence']=.1;bad['observations'].append(other)
        h=Harness([bad,ocr('021')])
        with self.assertRaisesRegex(PermissionError,'Ambiguous'):h.run()
        self.assertEqual(h.captures,1)
    def test_unreadable_ax_error_is_never_caught_as_ocr_miss(self):
        h=Harness();h.change=lambda n,s:s['nodes'][1].update(parent=1)
        with self.assertRaises(ValueError):h.run()
        self.assertEqual(h.captures,0)
    def test_stale_capture_is_not_timestamped_as_ocr_completion(self):
        h=Harness([ocr('021')]);original=h.capture
        def capture(budget,row):r=original(budget,row);r['capturedUTCSeconds']-=11;return r
        h.capture=capture
        with self.assertRaisesRegex(PermissionError,'time'):h.run()
        self.assertEqual(h.captures,1)
    def test_failed_or_wrong_mode_capture_is_not_retried(self):
        for error in [OSError('read failed'),ValueError('bad OCR JSON'),TimeoutError('command timeout')]:
            h=Harness()
            def capture(budget,row):raise error
            h.capture=capture
            with self.subTest(error=type(error).__name__),self.assertRaises(type(error)):h.run()
            self.assertEqual(h.receipts[0]['status'],'BLOCKED');self.assertEqual(len(h.receipts[0]['attempts']),1)
    def test_driver_wiring_keeps_capture_time_and_clips_real_command_roles(self):
        # Entirely synthetic command adapter. No subprocess, image capture or Mac.
        from native import Session
        h=Harness([ocr('021')]);calls=[]
        class FakeCommands:
            def run(self,args,*,env,timeout):
                calls.append((str(args[0]),timeout))
                if str(args[0])=='/usr/sbin/screencapture':
                    h.stage(timeout,.2);Path(args[-1]).write_bytes(b'SYNTHETIC TEST BYTES, NOT A NATIVE IMAGE')
                else:
                    h.stage(timeout,2.2);raw=ocr('021');raw['imageSha256']=hashlib.sha256(Path(args[1]).read_bytes()).hexdigest()
                    Path(args[2]).write_text(json.dumps(raw),encoding='utf-8')
        with tempfile.TemporaryDirectory() as temp:
            s=Session.__new__(Session);s.acquisition_number=0;s.number=0;s.proof=Path(temp);s.env={};s.ocr='synthetic-ocr'
            s.pid=1993;s.birth=identity()['birth'];s.exe=identity()['executable'];s.identity={'executableSha256':'a'*64}
            s.document=Path('/own/Mac496 Writer.docx');s.kind='writer';s.commands=FakeCommands();s.inspect=h.inspect;s.target=TARGET
            def fixed_clocks(**kwargs):return acquire(**kwargs,monotonic=h.clock.mono,wall=h.clock.wall)
            with patch('native.acquire',side_effect=fixed_clocks),patch('native.time.time',side_effect=h.clock.wall),patch.dict(os.environ,{'OOS_WORK_UNTIL':str(h.work_until)}):
                proof=s.body('Een mooi woord',input_focus=True)
            receipt=json.loads((s.proof/'acquisitions/001.json').read_bytes())
            self.assertEqual(receipt['status'],'EXACT_ORIGINAL_BODY_TARGET');self.assertEqual(len(calls),2)
            self.assertEqual(proof['at'],receipt['attempts'][0]['capturedUTCSeconds'])
            self.assertLess(proof['at'],receipt['attempts'][0]['ocrCompletedUTCSeconds'])
            self.assertAlmostEqual(receipt['attempts'][0]['ocrElapsedSeconds'],2.2,places=6)
            self.assertLess(calls[1][1],calls[0][1]);self.assertEqual(h.input_events,[])

if __name__=='__main__':unittest.main()
