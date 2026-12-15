import pathlib,subprocess,json,hashlib,ast
r=pathlib.Path.cwd();g=lambda *a:subprocess.check_output(['git',*a],cwd=r);q='qa/presentation-layout-round-20261215/';sha=lambda b:hashlib.sha256(b).hexdigest();mraw=g('show','d0caa2ea:'+q+'manifest.json');m=json.loads(mraw);assert sha(mraw)=='f2edd6be9eff67c460156fbfda099908656a63f085cf346ef623119db666c131';assert len(m['inputs'])==24
for row in m['inputs']:
 b=g('show','d0caa2ea:'+row['path']);actual=(r/row['path']).read_bytes();assert len(b)==row['bytes'] and sha(b)==row['sha256'];assert actual==b or actual==b.replace(b'\n',b'\r\n'),row['path']
reuse={}
for name in ['own-command.mjs','network.mjs']:
 old=g('show','34710c76d42f59bb94fabb175cf99c4bc139a173:qa/writer-paste-round-20261211/'+name);new=g('show','d0caa2ea:'+q+name);assert old==new;reuse[name]=sha(new)
for p in (r/'qa/presentation-layout-round-20261215').glob('*.py'):ast.parse(p.read_bytes())
report=dict(source='d0caa2eaa518a7c6d95cdb6a350e06cda7f3007f',manifestSHA256=sha(mraw),manifestInputs=24,actualCheckoutAndCanonicalPins=True,reuse34710=reuse,ASTPython=True,worktreeClean=not g('status','--porcelain').strip())
(r/'.local/layout443-parent-d0/source-controls.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8');print(json.dumps(report))
