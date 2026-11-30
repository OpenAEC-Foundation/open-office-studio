"""Pure supervisor clock/ownership negatives; no process, signal or host started."""
import importlib.util
import os
from pathlib import Path
import unittest
from unittest.mock import patch
spec=importlib.util.spec_from_file_location("scoped_supervisor",Path(__file__).with_name("supervisor.py"))
supervisor=importlib.util.module_from_spec(spec);spec.loader.exec_module(supervisor)
class SupervisorContracts(unittest.TestCase):
    def clock(self):
        return dict(schema="chord380-absolute-budget-v2",profile="joint20",startedAtMs=1000,
                    workStopAtMs=1021000,cleanupStopAtMs=1141000,uploadStopAtMs=1201000,
                    phaseCapsMs=dict(setup=360000,build=240000,consumers=360000,audit=60000),runId="r",attempt="1")
    def test_fixed_clock_and_remaining_do_not_reset(self):
        with patch.dict(os.environ,{"GITHUB_RUN_ID":"r","GITHUB_RUN_ATTEMPT":"1"}):
            c=supervisor.validate_clock(self.clock());self.assertEqual(supervisor.remaining(c,"workStopAtMs",1001000),20000)
            with self.assertRaises(TimeoutError):supervisor.remaining(c,"workStopAtMs",c["workStopAtMs"])
    def test_tampered_caps_and_attempt_are_rejected(self):
        with patch.dict(os.environ,{"GITHUB_RUN_ID":"r","GITHUB_RUN_ATTEMPT":"1"}):
            c=self.clock();c["phaseCapsMs"]["build"]+=1
            with self.assertRaises(ValueError):supervisor.validate_clock(c)
            c=self.clock();c["attempt"]="2"
            with self.assertRaises(ValueError):supervisor.validate_clock(c)
    def test_phase_caps_use_remainder_and_do_not_reset(self):
        c=self.clock();phases={}
        self.assertEqual(supervisor.phase_deadline(c,phases,"setup",c["startedAtMs"]+1000),c["startedAtMs"]+360000)
        first=supervisor.phase_deadline(c,phases,"build",c["startedAtMs"]+300000)
        self.assertEqual(first,c["startedAtMs"]+540000)
        self.assertEqual(supervisor.phase_deadline(c,phases,"build",c["startedAtMs"]+400000),first)
        self.assertEqual(supervisor.phase_deadline(c,phases,"audit",c["workStopAtMs"]-1000),c["workStopAtMs"])
        with self.assertRaises(ValueError):supervisor.phase_deadline(c,phases,"invented",1000)
    def test_foreign_scope_and_reused_pid_never_eligible_for_signal(self):
        r=dict(pid=4321,start=99,scope="own")
        self.assertFalse(supervisor.eligible_signal(r,dict(pid=4321,start=100,scope="own"),"own"))
        self.assertFalse(supervisor.eligible_signal(r,dict(pid=4321,start=99,scope="foreign"),"own"))
        self.assertFalse(supervisor.eligible_signal(r,None,"own"))
        self.assertTrue(supervisor.eligible_signal(r,r,"own"))
    def test_joint_noop_callback_cannot_claim_consumer_pass(self):
        with self.assertRaises(RuntimeError):supervisor.require_counter_stage([])
        bad=dict(stage="counter27-consumer",status="passed",command=["echo","qa/default-template27/optimized/run.mjs"])
        with self.assertRaises(RuntimeError):supervisor.require_counter_stage([bad])
        good=dict(bad,command=["node","qa/default-template27/optimized/run.mjs","request.json"])
        supervisor.require_counter_stage([good])
    def test_early_cleanup_is_bounded_and_foreign_or_late_state_rejected(self):
        c=self.clock()
        state=dict(schema="chord380-stage-state-v1",scope="own",phase="cleanup",startedAtMs=c["startedAtMs"],atMs=10000)
        def check(value):
            with patch.object(Path,"read_bytes",return_value=supervisor.json.dumps(value).encode()):
                return supervisor.cleanup_deadline(Path("not-opened"),"own",c,100000)
        self.assertEqual(check(state),130000)
        self.assertIsNone(check(dict(state,scope="foreign")))
        self.assertIsNone(check(dict(state,atMs=100001)))
        late=dict(state,atMs=c["workStopAtMs"])
        with patch.object(Path,"read_bytes",return_value=supervisor.json.dumps(late).encode()):
            self.assertEqual(supervisor.cleanup_deadline(Path("not-opened"),"own",c,c["workStopAtMs"]),c["cleanupStopAtMs"]-5000)
    def test_no_upload_time_is_borrowed_for_work_or_cleanup(self):
        c=self.clock()
        with self.assertRaises(TimeoutError):supervisor.remaining(c,"cleanupStopAtMs",c["cleanupStopAtMs"])
        self.assertEqual(supervisor.remaining(c,"uploadStopAtMs",c["cleanupStopAtMs"]),60000)
if __name__=="__main__":unittest.main()
