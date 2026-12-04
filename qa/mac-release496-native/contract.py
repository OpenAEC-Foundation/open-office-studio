"""Frozen 49.6 public-asset consumer authority. GET only; never dispatch/build."""
from pathlib import Path
from datetime import datetime,timezone
import hashlib,json,os,re,subprocess,time,urllib.request
from focus_contract import V1,V2,VERSIONS

HERE=Path(__file__).resolve().parent
REPO='OpenAEC-Foundation/open-office-studio'
APP='460c5dd9fb22db337cbfcb00f49d68a88cb253d1'
TREE='81857cb3072bd83259e61a71314b2f33e4ea312a'
VERSION='2026.49.6'
BRANCH='codex/mac-release-496-qualification-20261204'
WORKFLOW='.github/workflows/release.yml'
SIGNATURE_MODE='DEVELOPER_ID_NOTARIZED_RELEASE_AS_IS'
CASES=['writer-word-delete']
NATIVE_JOB_NAME='Mac released49.6 native Writer'
HARD_END=datetime(2026,12,4,14,40,tzinfo=timezone.utc).timestamp()
FORBIDDEN=['allowBuild','allowMain','allowTag','allowPublish','allowRetry','allowFeedbackSubmit','allowCIUnsealedFunctional','allowResign','allowQuarantineChange','allowPrivacyGrant','allowDirectAppExecutable','allowDebuggerAttach']

def require(value,message):
    if not value:raise ValueError(message)
def sha(raw):return hashlib.sha256(raw).hexdigest()
def digest(path):
    value=hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):value.update(block)
    return value.hexdigest()
def write_json(path,value):
    p=Path(path);p.parent.mkdir(parents=True,exist_ok=True)
    with p.open('xb') as f:f.write((json.dumps(value,ensure_ascii=False,indent=2)+'\n').encode())
def under(path,root):
    p=Path(path).resolve();r=Path(root).resolve()
    require(p!=r and p.is_relative_to(r),'Path escaped own root');return p
def git(root,*args):return subprocess.check_output(['git','-C',str(root),*args],text=True).strip()
def pins():return json.loads((HERE/'pins.json').read_bytes())
def canonical(value):return json.dumps(value,sort_keys=True,separators=(',',':'))
def utc(value):
    require(isinstance(value,str),'UTC timestamp required')
    d=datetime.fromisoformat(value.replace('Z','+00:00'));require(d.utcoffset() is not None,'Explicit timezone required')
    return d.astimezone(timezone.utc).timestamp()
def safe_env(nonce=None):
    env={k:os.environ[k] for k in ['HOME','USER','LOGNAME','PATH','TMPDIR','RUNNER_TEMP','__CF_USER_TEXT_ENCODING'] if k in os.environ}
    env.update(LANG='en_US.UTF-8',LC_CTYPE='UTF-8',GITHUB_ACTIONS='true')
    if nonce:env['OOS_MAC496_NATIVE_ALLOW']=nonce
    return env

def validate_request(a,env,root,now=None,verify_git=True):
    now=time.time() if now is None else now;p=pins()
    require(p['implementedCases']==CASES and [r['role'] for r in p['fixtures']]==['writer'] and set(p['caseBasenames'])=={'writer'},'Writer-only frozen scope differs')
    require(a.get('approved') is True and a.get('stage')=='native','Disabled request')
    require(all(a.get(k) is True for k in ['allowNative','allowHost','allowDownload']),'Explicit current native allocation required')
    require(all(a.get(k) is False for k in FORBIDDEN),'Forbidden authority or missing explicit denial')
    require(a.get('signatureQualificationMode')==SIGNATURE_MODE,'No CI/unsigned signature fallback')
    require(a.get('appCommit')==APP and a.get('appTree')==TREE and a.get('version')==VERSION,'Wrong application identity')
    require(a.get('cases')==CASES and canonical(a.get('package'))==canonical(p['package']),'Wrong implemented cases or exact public package')
    require(a.get('passiveFocusContract',V1) in VERSIONS,'Unknown explicit passive focus contract')
    require(isinstance(a.get('userConsent'),str) and len(a['userConsent'].strip())>=20,'Current literal scope authority required')
    require(re.fullmatch('[a-f0-9]{32}',a.get('nonce','')) is not None,'Fresh nonce required')
    issued,expiry=utc(a.get('issuedUTC')),utc(a.get('expiresUTC'))
    require(issued<=now<expiry<=HARD_END and 0<expiry-issued<=3600,'Expired/excessive/date-bound request')
    require(now+1200<=HARD_END,'No full20min slot remains before15:40CET cleanup end')
    require(env.get('GITHUB_ACTIONS')=='true' and env.get('GITHUB_REPOSITORY')==REPO,'Own CI only')
    require(env.get('GITHUB_ACTOR')==p['allowedActor']=='jungle-diff' and env.get('GITHUB_EVENT_NAME')=='workflow_dispatch' and env.get('GITHUB_RUN_ATTEMPT')=='1','Wrong actor/event/attempt')
    require(env.get('GITHUB_REF')=='refs/heads/'+BRANCH and env.get('GITHUB_WORKFLOW_REF')==REPO+'/'+WORKFLOW+'@refs/heads/'+BRANCH,'Wrong frozen workflow ref')
    require(re.fullmatch('[a-f0-9]{40}',a.get('producerCommit','')) is not None and a['producerCommit']==env.get('GITHUB_SHA')==env.get('GITHUB_WORKFLOW_SHA'),'Consumer/workflow commit differs')
    raw=(HERE/'files.json').read_bytes();require(sha(raw)==a.get('filesManifestSha256'),'Wrong immutable manifest')
    for name,h in json.loads(raw).items():
        f=under(Path(root)/name,root);require(f.is_file() and not f.is_symlink() and digest(f)==h,'Changed consumer file: '+name)
    require(digest(Path(root)/WORKFLOW)==a.get('workflowSha256'),'Wrong workflow bytes')
    if verify_git:
        require(git(root,'rev-parse','HEAD')==a['producerCommit'] and git(root,'rev-parse','HEAD^{tree}')==a.get('producerTree'),'Consumer Git source differs')
        require(not git(root,'status','--porcelain','--untracked-files=no'),'Dirty consumer checkout')
    return p

def validate_app(root):
    require(git(root,'rev-parse','HEAD')==APP and git(root,'rev-parse','HEAD^{tree}')==TREE,'Wrong application source checkout')
    require(not git(root,'status','--porcelain','--untracked-files=no'),'Dirty application checkout')
    require(json.loads((Path(root)/'package.json').read_bytes())['version']==VERSION,'Wrong application version')
    for row in pins()['fixtures']:
        f=under(Path(root)/row['path'],root);require(f.stat().st_size==row['bytes'] and digest(f)==row['sha256'],'Changed immutable fixture')

def api(path,token):
    prefix='repos/'+REPO+'/'
    require(path.startswith(prefix) and path[len(prefix):].startswith(('actions/','releases/','git/')),'Own read-only metadata only')
    request=urllib.request.Request('https://api.github.com/'+path,headers={'Authorization':'Bearer '+token,'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2026-03-10'},method='GET')
    with urllib.request.urlopen(request,timeout=30) as response:
        raw=response.read(2*1024*1024+1);require(len(raw)<=2*1024*1024,'Bounded metadata required');return json.loads(raw)

def release_metadata(values):
    p=pins()['package'];release,tag,annotated,asset,run,jobs,artifacts=[values[n] for n in ['release','tag','annotated','asset','run','jobs','artifacts']]
    require(release['id']==p['releaseId'] and release['tag_name']==p['tag'] and release['target_commitish']==APP and release['draft'] is False and release['prerelease'] is False and release['published_at'],'Wrong public release')
    require(tag['ref']=='refs/tags/'+p['tag'] and tag['object']['type']=='tag' and tag['object']['sha']==annotated['sha']==p['tagObject'],'Wrong annotated tag object')
    require(annotated['tag']==p['tag'] and annotated['object']['type']=='commit' and annotated['object']['sha']==APP,'Wrong peeled release source')
    matches=[a for a in release['assets'] if a['id']==p['assetId'] or a['name']==p['name']]
    require(len(matches)==1,'Ambiguous public asset')
    for a in [asset,matches[0]]:
        require(type(a['id']) is int and a['id']==p['assetId'] and a['name']==p['name'] and type(a['size']) is int and a['size']==p['bytes'] and a['digest']=='sha256:'+p['sha256'] and a['state']=='uploaded' and a['browser_download_url']==p['url'],'Changed exact public DMG')
    require(run['id']==p['runId'] and type(run['run_attempt']) is int and run['run_attempt']==1 and run['head_sha']==APP and run['path']=='.github/workflows/release.yml' and run['event']=='push' and run['status']=='completed' and run['conclusion']=='success' and run['repository']['full_name']==REPO,'Wrong successful release producer')
    require(jobs['total_count']<=100 and artifacts['total_count']<=100,'Unqualified metadata pagination')
    matches=[j for j in jobs['jobs'] if j['id']==p['jobId']]
    require(len(matches)==1,'Unique Mac producer job required');job=matches[0]
    require(job['run_id']==p['runId'] and type(job['run_attempt']) is int and job['run_attempt']==1 and job['conclusion']=='success' and job['status']=='completed','Own Mac producer not successful')
    gates=[]
    for name in ['Ondertekening beschikbaar','Pakket bouwen (macOS, ondertekend en genotariseerd)','DMG-inhoud en ondertekening controleren (macOS)','Writer, Spreadsheet en Presentation bewerken, opslaan en heropenen','Run actions/upload-artifact@v4']:
        s=[s for s in job['steps'] if s['name']==name];require(len(s)==1 and s[0]['conclusion']=='success','Missing own producer gate: '+name);gates.append(s[0])
    require(len([s for s in job['steps'] if s['name']=='Pakket bouwen (onondertekend)' and s['conclusion']=='skipped'])==1,'Unsigned producer cannot substitute')
    parents=[a for a in artifacts['artifacts'] if a['name']=='uitgave-macOS'];require(len(parents)==1,'Unique producer parent required');parent=parents[0]
    require(parent['id']==p['parentArtifactId'] and parent['size_in_bytes']==p['parentBytes'] and parent['digest']=='sha256:'+p['parentSha256'] and parent['workflow_run']['id']==p['runId'] and parent['workflow_run']['head_sha']==APP,'Wrong publisher input metadata')
    upload=gates[-1]
    require(max(utc(s['completed_at']) for s in gates[:-1])<=utc(upload['started_at'])<=utc(upload['completed_at'])<=utc(job['completed_at']),'Wrong producer gate/upload bounds')
    require(utc(upload['started_at'])<=utc(parent['created_at'])<=utc(job['completed_at']),'Parent registration outside own job')
    return {'release':release,'tag':tag,'annotated':annotated,'asset':asset,'run':run,'job':job,'parentMetadata':parent,'nativeUIAcceptance':False,'wholePackageRead':False}

def live_metadata(token):
    p=pins()['package'];prefix='repos/'+REPO+'/';base=prefix+'actions/runs/'+str(p['runId'])
    routes={'release':prefix+'releases/tags/'+p['tag'],'tag':prefix+'git/ref/tags/'+p['tag'],'annotated':prefix+'git/tags/'+p['tagObject'],'asset':prefix+'releases/assets/'+str(p['assetId']),'run':base+'/attempts/1','jobs':base+'/attempts/1/jobs?per_page=100','artifacts':base+'/artifacts?per_page=100'}
    # GETs only; no retry or state-changing endpoint exists in this consumer.
    values={name:api(path,token) for name,path in routes.items()}
    return release_metadata(values)
