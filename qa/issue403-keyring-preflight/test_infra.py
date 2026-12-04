"""Pure fake-I/O/process models; creates no Linux process, signal or host fact."""
import copy,hashlib,pathlib,signal,tempfile,types,unittest
from unittest import mock
from infra import Capture,PER_STREAM,PER_COMMAND,TOTAL_OUTPUT,run_command,close_group,owned,TERM,KILL,LinuxOps
def identity(pid=100,uid=1001,start=10):return {'pid':pid,'pgid':100,'sid':100,'startTicks':start,'uids':[uid]*4}
def group():return {'leader':100,'leaderStartTicks':10,'sid':100,'pgid':100,'uid':1001,'qualified':True,'everMembers':[identity()],'signals':[],'closed':False}
class FakeOps:
    def __init__(self,mode='clean',events=None):self.t=1000;self.mode=mode;self.events=list(events or [[('stdout',b'ok'),('stderr',b'')],[('stdout',b'')]]);self.signals=[];self.killed=False
    def now(self):return self.t
    def sleep(self,ms):self.t+=ms
    def spawn(self,argv):return types.SimpleNamespace(pid=100)
    def qualify(self,p):return group()
    def release(self,p):pass
    def poll(self,p):return 0
    def read_ready(self,p,seconds):self.t+=1;return self.events.pop(0) if self.events else []
    def snapshot(self,g,deadline):
        if self.mode=='clean' or self.killed:return {'members':[],'unknown':[]}
        if self.mode=='unknown':return {'members':[],'unknown':['PermissionError']}
        return {'members':[identity(101,999 if self.mode=='foreign' else 1001,11)],'unknown':[]}
    def signal_owned(self,g,row,sig,deadline):
        if self.mode=='identity-changed':return False
        assert owned(g,row) and self.now()<deadline;self.signals.append(int(sig))
        if sig==KILL and self.mode=='child':self.killed=True
        return True
    def close_pipes(self,p):pass
class InfraTests(unittest.TestCase):
    def run_row(self,ops,work=6000,closure=7000,budget=None):
        with tempfile.TemporaryDirectory() as t:
            out=pathlib.Path(t);groups=[];row=run_command(['pure-fake-dpkg'],out,0,work,closure,groups,budget or {'retained':0},ops);files={p.name:p.read_bytes() for p in out.iterdir()};return row,groups,files
    def test_exact_complete_output_incremental_prefix_and_full_hash(self):
        row,groups,files=self.run_row(FakeOps());self.assertTrue(row['complete']);self.assertTrue(groups[0]['closed']);self.assertEqual(row['streams']['stdout']['fullSha256'],hashlib.sha256(b'ok').hexdigest());self.assertTrue(row['streams']['stdout']['eof'])
    def test_actual_capture_refuses_old_three_MiB_per_stream_model(self):
        ops=FakeOps(events=[[('stdout',b'A'*(3*1024*1024)),('stderr',b'B'*(3*1024*1024))]]);row,groups,files=self.run_row(ops)
        self.assertFalse(row['complete']);self.assertTrue(row['overflow']);self.assertLessEqual(sum(map(len,files.values())),PER_COMMAND)
        for r in row['streams'].values():self.assertLessEqual(r['retainedBytes'],PER_STREAM);self.assertTrue(r['truncated']);self.assertIsNone(r['fullSha256']);self.assertFalse(r['eof'])
    def test_total_across_all_commands_is_bounded(self):
        budget={'retained':0}
        for _ in range(3):self.run_row(FakeOps(events=[[('stdout',b'A'*PER_COMMAND),('stderr',b'B'*PER_COMMAND)]]),budget=budget)
        self.assertEqual(budget['retained'],TOTAL_OUTPUT)
    def test_timeout_without_eof_never_claims_full_hash_or_complete(self):
        row,_,_=self.run_row(FakeOps(events=[[('stdout',b'prefix')]]),work=1003,closure=1100);self.assertFalse(row['complete']);self.assertTrue(row['timeout']);self.assertEqual(row['streams']['stdout']['retainedBytes'],6);self.assertIsNone(row['streams']['stdout']['fullSha256'])
    def test_leader_exit_zero_child_alive_requires_TERM_then_KILL_and_recheck(self):
        ops=FakeOps('child');row,groups,_=self.run_row(ops);self.assertEqual(row['exit'],0);self.assertEqual(ops.signals,[TERM,KILL]);self.assertTrue(groups[0]['closed']);self.assertFalse(row['complete']);self.assertEqual([r['pid'] for r in groups[0]['everMembers']],[100,101])
    def test_leader_exit_child_still_alive_is_not_vacuous_closed(self):
        ops=FakeOps('residual');row,groups,_=self.run_row(ops,closure=1400);self.assertFalse(groups[0]['closed']);self.assertFalse(row['complete']);self.assertEqual(groups[0]['refusal'],'closure deadline');self.assertEqual(ops.signals,[TERM,KILL])
    def test_foreign_uid_is_never_signalled(self):
        ops=FakeOps('foreign');row,groups,_=self.run_row(ops);self.assertFalse(groups[0]['closed']);self.assertFalse(row['complete']);self.assertEqual(ops.signals,[])
    def test_unknown_scan_is_not_empty_group_evidence(self):
        ops=FakeOps('unknown');row,groups,_=self.run_row(ops);self.assertFalse(groups[0]['closed']);self.assertFalse(row['complete']);self.assertEqual(ops.signals,[])
    def test_changed_identity_at_signal_is_refused(self):
        ops=FakeOps('identity-changed');row,groups,_=self.run_row(ops);self.assertFalse(groups[0]['closed']);self.assertEqual(ops.signals,[]);self.assertFalse(row['complete'])
    def test_expired_closure_never_signals_or_claims_closed(self):
        ops=FakeOps('child');g=group();self.assertFalse(close_group(g,ops,ops.now()));self.assertFalse(g['closed']);self.assertEqual(ops.signals,[])
    def test_leader_PID_reuse_and_wrong_session_are_not_owned(self):
        self.assertFalse(owned(group(),identity(start=99)));r=identity(101,start=11);r['sid']=200;self.assertFalse(owned(group(),r))
    def test_actual_backend_pidfd_rechecks_exact_identity_without_real_OS_calls(self):
        ops=LinuxOps();ops.now=lambda:1000;ops.identity=lambda pid:identity(101,start=11);row=identity(101,start=11)
        with mock.patch('infra.os.pidfd_open',return_value=77,create=True) as opened,mock.patch('infra.signal.pidfd_send_signal',create=True) as sent,mock.patch('infra.os.close') as closed:
            self.assertTrue(ops.signal_owned(group(),row,TERM,2000));sent.assert_called_once_with(77,TERM,None,0);closed.assert_called_once_with(77)
        for field,value in [('startTicks',99),('uids',[999]*4),('sid',200),('pgid',200)]:
            changed=copy.deepcopy(row);changed[field]=value;ops.identity=lambda pid:changed
            with mock.patch('infra.os.pidfd_open',return_value=77,create=True),mock.patch('infra.signal.pidfd_send_signal',create=True) as sent,mock.patch('infra.os.close'):
                self.assertFalse(ops.signal_owned(group(),row,TERM,2000));sent.assert_not_called()
    def test_actual_backend_deadline_never_opens_or_signals_PID(self):
        ops=LinuxOps();ops.now=lambda:1000
        with mock.patch('infra.os.pidfd_open',create=True) as opened,mock.patch('infra.signal.pidfd_send_signal',create=True) as sent:
            self.assertFalse(ops.signal_owned(group(),identity(),TERM,1000));opened.assert_not_called();sent.assert_not_called()
    def test_actual_backend_unreadable_proc_entry_is_unknown_not_ignored(self):
        ops=LinuxOps();ops.now=lambda:1000
        def read(pid):
            if pid==200:raise PermissionError('synthetic unreadable /proc')
            return identity()
        ops.identity=read
        class Entries:
            def __enter__(self):return iter([types.SimpleNamespace(name='100'),types.SimpleNamespace(name='200')])
            def __exit__(self,*args):pass
        with mock.patch('infra.os.scandir',return_value=Entries()):
            snap=ops.snapshot(group(),2000);self.assertEqual(len(snap['members']),1);self.assertEqual(snap['unknown'],['PermissionError:PID200'])
if __name__=='__main__':unittest.main()
