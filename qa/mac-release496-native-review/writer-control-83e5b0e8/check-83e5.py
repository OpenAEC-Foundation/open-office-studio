import ast,hashlib,json,os,subprocess,sys,zipfile
from pathlib import Path
ROOT=Path.cwd();OUT=ROOT/'.local/independent-release496-review';OUT.mkdir(exist_ok=True,parents=True)
PIN='83e5b0e8d3615b96e02bf2ba4716a9d2c96d323c';SCOPE='qa/mac-release496-native/';DEST=OUT/'candidate83e5'
sha=lambda b:hashlib.sha256(b).hexdigest()
def git(*a):return subprocess.check_output(['git',*a],cwd=ROOT)
def blob(pin,path):return git('show',pin+':'+path)
raw=blob(PIN,SCOPE+'files.json');m=json.loads(raw);assert len(m)==47 and sha(raw)=='100a4a9646f1ca6eb14c361ae8d4cdbd5b5e1a4f1d039f3d5e25f27ddcc72ffe'
rows=[]
for p,h in m.items():
 b=blob(PIN,p);assert sha(b)==h
 f=DEST/p;f.parent.mkdir(exist_ok=True,parents=True);f.write_bytes(b)
 if p.endswith('.py'):ast.parse(b)
 rows.append(dict(path=p,sha256=h,bytes=len(b),gitBlob=git('rev-parse',PIN+':'+p).decode().strip()))
(DEST/SCOPE/'files.json').write_bytes(raw)
assert sha(blob(PIN,'.github/workflows/release.yml'))=='3d8b5b779330c633641f7e1540af9fd213204ed783c93ddb5c2aae9b42a5b72e'
assert sha(blob(PIN,SCOPE+'request.disabled.json'))=='79b811345c2de10991d1d6f948f130339917d4cf502fd47b92e1dd6783e01772'
base='e80f82fcdb45269d3769c70cbdb00054e77b5cdc'
unchanged=['signature.py','package.py','cleanup.py','commands.py','max_readiness.py','darwin_xattr.py','planner_role.py','main.swift','input/PlannerTransport.swift']
for p in unchanged:assert blob(PIN,SCOPE+p)==blob(base,SCOPE+p),p
app='460c5dd9fb22db337cbfcb00f49d68a88cb253d1';adapter=blob(app,'scripts/tekstnavigatie-compatibiliteit.ts');assert sha(adapter)=='0f91f5edbf41e97ce9b8cfdd62c3e8edfe35ae404f3c91724c5665b43375effa'
assert b'h.metaKey&&!h.ctrlKey&&!h.altKey&&iv()?Ct(h.key===' in adapter
fixture=blob(app,'docs/tests/ctrl-backspace-20261130/preflight.docx');assert sha(fixture)=='0ade183fe9fae3e871b0590996afba8338f02e7fa59d2cf1699a0857d688c6dd' and fixture==blob(PIN,SCOPE+'fixtures/writer-preflight-460c.docx')
proofroot=ROOT.parents[1]/'.local/integration-resume-20261204/mac496-run47327040805';proof=proofroot/'original-proof.zip';pb=proof.read_bytes();assert sha(pb)=='4f0eca60f74b4df1631d1e7df239df6c931a827a06f7c6fbaebde19eaf763c82'
with zipfile.ZipFile(proof) as z:
 assert z.testzip() is None
 ocr=z.read('mac496-native-proof/images/038.ocr.json');assert ocr==blob(PIN,SCOPE+'fixtures/body-038-47327040805.ocr.json')
proofdocs=ROOT.parent/'oos-mac-release496-review-20261204-6f92/qa/mac-release496-native-review/native-47327040805'
docs={}
for name,h in [('next-control-proposal.disabled.json','39643bc17bcd8cf3330a27fa1a391def1f7d0786da05ecc18cbced5159b5c3c3'),('command-right-contract.json','83b73c741f6bdab580da1bdb3b132083568857d4427e3e764adbf5a0018c1065')]:
 b=(proofdocs/name).read_bytes();assert sha(b)==h;docs[name]=dict(path=str(proofdocs/name),sha256=h,bytes=len(b))
tmp=OUT/'tmp83e5';tmp.mkdir(exist_ok=True)
env={k:v for k,v in os.environ.items() if not any(t in k.upper() for t in ['TOKEN','SECRET','PASSWORD'])};env.pop('PYTHONPATH',None);env.update(PYTHONDONTWRITEBYTECODE='1',PYTHONNOUSERSITE='1',TEMP=str(tmp),TMP=str(tmp),TMPDIR=str(tmp))
runs=[]
for name,cwd,args,count in [('consumer',DEST/SCOPE,['-m','unittest','discover','-p','test_*.py','-v'],97),('input',DEST/SCOPE/'input',['-m','unittest','test_policy','-v'],33)]:
 p=subprocess.run([sys.executable,'-B',*args],cwd=cwd,env=env,capture_output=True,timeout=90)
 (OUT/('tests83e5-'+name+'.stdout')).write_bytes(p.stdout);(OUT/('tests83e5-'+name+'.stderr')).write_bytes(p.stderr)
 assert p.returncode==0,(name,p.stderr.decode(errors='replace'))
 assert ('Ran '+str(count)+' tests').encode() in p.stderr,p.stderr.decode(errors='replace')
 runs.append(dict(name=name,count=count,exitCode=p.returncode,stderrSha256=sha(p.stderr),stdoutSha256=sha(p.stdout)))
state=dict(candidate=PIN,tree=git('rev-parse',PIN+'^{tree}').decode().strip(),manifestSha256=sha(raw),canonicalGitFiles=rows,tests=runs,unchangedCriticalFiles=unchanged,sourceAdapterSha256=sha(adapter),fixtureSha256=sha(fixture),proof=dict(path=str(proof),bytes=len(pb),sha256=sha(pb),ocrMember='mac496-native-proof/images/038.ocr.json',ocrSha256=sha(ocr),originalFailurePreserved=True),rootReviewedDocuments=docs)
(OUT/'state-83e5b0e8.json').write_bytes((json.dumps(state,indent=2)+'\n').encode());print(json.dumps(dict(files=len(rows),tests=runs,proof=state['proof'],manifest=sha(raw))))
