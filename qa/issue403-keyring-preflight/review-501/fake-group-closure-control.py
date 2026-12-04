"""Fake parent/descendant and fake killpg only; no OS process or signal executes."""
import importlib.util,pathlib,tempfile,json,unittest.mock as mock,subprocess,signal
R=pathlib.Path(__file__).resolve().parent;spec=importlib.util.spec_from_file_location('observer',R/'snapshot/qa/issue403-keyring-preflight/observe.py');o=importlib.util.module_from_spec(spec);spec.loader.exec_module(o)
state={'parent':None,'descendantAlive':True,'signals':[]}
class Fake:
 def __init__(self,argv,stdout,stderr,start_new_session):assert start_new_session is True;self.pid=999999;self.calls=0
 def wait(self,timeout):
  self.calls+=1
  if self.calls==1:raise subprocess.TimeoutExpired(o.COMMANDS[0],timeout)
  return state['parent']
 def poll(self):return state['parent']
def fake_killpg(pid,sig):
 assert pid==999999;state['signals'].append(int(sig))
 if sig==signal.SIGTERM:state['parent']=0 # Parent exits; its private group still has a descendant.
 elif sig==signal.SIGKILL:state['parent']=-9;state['descendantAlive']=False
with tempfile.TemporaryDirectory(prefix='oos403-pure-group-review-')as tmp:
 active=[]
 with mock.patch.object(o.subprocess,'Popen',Fake),mock.patch.object(o.os,'killpg',fake_killpg,create=True),mock.patch.object(o,'now',lambda:1000):row=o.run_command(o.COMMANDS[0],pathlib.Path(tmp),0,6000,active)
 own_commands_closed=all(p.poll()is not None for p in active)
 assert row['timeout']is True and not active and own_commands_closed is True and state['descendantAlive']is True and state['signals']==[int(signal.SIGTERM)]
 result={'status':'REPRODUCED_PARENT_EXIT_DOES_NOT_PROVE_OWN_GROUP_CLOSED','fakeOnly':True,'osProcessOrSignalExecuted':False,'row':row,'activeAfter':len(active),'sameMainClosureExpression':own_commands_closed,'descendantStillAliveInModel':state['descendantAlive'],'signals':state['signals'],'limits':'Demonstrates actual cleanup control-flow with fake parent/group semantics, not that any real stock dpkg command forks or leaked.'}
 (R/'fake-group-closure-control.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result))
