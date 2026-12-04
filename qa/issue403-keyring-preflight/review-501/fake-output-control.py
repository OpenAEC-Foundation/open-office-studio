"""Synthetic temp outputs, fake Popen/clock; no Linux command or process is run."""
import importlib.util,pathlib,tempfile,json,unittest.mock as mock,subprocess
R=pathlib.Path(__file__).resolve().parent;path=R/'snapshot/qa/issue403-keyring-preflight/observe.py'
spec=importlib.util.spec_from_file_location('observer',path);o=importlib.util.module_from_spec(spec);spec.loader.exec_module(o)
class Fake:
 def __init__(self,argv,stdout,stderr,start_new_session):
  assert argv==o.COMMANDS[0] and start_new_session is True;self.stdout=stdout;self.stderr=stderr;self.returncode=None;self.pid=999999
 def wait(self,timeout):self.stdout.write(b'X'*(3*1024*1024));self.stderr.write(b'E'*(3*1024*1024));self.returncode=0;return 0
 def poll(self):return self.returncode
with tempfile.TemporaryDirectory(prefix='oos403-pure-cap-review-')as tmp:
 active=[]
 with mock.patch.object(o.subprocess,'Popen',Fake),mock.patch.object(o,'now',lambda:1000):row=o.run_command(o.COMMANDS[0],pathlib.Path(tmp),0,6000,active)
 assert row['stdout']['bytes']==3*1024*1024 and row['stderr']['bytes']==3*1024*1024 and row['exit']==0 and not active
 result={'status':'REPRODUCED_NO_COMMAND_OUTPUT_CAP','nativeOrOsCommandExecuted':False,'fakePopenOnly':True,'command':row,'acceptedAllOutputBytes':True,'finding':'Both streams are unrestricted regular-file sinks and later read_bytes loads their entire content; no size check, bounded prefix, truncation/error or resource cap is applied.'}
 (R/'fake-output-control.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result))
