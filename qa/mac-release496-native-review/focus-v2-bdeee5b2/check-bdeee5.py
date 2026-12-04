import ast,hashlib,json,os,subprocess,sys,zipfile
from pathlib import Path
R=Path.cwd();O=R/'.local/independent-release496-review';C=O/'candidatebdeee5';P='bdeee5b290129a60ba34c9971152ebc4746132a6';B='83e5b0e8d3615b96e02bf2ba4716a9d2c96d323c';S='qa/mac-release496-native/'
sha=lambda b:hashlib.sha256(b).hexdigest()
def git(*a):return subprocess.check_output(['git',*a],cwd=R)
def blob(pin,p):return git('show',pin+':'+p)
raw=blob(P,S+'files.json');m=json.loads(raw);assert len(m)==53 and sha(raw)=='c2a173caca4d7e4b5610f375fe77f1e4f4c33a749c38c71fdc8635ce3d89034a';rows=[]
for p,h in m.items():
 b=blob(P,p);assert sha(b)==h;f=C/p;f.parent.mkdir(exist_ok=True,parents=True);f.write_bytes(b)
 if p.endswith('.py'):ast.parse(b)
 rows.append(dict(path=p,sha256=h,bytes=len(b),gitBlob=git('rev-parse',P+':'+p).decode().strip()))
(C/S/'files.json').write_bytes(raw)
assert sha(blob(P,'.github/workflows/release.yml'))=='3d8b5b779330c633641f7e1540af9fd213204ed783c93ddb5c2aae9b42a5b72e'
assert sha(blob(P,S+'request.disabled.json'))=='cd209043cd2214fd3ecca9733b0a8f5aa7b2cfa33bac90228ee24d295eb943f0'
unchanged=['signature.py','package.py','cleanup.py','commands.py','max_readiness.py','darwin_xattr.py','planner_role.py','input/policy.py','input/PlannerTransport.swift','oracles.py','gate.py','pins.json']
for p in unchanged:assert blob(P,S+p)==blob(B,S+p),p
old=ast.parse(blob(B,S+'acquisition.py'));new=ast.parse(blob(P,S+'acquisition.py'))
for f in ['binding','original_target']:
 a=next(n for n in old.body if isinstance(n,ast.FunctionDef) and n.name==f);b=next(n for n in new.body if isinstance(n,ast.FunctionDef) and n.name==f)
 assert ast.get_source_segment(blob(B,S+'acquisition.py').decode(),a)==ast.get_source_segment(blob(P,S+'acquisition.py').decode(),b),f
swift=blob(P,S+'input/NativeInput.swift').decode();base=blob(B,S+'input/NativeInput.swift').decode()
for start,end in [('    static func guardedPlan(', '    static func stillOwned('),('    static func stillOwned(','    static func freshModals('),('    static func beforeDown(','    static func perform('),('    static func perform(',None)]:
 a=swift[swift.index(start):swift.index(end)] if end else swift[swift.index(start):];b=base[base.index(start):base.index(end)] if end else base[base.index(start):];assert a==b,start
proof=R.parents[1]/'.local/integration-resume-20261204/mac496-run47336285111/original-proof.zip';pb=proof.read_bytes();assert sha(pb)=='d2617f1c5d515681c3eb255e0ad9b0295c96918f63d9addca872fea923c53b24'
prov=json.loads(blob(P,S+'fixtures/focus-v2-provenance.json'))
with zipfile.ZipFile(proof) as z:
 for row in prov['files']:
  b=z.read(row['originalMember']);assert len(b)==row['bytes'] and sha(b)==row['sha256'] and b==blob(P,S+'fixtures/'+row['file'])
D=R.parent/'oos-mac-release496-review-20261204-6f92/qa/mac-release496-native-review/native-47336285111';docs={}
for p,h in [('focus-ordinal-source-qualification.json','bd79ede83e50d936d6b32982f026fadd3ab003d5a9356b65dd880fec98fe7fa2'),('focus-ordinal-proposal.disabled.json','60fadefc2f8cab16074726e540ed51612549e206bd47b79074b37de20f07fe33')]:
 b=(D/p).read_bytes();assert sha(b)==h;docs[p]=dict(path=str(D/p),sha256=h)
tmp=O/'tmpbdeee5';tmp.mkdir(exist_ok=True);env={k:v for k,v in os.environ.items() if not any(t in k.upper() for t in ['TOKEN','SECRET','PASSWORD'])};env.pop('PYTHONPATH',None);env.update(PYTHONDONTWRITEBYTECODE='1',PYTHONNOUSERSITE='1',TEMP=str(tmp),TMP=str(tmp),TMPDIR=str(tmp));runs=[]
for name,cwd,args,count in [('consumer',C/S,['-m','unittest','discover','-p','test_*.py','-v'],115),('input',C/S/'input',['-m','unittest','test_policy','-v'],33)]:
 p=subprocess.run([sys.executable,'-B',*args],cwd=cwd,env=env,capture_output=True,timeout=90)
 (O/('testsbdeee5-'+name+'.stdout')).write_bytes(p.stdout);(O/('testsbdeee5-'+name+'.stderr')).write_bytes(p.stderr)
 assert p.returncode==0,(name,p.stderr.decode(errors='replace'));assert ('Ran '+str(count)+' tests').encode() in p.stderr,p.stderr.decode(errors='replace')
 runs.append(dict(name=name,count=count,exitCode=p.returncode,stderrSha256=sha(p.stderr),stdoutSha256=sha(p.stdout)))
s=dict(candidate=P,tree=git('rev-parse',P+'^{tree}').decode().strip(),manifestSha256=sha(raw),canonicalGitFiles=rows,tests=runs,unchangedCriticalFiles=unchanged,originalProofSha256=sha(pb),fixtureProvenance=prov,designDocuments=docs)
(O/'state-bdeee5b2.json').write_bytes((json.dumps(s,indent=2)+'\n').encode());print(json.dumps(dict(files=len(rows),tests=runs,manifest=sha(raw),unchangedInputFunctions=['guardedPlan','stillOwned','beforeDown','perform'])))
