"""Pure role checks and local CLI protocol, not Swift/macOS/native acceptance."""
from pathlib import Path
import hashlib,json,subprocess,sys,tempfile,unittest
from planner_role import bind_role,role_env
from contract import HERE,pins

class PlannerRole(unittest.TestCase):
    def test_synthetic_same_file_role_is_hashed_and_explicit(self):
        with tempfile.TemporaryDirectory() as temp:
            file=Path(temp)/'synthetic-python';file.write_bytes(b'not an executable; pure role fixture')
            env={'OOS_PLANNER_PYTHON_PATH':str(file),'OOS_PLANNER_PYTHON_VERSION':'3.12.99'}
            result=bind_role(env,str(file),'3.12.99')
            self.assertEqual(result['sha256'],hashlib.sha256(file.read_bytes()).hexdigest())
            bound=role_env({'SAFE':'value'},result);self.assertEqual(bound['OOS_PLANNER_PYTHON_PATH'],str(file.resolve()))
            self.assertEqual(bound['OOS_PLANNER_PYTHON_VERSION'],'3.12.99')
    def test_missing_relative_or_different_executable_is_not_a_role(self):
        with tempfile.TemporaryDirectory() as temp:
            a=Path(temp)/'a';b=Path(temp)/'b';a.write_bytes(b'a');b.write_bytes(b'b')
            for env,exe in [({},a),({'OOS_PLANNER_PYTHON_PATH':'relative','OOS_PLANNER_PYTHON_VERSION':'3.12.1'},a),({'OOS_PLANNER_PYTHON_PATH':str(a),'OOS_PLANNER_PYTHON_VERSION':'3.12.1'},b)]:
                with self.subTest(env=env),self.assertRaises(ValueError):bind_role(env,str(exe),'3.12.1')
    def test_wrong_or_undeclared_python_version_is_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            file=Path(temp)/'synthetic';file.write_bytes(b'fixture')
            for actual,declared in [('3.9.6','3.9.6'),('3.12.1',''),('3.12.1','3.12.2'),('3.12.dev','3.12.dev')]:
                env={'OOS_PLANNER_PYTHON_PATH':str(file),'OOS_PLANNER_PYTHON_VERSION':declared}
                with self.subTest(actual=actual,declared=declared),self.assertRaises(ValueError):bind_role(env,str(file),actual)
    def test_actual_local_cli_denies_synthetic_payload_with_finite_files(self):
        # Runs local Python only. This does not exercise Foundation Process or
        # establish a Mac transport/callback/exit/focus/PID observation.
        with tempfile.TemporaryDirectory() as temp:
            folder=Path(temp);payload=folder/'input.json';stdout=folder/'stdout';stderr=folder/'stderr'
            payload.write_text(json.dumps({'request':{'approved':False,'allowInput':False},'observation':{},'syntheticTransportOnly':True,'inertPadding':'x'*102904}),encoding='utf-8')
            with payload.open('rb') as src,stdout.open('xb') as out,stderr.open('xb') as err:
                run=subprocess.run([sys.executable,'-I','-S',str(HERE/'input/policy.py')],stdin=src,stdout=out,stderr=err,timeout=5)
            self.assertEqual(run.returncode,3);self.assertFalse(json.loads(stdout.read_bytes())['allowed'])
            self.assertLessEqual(stdout.stat().st_size,8191);self.assertLessEqual(stderr.stat().st_size,8191)
    def test_current_public_asset_not_old_c3_identity(self):
        p=pins();self.assertEqual(p['appCommit'],'460c5dd9fb22db337cbfcb00f49d68a88cb253d1')
        self.assertEqual(p['package']['assetId'],830794952)
        self.assertEqual(p['package']['sha256'],'3ebfb6b03ef449654ba3f813ffceacb29597cf7e9483b789cf1c9878fc2a88e9')
        self.assertFalse(p['runtimeAuthority']);self.assertNotIn('zipSha256',p['package'])

if __name__=='__main__':unittest.main()
