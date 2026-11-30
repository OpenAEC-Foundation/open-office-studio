"""Disabled root-owned joint adapter. Never builds another Suite or creates a clock."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time

BASE = Path(__file__).resolve().parent
PRODUCER = '89e605584eb9016c8bab2c43f4d99854affb9273'
CONSUMER = 'afb59e8886e2e43c9de7d20b398c71d552c4e426'
C2 = 'fe4796f778524115e3769fcb88059b0588684d52'
CAPS = dict(setup=360000, build=240000, consumers=360000, audit=60000)

def digest(raw): return hashlib.sha256(raw).hexdigest()
def read(path): return json.loads(Path(path).read_bytes())
def require(value, message):
    if not value: raise ValueError(message)
def git(root, *args): return subprocess.check_output(['git', *args], cwd=root, text=True).strip()

def validate_request(r):
    require(r.get('schema') == 'joint-c2-admin-v1', 'Unknown admin schema')
    require(r.get('executionApproved') is True and r.get('reviewApproved') is True, 'Disabled: root review/allocation pending')
    require(re.fullmatch('[a-f0-9]{32}', r.get('nonce') or '') is not None, 'Fresh nonce required')
    require(bool(r.get('reference')), 'Concrete root allocation reference required')
    for role, source in [('application', C2), ('producer', PRODUCER), ('consumer', CONSUMER)]:
        require(r[role]['source'] == source, role + ' source changed')
    for role in ['application', 'producer', 'consumer', 'admin']:
        require(re.fullmatch('[a-f0-9]{40}', r[role].get('source') or '') is not None, 'Missing source '+role)
        require(re.fullmatch('[a-f0-9]{40}', r[role].get('tree') or '') is not None, 'Missing tree '+role)
    for field in ['reviewReceiptSha256', 'filesSha256']:
        require(re.fullmatch('[a-f0-9]{64}', r['admin'].get(field) or '') is not None, 'Missing admin review/files binding')
    path=Path(r['admin'].get('reviewReceiptPath') or '')
    require(not path.is_absolute() and '..' not in path.parts and path.parts[:2]==('qa','joint-c2'), 'Unsafe/missing admin review receipt')
    require(r['cache'].get('reviewApproved') is True, 'No qualified cache allocation')
    for field in ['key', 'manifestSha256']:
        require(bool(r['cache'].get(field)), 'Missing cache '+field)
    require(re.fullmatch('[a-f0-9]{64}', r['cache']['manifestSha256']) is not None, 'Cache manifest digest')
    return r

def validate_clock(c, r, env=os.environ, now=None):
    now = int(time.time()*1000) if now is None else now
    require(c['schema'] == 'chord380-absolute-budget-v2' and c['profile'] == 'joint20', 'Wrong clock')
    require(c['phaseCapsMs'] == CAPS, 'Changed phase caps')
    for k, minute in [('workStopAtMs',17), ('cleanupStopAtMs',19), ('uploadStopAtMs',20)]:
        require(c[k] == c['startedAtMs']+minute*60000, 'Changed absolute deadline')
    require(c['startedAtMs'] <= now < min(c['workStopAtMs'], c['startedAtMs']+CAPS['setup']), 'Original setup deadline exhausted')
    require(c['source'] == r['application']['source'] and c['tree'] == r['application']['tree'], 'Wrong C2 clock')
    require(c['harnessSource'] == r['producer']['source'] and c['harnessTree'] == r['producer']['tree'], 'Wrong producer clock')
    require(c['runId'] == env['GITHUB_RUN_ID'] and c['attempt'] == env['GITHUB_RUN_ATTEMPT'] == '1', 'Fresh attempt1 required')
    require(r['expiresAtEpochMs'] == c['uploadStopAtMs'], 'Allocation expiry must equal original +20min')
    return c

def verify_checkout(root, pin):
    require(git(root, 'status', '--porcelain') == '', 'Dirty checkout '+str(root))
    require(git(root, 'rev-parse', 'HEAD') == pin['source'], 'Wrong HEAD')
    require(git(root, 'rev-parse', 'HEAD^{tree}') == pin['tree'], 'Wrong tree')

def verify_manifest(root, path, expected):
    raw = (root/path).read_bytes(); require(digest(raw)==expected, 'Manifest digest changed')
    data = json.loads(raw)
    for name, sha in data['files'].items():
        p = Path(name)
        require(not p.is_absolute() and '..' not in p.parts and p.parts[0] in ['qa', '.github'], 'Unsafe helper path')
        target = root/p
        require(target.is_file() and not target.is_symlink(), 'Helper must be regular file')
        require(digest(target.read_bytes())==sha, 'Helper bytes changed: '+name)
    return data

def inventory(root):
    require(root.is_dir() and not root.is_symlink(), 'Cache directory missing/linked')
    result = {}
    for p in sorted(root.rglob('*')):
        require(not p.is_symlink(), 'Cache symlink')
        if p.is_file():
            b=p.read_bytes(); result[p.relative_to(root).as_posix()]=dict(size=len(b),sha256=digest(b))
        else: require(p.is_dir(), 'Special cache entry')
    return result

def restore_cache(cache, app, expected):
    raw=(cache/'manifest.json').read_bytes(); require(digest(raw)==expected, 'Wrong qualified cache manifest')
    m=json.loads(raw); require(m['schema']=='joint-c2-prerequisite-cache-v1', 'Unknown cache contract')
    actual=inventory(cache/'files'); require(actual==m['files'], 'Cache files missing/extra/changed')
    roots=['.local/lettertypen-cache', '.local/woordenboeken-cache', '.local/spelling-wasm']
    require(all(any(n.startswith(prefix+'/') for n in actual) for prefix in roots), 'All three cache families required')
    for name in actual:
        require(any(name.startswith(prefix+'/') for prefix in roots), 'Unapproved cache path')
    for prefix in roots:
        target=app/prefix; require(not target.exists(), 'Fresh application cache required')
        target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copytree(cache/'files'/prefix,target)
    return m

def provision_command(args, name):
    """Only two explicit reviewed admin command deltas; never edit producer bytes."""
    args=list(args)
    if name=='app-fetch':
        require(args[:6]==['git','-c','credential.helper=','fetch','--no-tags','origin'] and len(args)==7 and args[6]==C2, 'Unexpected producer fetch')
        args.insert(5,'--depth=1')
    if name=='chromium':
        require(args==['pnpm','exec','playwright','install','chromium'], 'Unexpected Chromium installer')
        args.insert(4,'--with-deps')
    return args

def counter_request(template, r, clock, roots):
    app, producer, consumer = roots
    out=app/'.local/chord380-optimized-office'
    receipt=(Path(str(out)+'.build.json')).read_bytes()
    envelope_raw=(Path(str(out)+'.office-envelope.json')).read_bytes(); envelope=json.loads(envelope_raw)
    wrapper='qa/sxc-chord-render/optimized/build-app.mjs'
    review='qa/sxc-chord-render/optimized/review-manifest.json'
    allocation=(app/'.local/chord380-approved.json').read_bytes()
    expected=dict(schema='chord380-optimized-office-build-v2',variant='office',route='/office/',source=r['application']['source'],tree=r['application']['tree'],
        producer={k:r['producer'][k] for k in ['source','tree']},
        execution=dict(runId=clock['runId'],attempt=clock['attempt'],workflowHead=os.environ['GITHUB_SHA'],workflowRef=os.environ['GITHUB_WORKFLOW_REF'],jobName=os.environ['GITHUB_JOB']),
        allocationSha256=digest(allocation),budgetSha256=digest(Path(os.environ['CHORD380_BUDGET']).read_bytes()),receiptSha256=digest(receipt),
        wrapperSha256=digest((producer/wrapper).read_bytes()),builderSha256=digest((app/'scripts/writer-proefbuild.mjs').read_bytes()),scope='Separate reviewed QA producer; exact C2 Suite frontend only')
    require(envelope==expected, 'Actual producer envelope not the reviewed complete contract')
    q=json.loads(json.dumps(template))
    q['allocation']=dict(executionApproved=True,reviewApproved=True,reference=r['reference'],nonce=r['nonce'],expiresAt=time.strftime('%Y-%m-%dT%H:%M:%S',time.gmtime(clock['uploadStopAtMs']/1000))+'.%03dZ'%(clock['uploadStopAtMs']%1000))
    q['c2']={k:r['application'][k] for k in ['source','tree']}
    q['qa'].update(r['consumer']); q['qa']['filesPath']='qa/default-template27/optimized/consumer-files.json'
    q['producer']=dict(root=str(producer),source=r['producer']['source'],tree=r['producer']['tree'],wrapperPath=wrapper,wrapperSha256=expected['wrapperSha256'],reviewPath=review,reviewSha256=digest((producer/review).read_bytes()))
    q['build'].update(appRoot=str(app),receiptSha256=digest(receipt),envelopeSha256=digest(envelope_raw),verifierSha256=expected['builderSha256'],envelopeContractReviewed=True,expectedEnvelope=expected)
    q['output']['root']=str(consumer/'.local/joint-c2-default27')
    q['deadlines']=dict(zip(['jobStartEpochMs','workDeadlineEpochMs','cleanupDeadlineEpochMs','uploadDeadlineEpochMs'],[clock[k] for k in ['startedAtMs','workStopAtMs','cleanupStopAtMs','uploadStopAtMs']]))
    q['supervision'].update(contractReviewed=True,wrapperSha256=digest((producer/q['supervision']['wrapperPath']).read_bytes()),budgetModuleSha256=digest((producer/q['supervision']['budgetModulePath']).read_bytes()),budgetSha256=expected['budgetSha256'],runId=clock['runId'],attempt=clock['attempt'])
    return q

def main(request_path):
    require(sys.platform=='linux' and os.environ.get('GITHUB_ACTIONS')=='true' and os.environ.get('RUNNER_ENVIRONMENT')=='github-hosted', 'Disposable Linux CI only')
    r=validate_request(read(request_path)); workspace=Path(os.environ['GITHUB_WORKSPACE']).resolve()
    admin=BASE.parents[1]; producer=workspace/'qa-producer'; consumer=workspace/'qa-consumer'
    for root,role in [(admin,'admin'),(producer,'producer'),(consumer,'consumer')]: verify_checkout(root,r[role])
    verify_manifest(admin,'qa/joint-c2/files.json',r['admin']['filesSha256'])
    require(digest((admin/r['admin']['reviewReceiptPath']).read_bytes())==r['admin']['reviewReceiptSha256'], 'Missing exact independent root review receipt')
    verify_manifest(consumer,'qa/default-template27/optimized/consumer-files.json',r['consumer']['filesSha256'])
    clockpath=workspace/'.chord380-supervisor/absolute-clock.json'
    require(Path(os.environ['CHORD380_BUDGET']).resolve()==clockpath, 'Wrong original clock path')
    c=validate_clock(read(clockpath),r)
    # Qualify every existing producer/runtime input BEFORE importing Python helper.
    review_raw=(producer/'qa/sxc-chord-render/optimized/review-manifest.json').read_bytes()
    require(digest(review_raw)==r['producer']['reviewManifestSha256'], 'Producer review manifest changed')
    review=json.loads(review_raw)
    for name,sha in review['inputs']['producer'].items(): require(digest((producer/name).read_bytes())==sha, 'Producer input changed '+name)
    require(digest((producer/'qa/sxc-chord-render/optimized/supervisor.py').read_bytes())==r['producer']['supervisorSha256'], 'Supervisor pin')
    spec=importlib.util.spec_from_file_location('reviewed_joint_supervisor',producer/'qa/sxc-chord-render/optimized/supervisor.py')
    module=importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
    raw_stage=module.run_stage; app=workspace/'application'; logs=workspace/'.chord380-supervisor'
    os.environ.update(CHORD380_REPOSITORY_URL=os.environ['GITHUB_SERVER_URL']+'/'+os.environ['GITHUB_REPOSITORY']+'.git', MANIFEST_SHA=r['producer']['reviewManifestSha256'])
    def guarded_stage(args,cwd,name,clock,logs,env=None,stage_stop=None):
        if name=='frontend': require((logs/'prerequisites.json').is_file(), 'No successful cache/tool qualification')
        actual=provision_command(args,name)
        result=raw_stage(actual,cwd,name,clock,logs,env,stage_stop)
        if name=='app-checkout':
            verify_checkout(app,r['application'])
            for path,sha in review['inputs']['application'].items(): require(digest((app/path).read_bytes())==sha, 'C2 prerequisite source changed '+path)
            # Files come ONLY from exact approved cache, never another app checkout.
            raw_stage([sys.executable,'-B',str(BASE/'admin.py'),'--cache-worker',str(workspace/'.joint-cache'),str(app),r['cache']['manifestSha256']],app,'cache-restore',clock,logs,env,stage_stop)
        if name=='chromium':
            raw_stage([shutil.which('node'),str(BASE/'prerequisites.mjs'),str(app),r['cache']['manifestSha256']],app,'prerequisites',clock,logs,env,stage_stop)
        return result
    module.run_stage=guarded_stage
    def consumer_callback(stage,app,qa,clock,report):
        require(qa==producer, 'Wrong producer root')
        q=counter_request(read(consumer/'qa/default-template27/optimized/request.disabled.json'),r,clock,(app,producer,consumer))
        path=logs/'counter27-request.json'
        with path.open('x') as f: json.dump(q,f,indent=2)
        stage([shutil.which('node'),str(consumer/'qa/default-template27/optimized/run.mjs'),str(path)],app,'counter27-consumer',phase='consumers')
    return module.main(counter27_stage=consumer_callback)

if __name__=='__main__':
    try:
        if len(sys.argv)==5 and sys.argv[1]=='--cache-worker':
            require(sys.platform=='linux' and os.environ.get('GITHUB_ACTIONS')=='true' and re.fullmatch('[a-f0-9]{32}',os.environ.get('CHORD380_SCOPE','')) is not None,'Only owned supervised cache worker')
            restore_cache(Path(sys.argv[2]),Path(sys.argv[3]),sys.argv[4]); raise SystemExit(0)
        require(len(sys.argv)==2,'Usage: admin.py <root runtime request>')
        raise SystemExit(main(sys.argv[1]))
    except Exception as error:
        print('NOT_STARTED_OR_FAILED: '+str(error),file=sys.stderr); raise SystemExit(3)
