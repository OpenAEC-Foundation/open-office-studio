"""One reviewed administrative push, before prepare/download. Standard library only."""
import hashlib,json,os,re,subprocess,time
from datetime import datetime
from pathlib import Path
BASE='qa/native-linux-chord380/'
PLAN=BASE+'plan.json';REQUEST=BASE+'activation-request.json'
WORKFLOW='.github/workflows/linux496-chord380-fields-20261204.yml'
DRAFT=BASE+'activation-workflow.yml.disabled';QUEUE=BASE+'activation/queue-before.json'
REPO='OpenAEC-Foundation/open-office-studio';BRANCH='codex/linux-chord380-fields-native-20261204'
ROOT='01a1bf9c-9635-7733-aa46-eb3bd68262aa';CORE='825275f0e7fd9a595228812d2ceed1aade51a63f'
ADMIN={PLAN,REQUEST,WORKFLOW,QUEUE};DAY='2026-12-04'
CORRECTED_POINTER_SHA256='46597a34005414a41f37ac10f12e508114602c14835e7a7542303d0e1524f6dd'
CORRECTED_CONTROLLER_SHA256='0d184b39bd04471cdf8c7d0bcee2f3f75a5375b388f5a81584381759fd8f7989'

CORRECTED_NATIVE_SHA256='6e40733ac551d01331f0a797b34a832b93a5a27e9b69565c63490c87a9c46f8c'

def sha(b):return hashlib.sha256(b).hexdigest()
def blob(b):return hashlib.sha1(f'blob {len(b)}\0'.encode()+b).hexdigest()
def unique(pairs):
 d={}
 for k,v in pairs:
  assert k not in d,'Duplicate JSON/YAML-subset key: '+k;d[k]=v
 return d
def parse(b):return json.loads(b,object_pairs_hook=unique)
def epoch(s):
 assert isinstance(s,str)and re.fullmatch(r'2026-12-04T\d\d:\d\d:\d\dZ',s),'Exact allocation date/UTC seconds'
 return datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()
def git(*a):return subprocess.check_output(['git',*a])
def text(*a):return git(*a).decode().strip()
def rendered_workflow(draft,request,request_raw):
 w=parse(draft);j=w['jobs']['native380'];assert j['if'].startswith('${{ false && ')
 j['if']=j['if'].replace('${{ false && ','${{ true && ',1)
 e=j['env'];assert all(e[k]is None for k in ['OOS_REVIEWED_QA_COMMIT','OOS_ALLOCATION_TOKEN','OOS_REQUEST_SHA256','OOS_REQUEST_GIT_BLOB'])
 e.update(OOS_REVIEWED_QA_COMMIT=request['qaCodeCommit'],OOS_ALLOCATION_TOKEN=request['nonce'],OOS_REQUEST_SHA256=sha(request_raw),OOS_REQUEST_GIT_BLOB=blob(request_raw));return w
def authority(r,p,baseline,env,event,run,now):
 assert r['schemaVersion']==1
 assert r['approved']is True and r['singleIssued']is True and r['noRetry']is True,'BLOCKED: root allocation not approved'
 assert r['executionDate']==DAY and r['rootThread']==ROOT and r['actor']=='jungle-diff'
 assert r['rootGo']and sha(r['rootGo'].encode())==r['rootGoSha256']
 assert r['branch']==BRANCH and r['workflowPath']==WORKFLOW and r['planPath']==PLAN and r['coreCommit']==CORE
 assert re.fullmatch('[0-9a-f]{40}',r['qaCodeCommit']or'')and re.fullmatch('[0-9a-f]{40}',r['qaCodeTree']or'')
 assert re.fullmatch('[0-9a-f]{32}',r['nonce']or'')and r['nonce']==env['OOS_ALLOCATION_TOKEN']
 assert env['OOS_REVIEWED_QA_COMMIT']==r['qaCodeCommit']and env['GITHUB_RUN_ATTEMPT']=='1'
 assert env['GITHUB_REPOSITORY']==REPO and env['GITHUB_ACTIONS']=='true'and env['RUNNER_ENVIRONMENT']=='github-hosted'and env['RUNNER_OS']=='Linux'
 assert env['GITHUB_EVENT_NAME']=='push'and env['GITHUB_ACTOR']=='jungle-diff'and env['GITHUB_TRIGGERING_ACTOR']=='jungle-diff'
 assert env['GITHUB_REF']=='refs/heads/'+BRANCH and env['GITHUB_WORKFLOW_REF']==REPO+'/'+WORKFLOW+'@refs/heads/'+BRANCH
 assert event['ref']==env['GITHUB_REF']and event['after']==env['GITHUB_SHA']and event['before']==r['qaCodeCommit']
 assert event.get('deleted')is False and event.get('forced')is False and event['sender']['login']=='jungle-diff'and event['repository']['full_name']==REPO
 assert len(event['commits'])==1 and event['head_commit']['id']==env['GITHUB_SHA']and event['commits'][0]['id']==env['GITHUB_SHA']
 assert run['id']==int(env['GITHUB_RUN_ID'])and run['run_attempt']==1 and run['event']=='push'and run['head_sha']==env['GITHUB_SHA']and run['head_branch']==BRANCH and run['path']==WORKFLOW
 assert run['actor']['login']==run['triggering_actor']['login']=='jungle-diff'
 issued,expiry=epoch(r['issuedAt']),epoch(r['expiresAt']);start=float(env['OOS_JOB_START_EPOCH'])
 assert 0<expiry-issued<=35*60 and issued<=epoch(run['created_at'])<=start<=now<start+7*60
 assert start+25*60<=expiry and start+25*60<=epoch(p['timing']['workStopUtc'])and now<expiry,'Full original25min reserve before15:40CET'
 q=r['queueWitness'];assert q['path']==QUEUE and re.fullmatch('[0-9a-f]{64}',q['sha256']or'')
 assert p['ready']is True and p['allocation']=={'approved':True,'host':'ubuntu-22.04','token':r['nonce'],'workflowRef':env['GITHUB_WORKFLOW_REF']}
 assert baseline['ready']is False and baseline['allocation']is None
 assert set(p)==set(baseline)and all(p[k]==baseline[k]for k in p if k not in ['ready','allocation']),'Only ready/allocation are mutable plan fields'
def main():
 rraw=Path(REQUEST).read_bytes();r=parse(rraw)
 assert r['approved']is True and r['singleIssued']is True,'BLOCKED: root allocation not approved'
 env=os.environ;assert sha(rraw)==env['OOS_REQUEST_SHA256']and blob(rraw)==env['OOS_REQUEST_GIT_BLOB']
 code=r['qaCodeCommit'];assert text('rev-parse',code+'^{tree}')==r['qaCodeTree'];git('merge-base','--is-ancestor',CORE,code)
 assert text('rev-parse','HEAD')==env['GITHUB_SHA']and text('rev-list','--parents','-n','1','HEAD').split()==[env['GITHUB_SHA'],code],'Exactly one administrative activation commit'
 changed=set(text('diff','--name-only',code,'HEAD').splitlines());assert changed==ADMIN,'Exact four administrative paths only'
 entries=[]
 for line in git('ls-tree','-r',code,'--',BASE).decode().splitlines():
  meta,path=line.split('\t');mode,kind,oid=meta.split();assert kind=='blob'and mode=='100644'
  if path in {PLAN,REQUEST}:continue
  b=git('show',code+':'+path);entries.append({'path':path,'bytes':len(b),'sha256':sha(b),'gitBlob':oid})
  assert Path(path).read_bytes()==b and blob(b)==oid,'Immutable Git bytes including guard/template; LF must match'
 assert entries==r['immutableCodeFiles'],'Complete immutable code inventory, no omitted helper/guard'
 # Preserve all22 historical825 files; only these three exact reviewed byte pins may differ.
 for line in git('ls-tree','-r',CORE,'--',BASE).decode().splitlines():
  path=line.split('\t')[1]
  if path==BASE+'pointer.mjs':
   assert sha(git('show',code+':'+path))==CORRECTED_POINTER_SHA256,'Only exact root-reviewed corrected pointer bytes may differ from825'
   continue
  if path==BASE+'controller.mjs':
   assert sha(git('show',code+':'+path))==CORRECTED_CONTROLLER_SHA256,'Only exact reviewed launch and field controller bytes may differ from825'
   continue
  if path==BASE+'native.mjs':
   assert sha(git('show',code+':'+path))==CORRECTED_NATIVE_SHA256,'Only exact reviewed single-input/read-only-verification native bytes may differ from825'
   continue
  assert git('show',code+':'+path)==git('show',CORE+':'+path),path
 p=parse(Path(PLAN).read_bytes());baseline=parse(git('show',code+':'+PLAN));event=parse(Path(env['GITHUB_EVENT_PATH']).read_bytes())
 raw=subprocess.check_output(['gh','api',f"repos/{REPO}/actions/runs/{env['GITHUB_RUN_ID']}/attempts/1"]);run=parse(raw)
 authority(r,p,baseline,env,event,run,time.time())
 assert env['GITHUB_WORKFLOW_SHA']==env['GITHUB_SHA'],'Workflow itself belongs to this activation commit'
 queue_raw=Path(QUEUE).read_bytes();assert sha(queue_raw)==r['queueWitness']['sha256'];q=parse(queue_raw)
 assert q['criticalLinuxJobs']==[]and epoch(r['issuedAt'])-300<=epoch(q['checkedAt'])<=epoch(r['issuedAt']),'Fresh critical queue witness'
 assert parse(Path(WORKFLOW).read_bytes())==rendered_workflow(git('show',code+':'+DRAFT),r,rraw),'Exact parsed immutable workflow template with four bound administrative env values'
 admin=[]
 for path in sorted(ADMIN):
  b=Path(path).read_bytes();assert b==git('show','HEAD:'+path)and text('ls-tree','HEAD','--',path).startswith('100644 blob '),'Exact committed administrative bytes/mode'
  admin.append({'path':path,'bytes':len(b),'sha256':sha(b),'gitBlob':blob(b)})
 assert text('-C',env['OOS_CANDIDATE_SOURCE'],'rev-parse','HEAD')==p['application']['commit']and text('-C',env['OOS_CANDIDATE_SOURCE'],'rev-parse','HEAD^{tree}')==p['application']['tree']
 out=Path('.local/linux-chord380-activation');out.mkdir(parents=True,exist_ok=False)
 receipt={'status':'PASS_ONE_ROOT_ALLOCATION_BEFORE_DOWNLOAD','nonce':r['nonce'],'requestSha256':sha(rraw),'requestGitBlob':blob(rraw),'codeCommit':code,'codeTree':r['qaCodeTree'],'activationCommit':env['GITHUB_SHA'],'workflowSha256':sha(Path(WORKFLOW).read_bytes()),'workflowGitBlob':blob(Path(WORKFLOW).read_bytes()),'run':env['GITHUB_RUN_ID'],'attempt':1,'jobStart':env['OOS_JOB_START_EPOCH'],'issuedAt':r['issuedAt'],'expiresAt':r['expiresAt'],'immutableCodeFiles':entries,'changedAdminPaths':sorted(changed),'adminFiles':admin,'application':p['application']}
 (out/'receipt.json').write_text(json.dumps(receipt,indent=2)+'\n');(out/'actual-run.json').write_bytes(raw)
 print(json.dumps({k:v for k,v in receipt.items()if k!='immutableCodeFiles'}))
if __name__=='__main__':main()
