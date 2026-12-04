"""Bounded local object/history control; real commits/825 inventory, no clone/network.
Two disposable Git object DBs emulate depth4 vs complete commit history. Only trees
needed by the FULL actual825 loop are copied. This is not a download-speed claim.
"""
import argparse,hashlib,importlib.util,json,subprocess,tempfile,textwrap,time,zlib
from pathlib import Path
HERE=Path(__file__).resolve().parent;started=time.monotonic()
def git(*a,cwd=None,check=True,input=None):
 assert time.monotonic()-started<90,'Bounded offline history control90s'
 return subprocess.run(['git',*a],cwd=cwd,input=input,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=check,timeout=30)
def text(*a,**kw):return git(*a,**kw).stdout.decode().strip()
arg=argparse.ArgumentParser();arg.add_argument('--candidate',default='HEAD');o=arg.parse_args();code=text('rev-parse',o.candidate)
spec=importlib.util.spec_from_file_location('activation',HERE/'activation.py');g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
assert g.CORE=='825275f0e7fd9a595228812d2ceed1aade51a63f'
guard=git('show',code+':'+g.BASE+'activation.py').stdout;assert guard==(HERE/'activation.py').read_bytes()
workflow=json.loads(git('show',code+':'+g.DRAFT).stdout);primary=workflow['jobs']['native380']['steps'][1];assert primary['uses']=='actions/checkout@v4'and primary['with']['fetch-depth']==0
assert workflow['jobs']['native380']['timeout-minutes']==25
commits=text('rev-list','--max-count=10001',code).splitlines();assert len(commits)<=10000 and g.CORE in commits
objects=set(commits)
for ref in [code,g.CORE]:
 objects.add(text('rev-parse',ref+'^{tree}'))
 for line in text('ls-tree','-r','-t',ref,'--',g.BASE).splitlines():objects.add(line.split('\t')[0].split()[2])
assert len(objects)<=12000
names=''.join(h+'\n'for h in sorted(objects)).encode()
headers=git('cat-file','--batch-check=%(objectname) %(objecttype) %(objectsize)',input=names).stdout.decode().splitlines();assert sum(int(h.split()[2])for h in headers)<=16*1024**2
raw=git('cat-file','--batch',input=names).stdout;payloads={};at=0
for _ in headers:
 end=raw.index(b'\n',at);oid,kind,size=raw[at:end].decode().split();size=int(size);data=raw[end+1:end+1+size];at=end+size+2
 assert hashlib.sha1(kind.encode()+b' '+str(size).encode()+b'\0'+data).hexdigest()==oid
 payloads[oid]=(kind,data)
assert at==len(raw)
for oid in commits:
 assert payloads[oid][0]=='commit'
 assert all(line[7:]in payloads for line in payloads[oid][1].decode().splitlines()if line.startswith('parent ')),'Complete actual parent graph, no truncated history'
tree=text('rev-parse',code+'^{tree}')
future=(f'tree {tree}\nparent {code}\nauthor Offline control <qa@example.invalid> 1 +0000\ncommitter Offline control <qa@example.invalid> 1 +0000\n\nSYNTHETIC future activation child; no request/host/push\n').encode()
future_id=hashlib.sha1(b'commit '+str(len(future)).encode()+b'\0'+future).hexdigest();payloads[future_id]=('commit',future)
shallow=[future_id]+text('rev-list','--first-parent','--max-count=3',code).splitlines();assert len(shallow)==4 and g.CORE not in shallow
source=guard.decode();begin=source.index(" for line in git('ls-tree','-r',CORE,'--',BASE).decode().splitlines():");end=source.index('\n p=parse(',begin);actual_loop=textwrap.dedent(source[begin:end])
def run_loop(repo):
 def actual_git(*parts):return git(*parts,cwd=repo).stdout
 exec(compile(actual_loop,'actual-candidate-825-loop','exec'),{'git':actual_git,'CORE':g.CORE,'BASE':g.BASE,'code':code,'sha':g.sha,'CORRECTED_POINTER_SHA256':g.CORRECTED_POINTER_SHA256,'CORRECTED_CONTROLLER_SHA256':g.CORRECTED_CONTROLLER_SHA256,'CORRECTED_NATIVE_SHA256':g.CORRECTED_NATIVE_SHA256})
with tempfile.TemporaryDirectory(prefix='oos380-real-history-')as tmp:
 outcomes={}
 for label in ['depth4','depth0']:
  repo=Path(tmp)/label;git('init','--bare','-q',str(repo))
  for oid,(kind,data)in payloads.items():
   if label=='depth4'and kind=='commit'and oid not in shallow:continue
   path=repo/'objects'/oid[:2]/oid[2:];path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(zlib.compress(kind.encode()+b' '+str(len(data)).encode()+b'\0'+data))
  git('update-ref','refs/heads/history-control',future_id,cwd=repo);git('symbolic-ref','HEAD','refs/heads/history-control',cwd=repo)
  if label=='depth4':(repo/'shallow').write_text(shallow[-1]+'\n')
  is_shallow=text('rev-parse','--is-shallow-repository',cwd=repo);count=int(text('rev-list','--count','HEAD',cwd=repo));core_present=git('cat-file','-e',g.CORE+'^{commit}',cwd=repo,check=False).returncode==0
  if label=='depth4':
   assert is_shallow=='true'and count==4 and not core_present
   try:run_loop(repo)
   except subprocess.CalledProcessError:loop='REJECT_MISSING_REAL825'
   else:raise AssertionError('Depth4 silently accepted missing CORE')
  else:
   assert is_shallow=='false'and count==len(commits)+1 and core_present;run_loop(repo);loop='PASS_FULL_ACTUAL825_LOOP'
  outcomes[label]={'isShallow':is_shallow=='true','reachableCommits':count,'actualCorePresent':core_present,'actualLoop':loop}
print(json.dumps({'status':'PASS_BOUNDED_REAL_HISTORY_CONTROL','candidate':code,'syntheticFutureChild':future_id,'realCore':g.CORE,'real825Files':22,'objectsRead':len(payloads),'objectBytes':len(raw),'seconds':round(time.monotonic()-started,2),'outcomes':outcomes,'noNetworkOrHost':True,'downloadSpeedQualified':False,'prepare7minAndTotal25minUnchanged':True}))
