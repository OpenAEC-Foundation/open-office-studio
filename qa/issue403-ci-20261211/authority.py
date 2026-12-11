"""Pure default-off root authority. Embedded verbatim before checkout."""
import base64, datetime, hashlib, json, os, pathlib, re, time
REF = 'refs/heads/codex/qa403-index-contract-20261211'
OBSERVER = '60eb71bdd9fb5b21feefe0c6658a01ac06021fe4'
DAY = '2026-12-11'
def sha(b): return hashlib.sha256(b).hexdigest()
def utc(s):
    assert isinstance(s,str) and re.fullmatch(DAY+r'T\d{2}:\d{2}:\d{2}Z',s)
    d=datetime.datetime.fromisoformat(s.replace('Z','+00:00'));assert d.isoformat().replace('+00:00','Z')==s
    return int(d.timestamp()*1000)
def decode(raw):
    def pairs(xs):
        d={}
        for k,v in xs: assert k not in d,'Duplicate request key';d[k]=v
        return d
    return json.loads(raw,object_pairs_hook=pairs)
def authorize(raw,digest,env,now):
    assert isinstance(raw,bytes) and 0<len(raw)<=16384 and re.fullmatch('[a-f0-9]{64}',digest or '') and sha(raw)==digest
    r=decode(raw)
    assert set(r)==set('schema executionApproved reviewApproved allocationApproved allowBuild allowNative allowFingerprint allowRetry allowMain allowPublish sourceCommit sourceTree observerBase nonce issuedAtUTC latestStartUTC stopAtUTC inputStopAtUTC manifestSha256'.split())
    assert r['schema']=='ISSUE403_PRIVATE_PRODUCER_V1'
    for k in ['executionApproved','reviewApproved','allocationApproved','allowBuild','allowNative','allowFingerprint']:assert r[k] is True,'Closed '+k
    for k in ['allowRetry','allowMain','allowPublish']:assert r[k] is False
    for k in ['sourceCommit','sourceTree']:assert re.fullmatch('[a-f0-9]{40}',r[k] or '')
    assert r['observerBase']==OBSERVER and re.fullmatch('[a-f0-9]{32}',r['nonce'] or '') and re.fullmatch('[a-f0-9]{64}',r['manifestSha256'] or '')
    expected={'CI':'true','GITHUB_ACTIONS':'true','RUNNER_ENVIRONMENT':'github-hosted','RUNNER_OS':'Linux','GITHUB_EVENT_NAME':'workflow_dispatch','GITHUB_JOB':'private403','GITHUB_RUN_ATTEMPT':'1','GITHUB_ACTOR':'jungle-diff','GITHUB_TRIGGERING_ACTOR':'jungle-diff','GITHUB_REPOSITORY':'OpenAEC-Foundation/open-office-studio','GITHUB_REF':REF,'GITHUB_SHA':r['sourceCommit'],'GITHUB_WORKFLOW_SHA':r['sourceCommit'],'GITHUB_WORKFLOW_REF':'OpenAEC-Foundation/open-office-studio/.github/workflows/desktop.yml@'+REF}
    for k,v in expected.items():assert env.get(k)==v,k
    assert re.fullmatch('[1-9][0-9]*',env.get('GITHUB_RUN_ID',''))
    issued=utc(r['issuedAtUTC']);latest=utc(r['latestStartUTC']);stop=utc(r['stopAtUTC']);winddown=utc(r['inputStopAtUTC'])
    assert issued<=now<=latest<=issued+300000,'Expired queue/latest-start authority'
    assert latest<=utc(DAY+'T13:00:00Z') and winddown<=utc(DAY+'T14:00:00Z') and stop<=utc(DAY+'T14:10:00Z')
    assert now+60*60000<=winddown and now+65*60000<=stop,'Full setup/build/native/cleanup/upload reserves unavailable'
    return dict(schema='ISSUE403_FIRST_CLOCK_V1',request=r,requestSha256=digest,firstMs=now,setupEndMs=now+15*60000,buildEndMs=now+40*60000,qualifyEndMs=now+45*60000,nativeEndMs=now+60*60000,cleanupEndMs=now+61*60000,uploadEndMs=now+65*60000,run=env['GITHUB_RUN_ID'])
def verify(p,raw,digest,env,now,phase='setup',reserve=0):
    assert p==authorize(raw,digest,env,p['firstMs']),'Original clock/authority changed'
    assert now>=p['firstMs'] and datetime.datetime.fromtimestamp(now/1000,datetime.timezone.utc).date().isoformat()==DAY
    key={'setup':'setupEndMs','build':'buildEndMs','qualify':'qualifyEndMs','native':'nativeEndMs','cleanup':'cleanupEndMs','upload':'uploadEndMs'}[phase]
    assert now+reserve<p[key],'Original '+phase+' budget exhausted'
    return p[key]
def load(phase='setup',reserve=0):
    raw=base64.b64decode(os.environ['ISSUE403_REQUEST_BASE64'],validate=True)
    p=decode(pathlib.Path(os.environ['ISSUE403_PLAN']).read_bytes())
    verify(p,raw,os.environ['ISSUE403_REQUEST_SHA256'],os.environ,int(time.time()*1000),phase,reserve);return p
if os.getenv('ISSUE403_BOOTSTRAP')=='1':
    raw=base64.b64decode(os.environ['ISSUE403_REQUEST_BASE64'],validate=True);assert base64.b64encode(raw).decode()==os.environ['ISSUE403_REQUEST_BASE64']
    p=authorize(raw,os.environ['ISSUE403_REQUEST_SHA256'],os.environ,int(time.time()*1000));temp=pathlib.Path(os.environ['RUNNER_TEMP'])
    plan=temp/'issue403-first-clock.json';request=temp/'issue403-root-request.json'
    with plan.open('x') as f:json.dump(p,f,indent=2)
    with request.open('xb') as f:f.write(raw)
    with open(os.environ['GITHUB_ENV'],'a') as f:f.write('ISSUE403_PLAN='+str(plan)+'\nISSUE403_RAW_REQUEST='+str(request)+'\n')
    print(json.dumps({k:v for k,v in p.items() if k!='request'}))
