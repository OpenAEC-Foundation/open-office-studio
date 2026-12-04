"""Pure authority/real-parser negatives plus actual Git byte/diff controls. No host/app."""
import copy,importlib.util,json,os,subprocess,tempfile,sys,contextlib,io
from pathlib import Path
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('activation',HERE/'activation.py');a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
baseline=a.parse((HERE/'plan.json').read_bytes());disabled=a.parse((HERE/'activation-request.json').read_bytes());draft=(HERE/'activation-workflow.yml.disabled').read_bytes()
assert disabled['approved']is False and disabled['singleIssued']is False
for k in ['qaCodeCommit','qaCodeTree','immutableCodeFiles','nonce','issuedAt','expiresAt','rootGo','rootGoSha256','queueWitness']:assert disabled[k]is None
r={**disabled,'approved':True,'singleIssued':True,'qaCodeCommit':'a'*40,'qaCodeTree':'b'*40,'nonce':'c'*32,'issuedAt':'2026-12-04T10:00:00Z','expiresAt':'2026-12-04T10:35:00Z','rootGo':'SYNTHETIC_OFFLINE_TEST_NOT_AUTHORITY','rootGoSha256':a.sha(b'SYNTHETIC_OFFLINE_TEST_NOT_AUTHORITY'),'queueWitness':{'path':a.QUEUE,'sha256':'d'*64}}
env={'OOS_ALLOCATION_TOKEN':r['nonce'],'OOS_REVIEWED_QA_COMMIT':r['qaCodeCommit'],'GITHUB_RUN_ATTEMPT':'1','GITHUB_REPOSITORY':a.REPO,'GITHUB_ACTIONS':'true','RUNNER_ENVIRONMENT':'github-hosted','RUNNER_OS':'Linux','GITHUB_EVENT_NAME':'push','GITHUB_ACTOR':'jungle-diff','GITHUB_TRIGGERING_ACTOR':'jungle-diff','GITHUB_REF':'refs/heads/'+a.BRANCH,'GITHUB_WORKFLOW_REF':a.REPO+'/'+a.WORKFLOW+'@refs/heads/'+a.BRANCH,'GITHUB_SHA':'e'*40,'GITHUB_RUN_ID':'123','OOS_JOB_START_EPOCH':str(a.epoch('2026-12-04T10:01:00Z'))}
event={'ref':env['GITHUB_REF'],'after':env['GITHUB_SHA'],'before':r['qaCodeCommit'],'deleted':False,'forced':False,'sender':{'login':'jungle-diff'},'repository':{'full_name':a.REPO},'commits':[{'id':env['GITHUB_SHA']}],'head_commit':{'id':env['GITHUB_SHA']}}
run={'id':123,'run_attempt':1,'event':'push','head_sha':env['GITHUB_SHA'],'head_branch':a.BRANCH,'path':a.WORKFLOW,'actor':{'login':'jungle-diff'},'triggering_actor':{'login':'jungle-diff'},'created_at':'2026-12-04T10:00:30Z'}
p=copy.deepcopy(baseline);p.update(ready=True,allocation={'approved':True,'host':'ubuntu-22.04','token':r['nonce'],'workflowRef':env['GITHUB_WORKFLOW_REF']});now=a.epoch('2026-12-04T10:02:00Z')
a.authority(r,p,baseline,env,event,run,now)
def reject(name,change):
 data=copy.deepcopy([r,p,baseline,env,event,run,now]);change(data)
 try:a.authority(*data)
 except (AssertionError,ValueError,TypeError,KeyError):return
 raise AssertionError('Accepted '+name)
cases={
 'disabled':lambda d:d[0].update(approved=False),'notSingle':lambda d:d[0].update(singleIssued=False),'retryAllowed':lambda d:d[0].update(noRetry=False),
 'wrongDate':lambda d:d[0].update(executionDate='2026-12-05'),'wrongRoot':lambda d:d[0].update(rootThread='other'),'wrongGoHash':lambda d:d[0].update(rootGoSha256='0'*64),'nullNonce':lambda d:d[0].update(nonce=None),
 'wrongCodePin':lambda d:d[3].update(OOS_REVIEWED_QA_COMMIT='0'*40),'attempt2':lambda d:d[3].update(GITHUB_RUN_ATTEMPT='2'),'wrongActor':lambda d:d[3].update(GITHUB_ACTOR='other'),'wrongTriggerActor':lambda d:d[3].update(GITHUB_TRIGGERING_ACTOR='other'),
 'wrongBranch':lambda d:d[3].update(GITHUB_REF='refs/heads/main'),'dispatch':lambda d:d[3].update(GITHUB_EVENT_NAME='workflow_dispatch'),'wrongWorkflow':lambda d:d[3].update(GITHUB_WORKFLOW_REF='other'),'wrongRepo':lambda d:d[3].update(GITHUB_REPOSITORY='other'),'selfHosted':lambda d:d[3].update(RUNNER_ENVIRONMENT='self-hosted'),
 'wrongBefore':lambda d:d[4].update(before='0'*40),'wrongAfter':lambda d:d[4].update(after='0'*40),'forcedPush':lambda d:d[4].update(forced=True),'deleted':lambda d:d[4].update(deleted=True),'multipleCommits':lambda d:d[4]['commits'].append({'id':'0'*40}),
 'actualRunWrongActor':lambda d:d[5]['actor'].update(login='other'),'actualRunWrongAttempt':lambda d:d[5].update(run_attempt=2),'actualRunWrongSource':lambda d:d[5].update(head_sha='0'*40),'actualRunWrongJob':lambda d:d[5].update(id=999),
 'staleDate':lambda d:d[0].update(issuedAt='2026-12-03T10:00:00Z'),'expiryTooLong':lambda d:d[0].update(expiresAt='2026-12-04T10:36:00Z'),'noFull25min':lambda d:d[0].update(expiresAt='2026-12-04T10:25:00Z'),'futureIssue':lambda d:d[0].update(issuedAt='2026-12-04T10:03:00Z'),
 'expired':lambda d:d.__setitem__(6,a.epoch('2026-12-04T10:40:00Z')),'prepExhausted':lambda d:d.__setitem__(6,a.epoch('2026-12-04T10:09:00Z')),
 'wrongQueuePath':lambda d:d[0]['queueWitness'].update(path='other'),'noApprovalInPlan':lambda d:d[1].update(ready=False),'metadataEdit':lambda d:d[1]['release'].update(bytes=1),'sourceEdit':lambda d:d[1]['application'].update(commit='0'*40),'helperPinEdit':lambda d:d[1]['sourceInputs'][0].update(sha256='0'*64),'clockEdit':lambda d:d[1]['timing'].update(jobMaxMinutes=26),'extraPlanField':lambda d:d[1].update(extra=True),
}
for name,change in cases.items():reject(name,change)
# Valid same-day allocation that no longer has a full25min before wind-down.
late=copy.deepcopy([r,p,baseline,env,event,run,now]);late[0].update(issuedAt='2026-12-04T14:15:00Z',expiresAt='2026-12-04T14:50:00Z');late[3]['OOS_JOB_START_EPOCH']=str(a.epoch('2026-12-04T14:16:00Z'));late[5]['created_at']='2026-12-04T14:15:30Z';late[6]=a.epoch('2026-12-04T14:17:00Z')
try:a.authority(*late)
except AssertionError:pass
else:raise AssertionError('Late host accepted')
# Workflow is JSON-form YAML: standard JSON parser removes plain-colon ambiguity;
# duplicate keys fail closed rather than silently replacing job/guard definitions.
w=a.parse(draft);assert w['on']['push']=={'branches':[a.BRANCH],'paths':[a.PLAN]};j=w['jobs']['native380'];assert j['if'].startswith('${{ false && ')and j['timeout-minutes']==25 and j['runs-on']=='ubuntu-22.04'
assert next(i for i,s in enumerate(j['steps'])if s.get('run','').endswith('activation.py'))<next(i for i,s in enumerate(j['steps'])if 'prepare-host.sh'in s.get('run',''))
for raw in [b'{"jobs":{},"jobs":{}}',b'{"jobs":{"native":{"run":"first","run":"second"}}}',b'name: Native\njobs:\n  native:\n    run: echo BLOCKED: disabled\n']:
 try:a.parse(raw)
 except (AssertionError,json.JSONDecodeError):pass
 else:raise AssertionError('Ambiguous/duplicate workflow accepted')
assert a.parse(b'{"run":"echo BLOCKED: disabled"}')['run']=='echo BLOCKED: disabled'
rw=a.rendered_workflow(draft,r,json.dumps(r).encode());assert rw['jobs']['native380']['if'].startswith('${{ true && ')
assert len([k for k in rw['jobs']['native380']['env']if k.startswith('OOS_REQUEST_')])==2
# Execute the actual guard with real temporary Git history/bytes and mutations.
# Only official API/source-checkout observations are synthetic; never authorize CI.
with tempfile.TemporaryDirectory(prefix='oos380-guard-review-')as tmp:
 real_output=subprocess.check_output
 def git(*args):return real_output(['git','-C',tmp,*args],stderr=subprocess.DEVNULL)
 def put(name,b):
  p=Path(tmp)/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b);return p
 git('init','-q');git('config','user.name','offline-control');git('config','user.email','qa@example.invalid')
 git('config','core.autocrlf','false');put(a.PLAN,json.dumps(baseline).encode());corefile=put(a.BASE+'native.mjs',b'// synthetic immutable test file\n');put(a.BASE+'pointer.mjs',b'// historical pointer\n');put(a.BASE+'controller.mjs',b'// historical controller\n');git('add','.');git('commit','-qm','synthetic core');core=git('rev-parse','HEAD').decode().strip()
 put(a.BASE+'native.mjs',b'// exact reviewed field native\n');put(a.BASE+'pointer.mjs',b'// reviewed chain pointer\n');put(a.BASE+'controller.mjs',b'// exact reviewed readiness controller\n');put(a.DRAFT,draft);put(a.REQUEST,json.dumps(disabled).encode());put(a.BASE+'activation.py',(HERE/'activation.py').read_bytes());git('add','.');git('commit','-qm','synthetic review freeze');code=git('rev-parse','HEAD').decode().strip()
 rr=copy.deepcopy(r);rr.update(coreCommit=core,qaCodeCommit=code,qaCodeTree=git('rev-parse',code+'^{tree}').decode().strip())
 inventory=[]
 for line in git('ls-tree','-r',code,'--',a.BASE).decode().splitlines():
  meta,name=line.split('\t')
  if name in {a.PLAN,a.REQUEST}:continue
  b=git('show',code+':'+name);inventory.append({'path':name,'bytes':len(b),'sha256':a.sha(b),'gitBlob':meta.split()[2]})
 rr['immutableCodeFiles']=inventory;queue=json.dumps({'checkedAt':rr['issuedAt'],'criticalLinuxJobs':[]}).encode();put(a.QUEUE,queue);rr['queueWitness']['sha256']=a.sha(queue)
 request_raw=json.dumps(rr).encode();put(a.REQUEST,request_raw);put(a.PLAN,json.dumps(p).encode());put(a.WORKFLOW,json.dumps(a.rendered_workflow(draft,rr,request_raw)).encode());git('add','.');git('commit','-qm','synthetic administrative activation');head=git('rev-parse','HEAD').decode().strip()
 ee=copy.deepcopy(env);ee.update(GITHUB_SHA=head,GITHUB_WORKFLOW_SHA=head,OOS_REVIEWED_QA_COMMIT=code,OOS_REQUEST_SHA256=a.sha(request_raw),OOS_REQUEST_GIT_BLOB=a.blob(request_raw),OOS_CANDIDATE_SOURCE='/synthetic-source-read-only',GITHUB_EVENT_PATH=str(Path(tmp)/'event.json'))
 ev=copy.deepcopy(event);ev.update(before=code,after=head,commits=[{'id':head}],head_commit={'id':head});put('event.json',json.dumps(ev).encode());api=copy.deepcopy(run);api['head_sha']=head
 def output(args,*rest,**kw):
  if args[0]=='gh':return json.dumps(api).encode()
  if args[:3]==['git','-C','/synthetic-source-read-only']:return (baseline['application']['tree'if args[-1]=='HEAD^{tree}'else'commit']+'\n').encode()
  return real_output(args,*rest,**kw)
 previous_dir=Path.cwd();previous_env=dict(os.environ);previous_core=a.CORE;previous_pointer_pin=a.CORRECTED_POINTER_SHA256;previous_controller_pin=a.CORRECTED_CONTROLLER_SHA256;previous_native_pin=a.CORRECTED_NATIVE_SHA256;previous_time=a.time.time
 try:
  os.chdir(tmp);os.environ.update(ee);a.CORE=core;a.CORRECTED_POINTER_SHA256=a.sha(b'// reviewed chain pointer\n');a.CORRECTED_CONTROLLER_SHA256=a.sha(b'// exact reviewed readiness controller\n');a.CORRECTED_NATIVE_SHA256=a.sha(b'// exact reviewed field native\n');a.time.time=lambda:now;subprocess.check_output=output
  def denied(name,mutate,restore):
   mutate()
   try:
    with contextlib.redirect_stdout(io.StringIO()):a.main()
   except (AssertionError,ValueError,TypeError,KeyError):pass
   else:raise AssertionError('Actual guard accepted '+name)
   finally:restore()
   assert not Path('.local/linux-chord380-activation/receipt.json').exists(),name+' cannot issue a receipt'
  pointerfile=Path(a.BASE+'pointer.mjs');oldpointer=pointerfile.read_bytes();denied('dirty corrected pointer',lambda:pointerfile.write_bytes(oldpointer+b'changed'),lambda:pointerfile.write_bytes(oldpointer))
  controllerfile=Path(a.BASE+'controller.mjs');oldcontroller=controllerfile.read_bytes();denied('dirty corrected controller',lambda:controllerfile.write_bytes(oldcontroller+b'changed'),lambda:controllerfile.write_bytes(oldcontroller))
  original=corefile.read_bytes();denied('dirty immutable Git bytes',lambda:corefile.write_bytes(original+b'changed'),lambda:corefile.write_bytes(original))
  def altered_request(change):
   changed=copy.deepcopy(rr);change(changed);raw=json.dumps(changed).encode();Path(a.REQUEST).write_bytes(raw);os.environ.update(OOS_REQUEST_SHA256=a.sha(raw),OOS_REQUEST_GIT_BLOB=a.blob(raw))
  def restore_request():Path(a.REQUEST).write_bytes(request_raw);os.environ.update(OOS_REQUEST_SHA256=a.sha(request_raw),OOS_REQUEST_GIT_BLOB=a.blob(request_raw))
  denied('omitted immutable code',lambda:altered_request(lambda x:x['immutableCodeFiles'].pop()),restore_request)
  denied('wrong immutable Git blob',lambda:altered_request(lambda x:x['immutableCodeFiles'][0].update(gitBlob='0'*40)),restore_request)
  original_workflow=Path(a.WORKFLOW).read_bytes();changed=a.parse(original_workflow);changed['jobs']['native380']['steps'].insert(0,{'run':'echo forbidden extra step'})
  denied('workflow body edit',lambda:Path(a.WORKFLOW).write_bytes(json.dumps(changed).encode()),lambda:Path(a.WORKFLOW).write_bytes(original_workflow))
  denied('queue hash mismatch',lambda:Path(a.QUEUE).write_bytes(queue+b' '),lambda:Path(a.QUEUE).write_bytes(queue))
  # Amend only inside this explicit temporary fixture to keep one parent while
  # adding a forbidden fifth administrative path; the real guard must reject.
  put('forbidden.txt',b'not administrative');git('add','forbidden.txt');git('commit','--amend','--no-edit','-q');badhead=git('rev-parse','HEAD').decode().strip();os.environ['GITHUB_SHA']=badhead
  try:
   with contextlib.redirect_stdout(io.StringIO()):a.main()
  except AssertionError:pass
  else:raise AssertionError('Actual guard accepted forbidden tracked path')
  assert Path(tmp).resolve().name.startswith('oos380-guard-review-');git('reset','--hard',head);os.environ['GITHUB_SHA']=head
  with contextlib.redirect_stdout(io.StringIO()):a.main()
  receipt=a.parse(Path('.local/linux-chord380-activation/receipt.json').read_bytes());assert receipt['codeCommit']==code and receipt['changedAdminPaths']==sorted(a.ADMIN)
 finally:
  subprocess.check_output=real_output;a.CORE=previous_core;a.CORRECTED_POINTER_SHA256=previous_pointer_pin;a.CORRECTED_CONTROLLER_SHA256=previous_controller_pin;a.CORRECTED_NATIVE_SHA256=previous_native_pin;a.time.time=previous_time
  for k in ee:
   if k in previous_env:os.environ[k]=previous_env[k]
   else:os.environ.pop(k,None)
  os.chdir(previous_dir)
blocked=subprocess.run([sys.executable,'-B',str(HERE/'activation.py')],capture_output=True);assert blocked.returncode!=0 and b'BLOCKED: root allocation not approved'in blocked.stderr
assert not (HERE.parents[1]/a.WORKFLOW).exists(),'No registered activation workflow during review'
print(json.dumps({'status':'PASS_OFFLINE_ONLY','authorityNegatives':len(cases)+1,'colonSpaceQuoted':True,'duplicateKeysRejected':True,'actualGuardWithRealGitPositiveAndEightNegatives':True,'disabledEntryRejected':True,'nativeExecuted':False,'hostAllocated':False}))
