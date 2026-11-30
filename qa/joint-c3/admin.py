"""Disabled root-owned joint adapter. Uses one C3 Suite producer and never creates a replacement clock."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import time
import zipfile

BASE = Path(__file__).resolve().parent
PRODUCER = '1ae258fb44e57b9341888df48ab4d90c4aee270a'
CONSUMER = 'b6eb651b202c343b34f3dd06f0381e8e9fe551b0'
APP = '9a9bdbab5692ea444030a2e8e5ba7a9be7e58280'
CAPS = dict(setup=360000, build=240000, consumers=360000, audit=60000)
REGISTERED_REF = 'OpenAEC-Foundation/open-office-studio/.github/workflows/office-tab-focus.yml@refs/heads/codex/joint-c3-browser-admin-20261130'

def digest(raw): return hashlib.sha256(raw).hexdigest()
def read(path): return json.loads(Path(path).read_bytes())
def require(value, message):
    if not value: raise ValueError(message)
def git(root, *args): return subprocess.check_output(['git', *args], cwd=root, text=True).strip()

def start_gate(r, env, now):
    require(r.get('executionApproved') is True and r.get('reviewApproved') is True, 'Disabled root allocation')
    require(env.get('GITHUB_EVENT_NAME')=='workflow_dispatch' and env.get('GITHUB_ACTOR')=='jungle-diff' and env.get('GITHUB_RUN_ATTEMPT')=='1', 'Manual sole-actor attempt1 required')
    require(env.get('GITHUB_WORKFLOW_REF')==REGISTERED_REF, 'Wrong registered workflow/branch')
    require(env.get('GITHUB_REF')=='refs/heads/codex/joint-c3-browser-admin-20261130', 'Wrong execution ref')
    require(PRODUCER is not None and r.get('producer',{}).get('source')==PRODUCER, 'C3 producer pending or changed')
    require(env.get('WORKFLOW_SHA')==env.get('GITHUB_SHA')==r['admin']['source'] and re.fullmatch('[a-f0-9]{40}',env.get('WORKFLOW_SHA') or '') is not None, 'Workflow SHA/source mismatch')
    require(re.fullmatch('[a-f0-9]{32}',r.get('nonce') or '') is not None, 'Fresh 32hex nonce required')
    a=r.get('authority') or {}
    require(type(a.get('issuedAtEpochMs')) is int and type(a.get('startNotAfterEpochMs')) is int, 'Missing absolute root authority')
    require(0<=a['issuedAtEpochMs']<=now, 'Authority not yet issued')
    require(a['startNotAfterEpochMs']>=now+1200000, 'Less than original20min authority remains')
    return True

def validate_request(r):
    require(r.get('schema') == 'joint-c3-admin-v1', 'Unknown admin schema')
    require(r.get('executionApproved') is True and r.get('reviewApproved') is True, 'Disabled: root review/allocation pending')
    require(re.fullmatch('[a-f0-9]{32}', r.get('nonce') or '') is not None, 'Fresh nonce required')
    require(bool(r.get('reference')), 'Concrete root allocation reference required')
    require(PRODUCER is not None, 'C3 producer pending exact review')
    for role, source in [('application', APP), ('producer', PRODUCER), ('consumer', CONSUMER)]:
        require(r[role]['source'] == source, role + ' source changed')
    for role in ['application', 'producer', 'consumer', 'admin']:
        require(re.fullmatch('[a-f0-9]{40}', r[role].get('source') or '') is not None, 'Missing source '+role)
        require(re.fullmatch('[a-f0-9]{40}', r[role].get('tree') or '') is not None, 'Missing tree '+role)
    for field in ['reviewReceiptSha256', 'filesSha256']:
        require(re.fullmatch('[a-f0-9]{64}', r['admin'].get(field) or '') is not None, 'Missing admin review/files binding')
    path=Path(r['admin'].get('reviewReceiptPath') or '')
    require(not path.is_absolute() and '..' not in path.parts and path.parts[:2]==('qa','joint-c3'), 'Unsafe/missing admin review receipt')
    require(r['cache'].get('reviewApproved') is True, 'No qualified cache allocation')
    for field in ['manifestSha256']:
        require(bool(r['cache'].get(field)), 'Missing cache '+field)
    require(re.fullmatch('[a-f0-9]{64}', r['cache']['manifestSha256']) is not None, 'Cache manifest digest')
    provider=r['cache']['provider']
    for field in ['source','tree']: require(re.fullmatch('[a-f0-9]{40}',provider.get(field) or '') is not None,'Missing provider '+field)
    require(provider['source']=='fb34044e620f6dae85e19d4be8b223e671e2f030' and provider['tree']=='4a84b8bbb22f2f4ccaac0ea5e9602df2c27a9071','Provider frozen source/tree changed')
    for field in ['archiveSha256','embeddedManifestSha256','derivationReceiptSha256','originReceiptSha256']: require(re.fullmatch('[a-f0-9]{64}',provider.get(field) or '') is not None,'Missing provider '+field)
    require(provider['derivationReceiptSha256']=='48b77a75f470a5994d44f46d9cb274aead60420eaf4b1aef807b049f58ea4ed2','Only reviewed exact EOL receipt allowed')
    require(provider['originReceiptSha256']=='ff8eb692ca9291455d9a3a1a795fd627e03ded7909c17fe030c6261a2af97ac9','Original C1 WASM provenance required')
    for field in ['archivePath','manifestPath','derivationReceiptPath','originReceiptPath']:
        p=Path(provider.get(field) or '')
        require(not p.is_absolute() and '..' not in p.parts and len(p.parts)>2 and p.parts[0]=='qa','Unsafe provider path')
    for key,name in [('archivePath','private-c2-cache-663989181ec0cd4b.zip'),('manifestPath','joint-cache-manifest.original.json'),('derivationReceiptPath','eol-only-derivation.proposed.json'),('originReceiptPath','origin-c1-build-office.json')]:
        require(provider[key]=='qa/joint-c2-cache-provider-20261130/'+name,'Provider frozen path changed')
    require(isinstance(provider.get('archiveBytes'),int) and 0<provider['archiveBytes']<64000000,'Bounded exact archive size required')
    require(r['cache'].get('derivationReviewed') is True,'Explicit EOL-only cache derivation review required')
    require(provider['archiveSha256']=='79440c678a86db64b07761a4ebbedb8905d0b64a2e1b610254a3ac7f9d93fb39' and provider['archiveBytes']==11366529,'Only original110 cache ZIP allowed')
    require(provider['embeddedManifestSha256']=='d9beb586cb27efe9bbd41ad74853847363dd8c9808a0e07332b02b02c482c8a6','Original embedded provenance required')
    return r

def validate_clock(c, r, env=os.environ, now=None):
    now = int(time.time()*1000) if now is None else now
    require(c['schema'] == 'chord380-absolute-budget-v2' and c['profile'] == 'joint20', 'Wrong clock')
    require(c['phaseCapsMs'] == CAPS, 'Changed phase caps')
    for k, minute in [('workStopAtMs',17), ('cleanupStopAtMs',19), ('uploadStopAtMs',20)]:
        require(c[k] == c['startedAtMs']+minute*60000, 'Changed absolute deadline')
    require(c['startedAtMs'] <= now < min(c['workStopAtMs'], c['startedAtMs']+CAPS['setup']), 'Original setup deadline exhausted')
    require(c['source'] == r['application']['source'] and c['tree'] == r['application']['tree'], 'Wrong C3 clock')
    require(c['harnessSource'] == r['producer']['source'] and c['harnessTree'] == r['producer']['tree'], 'Wrong producer clock')
    require(c['runId'] == env['GITHUB_RUN_ID'] and c['attempt'] == env['GITHUB_RUN_ATTEMPT'] == '1', 'Fresh attempt1 required')
    require(r['expiresAtEpochMs'] == c['uploadStopAtMs'], 'Allocation expiry must equal original +20min')
    require(r['authority']['issuedAtEpochMs']<=c['startedAtMs'] and r['authority']['startNotAfterEpochMs']>=c['uploadStopAtMs'],'Original clock exceeds root authority')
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

def provider_file(root, name):
    relative=Path(name)
    require(not relative.is_absolute() and '..' not in relative.parts,'Unsafe provider file')
    current=root;require(current.is_dir() and not current.is_symlink(),'Provider root must be a real directory')
    for part in relative.parts:
        current=current/part;require(not current.is_symlink(),'Provider ancestor/file symlink')
    require(current.is_file(),'Provider input must be a regular file')
    return current

def restore_bundle(provider, app, cache_contract):
    """Exact reviewed provider bytes; no derived-key alias is performed here."""
    p=cache_contract['provider']
    raw=provider_file(provider,p['manifestPath']).read_bytes()
    require(digest(raw)==cache_contract['manifestSha256'],'Wrong external cache manifest')
    m=json.loads(raw);require(m['schema']=='joint-c2-prerequisite-cache-v1','Unknown provider manifest contract')
    require(digest(provider_file(provider,p['derivationReceiptPath']).read_bytes())==p['derivationReceiptSha256'],'EOL derivation receipt changed')
    archive=provider_file(provider,p['archivePath']);require(archive.stat().st_size==p['archiveBytes'],'Archive size changed')
    require(digest(archive.read_bytes())==p['archiveSha256'],'Archive hash changed')
    roots=['.local/lettertypen-cache','.local/woordenboeken-cache','.local/spelling-wasm']
    expected=m['files'];require(all(any(name.startswith(prefix+'/') for name in expected) for prefix in roots),'All cache roots required')
    require(all(isinstance(meta.get('size'),int) and 0<meta['size']<64000000 and re.fullmatch('[a-f0-9]{64}',meta.get('sha256','')) for meta in expected.values()) and sum(meta['size'] for meta in expected.values())<128000000,'Bounded exact payload inventory required')
    for name in expected:
        path=Path(name)
        require(not path.is_absolute() and '..' not in path.parts and '\\' not in name and any(name.startswith(prefix+'/') for prefix in roots),'Unsafe provider member')
    require(any(n.startswith('.local/spelling-wasm/663989181ec0cd4b/') for n in expected),'Original cache tree must be retained')
    require(not any(n.startswith('.local/spelling-wasm/f3518dadbbf2a045/') for n in expected),'Original archive must not silently supply a derived alias')
    for prefix in roots: require(not (app/prefix).exists(),'Fresh application caches required')
    with zipfile.ZipFile(archive) as z:
        members=z.infolist();names=[i.filename for i in members]
        require(len(names)==len(set(names)) and set(names)==set(expected)|{'CACHE-MANIFEST.json'},'ZIP entryset/duplicates')
        require(digest(z.read('CACHE-MANIFEST.json'))==p['embeddedManifestSha256'],'Embedded original/derived metadata changed')
        # Validate ALL members before any application write, including CRCs.
        payload=[]
        for item in members:
            require(not item.is_dir() and stat.S_IFMT(item.external_attr>>16) in [0,stat.S_IFREG],'Nonregular ZIP entry')
            if item.filename=='CACHE-MANIFEST.json': continue
            meta=expected[item.filename];require(item.file_size==meta['size'],'ZIP member size changed')
            data=z.read(item);require(digest(data)==meta['sha256'],'ZIP member hash changed');payload.append((item.filename,data))
        for name,data in payload:
            target=app/name;target.parent.mkdir(parents=True,exist_ok=True)
            with target.open('xb') as f:f.write(data)
    return dict(payloadCount=len(payload),archiveSha256=p['archiveSha256'],manifestSha256=cache_contract['manifestSha256'],derivationReceiptSha256=p['derivationReceiptSha256'],aliasCreated=False,cargo=False)

def provision_command(args, name):
    """Only shallow fetch changes; original no-sudo Chromium command is strict."""
    args=list(args)
    if name=='app-fetch':
        require(args[:6]==['git','-c','credential.helper=','fetch','--no-tags','origin'] and len(args)==7 and args[6]==APP, 'Unexpected producer fetch')
        args.insert(5,'--depth=1')
    if name=='chromium':
        require(args==['pnpm','exec','playwright','install','chromium'], 'Unexpected Chromium installer')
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
        wrapperSha256=digest((producer/wrapper).read_bytes()),builderSha256=digest((app/'scripts/writer-proefbuild.mjs').read_bytes()),scope='Separate reviewed QA producer; exact C3 Suite frontend only')
    require(envelope==expected, 'Actual producer envelope not the reviewed complete contract')
    q=json.loads(json.dumps(template))
    q['allocation']=dict(executionApproved=True,reviewApproved=True,reference=r['reference'],nonce=r['nonce'],expiresAt=time.strftime('%Y-%m-%dT%H:%M:%S',time.gmtime(clock['uploadStopAtMs']/1000))+'.%03dZ'%(clock['uploadStopAtMs']%1000))
    q['c2']={k:r['application'][k] for k in ['source','tree']}
    q['qa'].update(r['consumer']); q['qa']['filesPath']='qa/default-template27/optimized/consumer-files.json'
    q['producer']=dict(root=str(producer),source=r['producer']['source'],tree=r['producer']['tree'],wrapperPath=wrapper,wrapperSha256=expected['wrapperSha256'],reviewPath=review,reviewSha256=digest((producer/review).read_bytes()))
    q['build'].update(appRoot=str(app),receiptSha256=digest(receipt),envelopeSha256=digest(envelope_raw),verifierSha256=expected['builderSha256'],envelopeContractReviewed=True,expectedEnvelope=expected)
    q['output']['root']=str(consumer/'.local/joint-c3-default27')
    q['deadlines']=dict(zip(['jobStartEpochMs','workDeadlineEpochMs','cleanupDeadlineEpochMs','uploadDeadlineEpochMs'],[clock[k] for k in ['startedAtMs','workStopAtMs','cleanupStopAtMs','uploadStopAtMs']]))
    q['supervision'].update(contractReviewed=True,wrapperSha256=digest((producer/q['supervision']['wrapperPath']).read_bytes()),budgetModuleSha256=digest((producer/q['supervision']['budgetModulePath']).read_bytes()),budgetSha256=expected['budgetSha256'],runId=clock['runId'],attempt=clock['attempt'])
    return q

def main(request_path):
    require(sys.platform=='linux' and os.environ.get('GITHUB_ACTIONS')=='true' and os.environ.get('RUNNER_ENVIRONMENT')=='github-hosted', 'Disposable Linux CI only')
    request_path=Path(request_path).resolve()
    r=validate_request(read(request_path)); workspace=Path(os.environ['GITHUB_WORKSPACE']).resolve()
    admin=BASE.parents[1]; producer=workspace/'qa-producer'; consumer=workspace/'qa-consumer'; provider=workspace/'qa-resources'
    for root,role in [(admin,'admin'),(producer,'producer'),(consumer,'consumer')]: verify_checkout(root,r[role])
    verify_checkout(provider,r['cache']['provider'])
    verify_manifest(admin,'qa/joint-c3/files.json',r['admin']['filesSha256'])
    require(digest((admin/r['admin']['reviewReceiptPath']).read_bytes())==r['admin']['reviewReceiptSha256'], 'Missing exact independent root review receipt')
    verify_manifest(consumer,'qa/default-template27/optimized/consumer-files.json',r['consumer']['filesSha256'])
    clockpath=workspace/'.chord380-supervisor/absolute-clock.json'
    require(Path(os.environ['CHORD380_BUDGET']).resolve()==clockpath, 'Wrong original clock path')
    c=validate_clock(read(clockpath),r)
    start_gate(r,os.environ,c['startedAtMs'])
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
            for path,sha in review['inputs']['application'].items(): require(digest((app/path).read_bytes())==sha, 'C3 prerequisite source changed '+path)
            # Files come ONLY from exact approved cache, never another app checkout.
            raw_stage([sys.executable,'-B',str(BASE/'admin.py'),'--bundle-worker',str(provider),str(app),str(request_path)],app,'cache-restore',clock,logs,env,stage_stop)
            raw_stage([shutil.which('node'),str(BASE/'derive-cache.mjs'),str(app),str(provider),str(request_path)],app,'cache-eol-derivation',clock,logs,env,stage_stop)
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
        if len(sys.argv)==5 and sys.argv[1]=='--bundle-worker':
            require(sys.platform=='linux' and os.environ.get('GITHUB_ACTIONS')=='true' and re.fullmatch('[a-f0-9]{32}',os.environ.get('CHORD380_SCOPE','')) is not None,'Only owned supervised bundle worker')
            r=validate_request(read(sys.argv[4]));result=restore_bundle(Path(sys.argv[2]),Path(sys.argv[3]),r['cache'])
            print(json.dumps(result));raise SystemExit(0)
        require(len(sys.argv)==2,'Usage: admin.py <root runtime request>')
        raise SystemExit(main(sys.argv[1]))
    except Exception as error:
        print('NOT_STARTED_OR_FAILED: '+str(error),file=sys.stderr); raise SystemExit(3)
