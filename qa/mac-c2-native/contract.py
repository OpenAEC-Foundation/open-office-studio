"""Read-only C2 source/request/artifact gates; no dispatch or app launch."""
from pathlib import Path
from datetime import datetime, timezone
import hashlib, json, os, re, subprocess, time, urllib.request, urllib.error

HERE = Path(__file__).resolve().parent
REPO = "OpenAEC-Foundation/open-office-studio"
APP = "9a9bdbab5692ea444030a2e8e5ba7a9be7e58280"
TREE = "10d9689f84d53f30118a1a5f06a8dd086a5d9854"
BRANCH = "codex/mac-c3-planner-transport-20261130"
CI_MODE = "UNSEALED_BUNDLE_SIGNATURE_FAIL_CI_AS_IS_FUNCTIONAL_ONLY"
WORKFLOW = ".github/workflows/release.yml"
PACKAGE_MODE = "C3_EXACT_PARENT_MEMBER_DERIVED_DMG"
CASES = ["writer-word-delete", "presentation-word-delete", "feedback-local-cancel"]
HARD_END = datetime(2026,11,30,14,25,tzinfo=timezone.utc).timestamp()

def require(ok, why):
    if not ok: raise ValueError(why)
def sha(raw): return hashlib.sha256(raw).hexdigest()
def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
    return h.hexdigest()
def write_json(path, data):
    p=Path(path);p.parent.mkdir(parents=True,exist_ok=True)
    with p.open('xb') as f:f.write((json.dumps(data,ensure_ascii=False,indent=2)+'\n').encode())
def under(path, root):
    p=Path(path).resolve();r=Path(root).resolve()
    require(p!=r and p.is_relative_to(r),'Path escaped own root');return p
def git(root,*args):return subprocess.check_output(['git','-C',str(root),*args],text=True).strip()
def utc(value):
    require(isinstance(value,str),'Missing UTC timestamp')
    d=datetime.fromisoformat(value.replace('Z','+00:00'));require(d.utcoffset() is not None,'Timezone required')
    return d.astimezone(timezone.utc).timestamp()
def pins():return json.loads((HERE/'pins.json').read_bytes())
def safe_env(nonce=None):
    names=['HOME','USER','LOGNAME','PATH','TMPDIR','RUNNER_TEMP','__CF_USER_TEXT_ENCODING']
    e={k:os.environ[k] for k in names if k in os.environ}
    e.update(LANG='en_US.UTF-8',LC_CTYPE='UTF-8',GITHUB_ACTIONS='true')
    if nonce:e['OOS_C1_NATIVE_ALLOW']=nonce
    return e
def validate_request(a, env, root, now=None, verify_git=True):
    now=time.time() if now is None else now
    p=pins()
    require(a.get('approved') is True and a.get('stage')=='native','Disabled request')
    require(a.get('packageQualificationMode')==PACKAGE_MODE,'Explicit C3 exact-parent/member derived-DMG mode required')
    require(a.get('signatureQualificationMode')==CI_MODE and a.get('allowCIUnsealedFunctional') is True,'Explicit CI-as-is signing FAIL qualification required')
    require(all(a.get(k) is True for k in ['allowNative','allowHost','allowDownload']),'Explicit C2 native allocation required')
    require(all(a.get(k) is False for k in ['allowBuild','allowMain','allowPublish','allowRetry','allowFeedbackSubmit','allowResign','allowQuarantineChange','allowPrivacyGrant','allowDirectAppExecutable']),'Forbidden authority')
    require(a.get('appCommit')==APP and a.get('appTree')==TREE and a.get('version')=='2026.48.2','Wrong C2 app')
    require(a.get('cases')==CASES,'Only explicitly implemented baseline cases; C2 extended coverage remains OPEN')
    require(isinstance(a.get('userConsent'),str) and len(a['userConsent'].strip())>=20,'Literal consent required')
    require(re.fullmatch('[a-f0-9]{32}',a.get('nonce','')) is not None,'Fresh nonce required')
    issued,expiry=utc(a.get('issuedUTC')),utc(a.get('expiresUTC'))
    require(issued<=now<expiry and 0<expiry-issued<=3600 and expiry<=HARD_END,'Expired/excessive/deadline request')
    require(now+20*60<=HARD_END,'No full bounded Mac slot remains before cleanup/handoff deadline')
    require(env.get('GITHUB_ACTIONS')=='true' and env.get('GITHUB_REPOSITORY')==REPO,'Own CI only')
    require(env.get('GITHUB_ACTOR')=='jungle-diff' and env.get('GITHUB_EVENT_NAME')=='workflow_dispatch' and env.get('GITHUB_RUN_ATTEMPT')=='1','Sole integration dispatcher, explicit attempt1 only')
    require(env.get('GITHUB_REF')=='refs/heads/'+BRANCH and env.get('GITHUB_WORKFLOW_REF')==REPO+'/'+WORKFLOW+'@refs/heads/'+BRANCH,'Frozen workflow ref required')
    require(a.get('producerCommit')==env.get('GITHUB_SHA') and re.fullmatch('[a-f0-9]{40}',a.get('producerCommit','')),'Consumer source differs')
    require(env.get('GITHUB_WORKFLOW_SHA')==a['producerCommit'],'Workflow definition source differs')
    manifest=(HERE/'files.json').read_bytes()
    require(sha(manifest)==a.get('filesManifestSha256'),'Wrong consumer file manifest')
    for name,h in json.loads(manifest).items():
        f=under(Path(root)/name,root);require(not f.is_symlink() and f.is_file() and digest(f)==h,'Changed consumer file: '+name)
    require(digest(Path(root)/WORKFLOW)==a.get('workflowSha256'),'Wrong workflow bytes')
    if verify_git:
        require(git(root,'rev-parse','HEAD')==a['producerCommit'] and git(root,'rev-parse','HEAD^{tree}')==a.get('producerTree'),'Consumer Git pin differs')
        require(not git(root,'status','--porcelain','--untracked-files=no'),'Dirty consumer checkout')
    require(p.get('packageReady') is True and a.get('package')==p.get('package'),'C2 package not independently frozen yet')
    require(re.fullmatch('[a-f0-9]{64}',p['package'].get('zipSha256','')) is not None,'Actual Office ZIP hash required')
    require(re.fullmatch('[a-f0-9]{64}',p['package'].get('reportZipSha256','')) is not None,'Actual package report hash required')
    return p
def validate_app(root):
    require(git(root,'rev-parse','HEAD')==APP and git(root,'rev-parse','HEAD^{tree}')==TREE,'Wrong APP checkout')
    require(not git(root,'status','--porcelain','--untracked-files=no'),'Dirty APP checkout')
    for row in pins()['fixtures']:
        if row['source']==APP:
            f=under(Path(root)/row['path'],root);require(digest(f)==row['sha256'],'Wrong immutable C2 fixture')
    require(json.loads((Path(root)/'package.json').read_bytes())['version']=='2026.48.2','Wrong APP version')
def api(path,token):
    require(path.startswith('repos/'+REPO+'/actions/'),'Own read-only Actions only')
    r=urllib.request.Request('https://api.github.com/'+path,headers={'Authorization':'Bearer '+token,'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2026-03-10'})
    with urllib.request.urlopen(r,timeout=40) as response:return json.load(response)
def package_metadata(run,jobs,artifacts,expected,now=None):
    now=time.time() if now is None else now
    require(run.get('id')==expected['runId'] and run.get('run_attempt')==expected['attempt']==1,'Wrong producer run/attempt')
    require(run.get('head_sha')==APP and run.get('path')=='.github/workflows/desktop.yml','Wrong C2 producer source/workflow')
    require(run.get('event')==expected['event'] and run.get('head_branch')==expected['branch'],'Wrong actual producer event/ref')
    require(run.get('repository',{}).get('full_name')==REPO and run.get('head_repository',{}).get('full_name')==REPO,'Foreign producer')
    found=[j for j in jobs if j.get('id')==expected['jobId']]
    require(len(found)==1,'Unique Mac job required');job=found[0]
    require(job.get('run_id')==expected['runId'] and job.get('run_attempt')==1 and job.get('head_sha',APP)==APP and job.get('status')=='completed' and job.get('conclusion')=='success','Own Mac producer job not SUCCESS')
    gates=[]
    for name in ['macOS-pakket bouwen','Werkelijke macOS-bundelidentiteit en handtekening vastleggen','Bestandskoppelingen in de gebouwde macOS-app controleren','Bestanden native via macOS openen bij starten en in de draaiende app']:
        s=[s for s in job['steps'] if s['name']==name];require(len(s)==1 and s[0]['conclusion']=='success','Missing own platform gate: '+name);gates.append(s[0])
    result={}
    for prefix,name,upload in [('','open-office-studio-macOS','Run actions/upload-artifact@v4'),('report','pakketcontrole-macOS','Pakketrapport bewaren')]:
        candidates=[x for x in artifacts if x.get('name')==name]
        require(len(candidates)==1,'Missing/duplicate C2 artifact: '+name);artifact=candidates[0]
        key=lambda tail: prefix+tail[0].upper()+tail[1:] if prefix else tail
        require(artifact.get('id')==expected[key('artifactId')] and artifact.get('size_in_bytes')==expected[key('zipBytes')],'Wrong artifact ID/size')
        require(artifact.get('digest')=='sha256:'+expected[key('zipSha256')] and artifact.get('expired') is False and utc(artifact['expires_at'])>now,'Wrong/expired artifact digest')
        require(artifact.get('workflow_run',{}).get('id')==expected['runId'] and artifact['workflow_run'].get('head_sha')==APP,'Wrong artifact provenance')
        steps=[s for s in job['steps'] if s['name']==upload]
        require(len(steps)==1 and steps[0]['conclusion']=='success','Missing unique successful upload')
        created=utc(artifact['created_at'])
        gate_end=max(utc(s['completed_at']) for s in gates)
        upload_start=utc(steps[0]['started_at']);upload_end=utc(steps[0]['completed_at']);job_end=utc(job['completed_at'])
        require(gate_end<=upload_start<=upload_end<=job_end,'Own successful upload must follow all package gates within its job')
        require(max(gate_end,upload_start)<=created<=job_end,'Artifact precedes own gates/upload or outlives own job')
        result[prefix or 'office']=artifact
    # Other platform status is deliberately not an additional Mac dependency.
    return {'run':run,'job':job,'artifacts':result,'otherPlatformsRequired':False}
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args):return None
def download(artifact_id,size,expected_sha,target,token,until):
    r=urllib.request.Request('https://api.github.com/repos/'+REPO+'/actions/artifacts/'+str(artifact_id)+'/zip',headers={'Authorization':'Bearer '+token,'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2026-03-10'})
    try:urllib.request.build_opener(NoRedirect).open(r,timeout=40);raise ValueError('Expected official archive redirect')
    except urllib.error.HTTPError as e:
        require(e.code==302,'Archive API did not redirect');location=e.headers.get('Location','')
    require(location.startswith('https://') and '@' not in location.split('/',3)[2],'Unsafe archive location')
    count=0
    with urllib.request.urlopen(urllib.request.Request(location),timeout=60) as response,Path(target).open('xb') as out:
        for block in iter(lambda:response.read(1024*1024),b''):
            require(time.time()<until,'Download work reserve exhausted');count+=len(block);require(count<=size,'Archive exceeds official size');out.write(block)
    require(count==size and digest(target)==expected_sha,'Whole archive hash/size differs')
