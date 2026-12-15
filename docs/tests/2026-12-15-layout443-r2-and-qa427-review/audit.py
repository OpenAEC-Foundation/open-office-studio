import pathlib,json,hashlib,zipfile,stat
cache=pathlib.Path('C:/Users/alper/Desktop/Documents/ChatGPT/code slaafjes/.local/integration-20261215/layout443-allocation2');out=pathlib.Path('.local/layout443-r2');sha=lambda b:hashlib.sha256(b).hexdigest();run=json.loads((cache/'run.json').read_bytes());prepared=json.loads((cache/'prepared.json').read_bytes());request=(cache/'request.json').read_bytes();assert sha(request)==prepared['requestSHA256'];assert run['id']==49512883393 and run['head_sha']=='11273533c38736b58830eb611ad85859009b409e' and run['conclusion']=='failure' and run['run_attempt']==1
allrows=[]
for ident in [16864438851,16865117640,16865193453]:
 directory=cache/'artifacts'/str(ident);meta=json.loads((directory/'artifact.json').read_bytes());p=directory/'original-proof.zip';raw=p.read_bytes();assert len(raw)==meta['size_in_bytes'] and sha(raw)==meta['digest'].removeprefix('sha256:');assert meta['workflow_run']['id']==run['id'] and meta['workflow_run']['head_sha']==run['head_sha'];members=[];selected={}
 with zipfile.ZipFile(p) as z:
  assert z.testzip() is None;assert len(set(i.filename for i in z.infolist()))==len(z.infolist())
  for info in z.infolist():
   name=info.filename;parts=pathlib.PurePosixPath(name);assert not parts.is_absolute() and '..' not in parts.parts and '\\' not in name and ':' not in name and not stat.S_ISLNK(info.external_attr>>16)
   body=z.read(info);members.append(dict(path=name,bytes=len(body),sha256=sha(body)));base=parts.name
   if base=='presentation-layout-root-request.json':assert body==request
   if base=='presentation-layout-allocation.json':
    plan=json.loads(body);assert plan['request']==json.loads(request) and plan['requestSha256']==prepared['requestSHA256'];assert plan['qaSource']==run['head_sha'];assert plan['workEndMs']-plan['firstStepAtMs']==35*60000 and plan['cleanupEndMs']-plan['workEndMs']==5*60000 and plan['uploadEndMs']-plan['cleanupEndMs']==3*60000;selected[name]=plan
   if base=='report.json' or base.endswith('-supervisor.json'):
    value=json.loads(body);summary={k:value[k] for k in ['status','source','tree','qaSource','qaTree','route','startedAtMs','finishedAtMs','inputEndMs','routeEndMs','firstStepAtMs','workEndMs','error','postVerified','finalPostVerified','cleanup','resources','files','stages','timedOut','exitCode','signal','ownedRootExitObserved','requestSha256','errors'] if k in value};selected[name]=summary
 row=dict(platform=meta['name'],id=ident,zipBytes=len(raw),zipSHA256=sha(raw),members=members,selected=selected);allrows.append(row);print(meta['name'],len(raw),len(members));
 for name,value in selected.items():
  if name.endswith('/case/report.json'):print(json.dumps(value)[:3500])
(out/'zip-audit.json').write_text(json.dumps(dict(run=run['id'],QA=run['head_sha'],requestSHA256=prepared['requestSHA256'],platforms=allrows),indent=2)+'\n',encoding='utf-8')
