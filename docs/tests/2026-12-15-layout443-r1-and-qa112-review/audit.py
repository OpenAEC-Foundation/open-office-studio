import pathlib,json,hashlib,zipfile,stat,datetime
cache=pathlib.Path('C:/Users/alper/Desktop/Documents/ChatGPT/code slaafjes/.local/integration-20261215/layout443-allocation1');out=pathlib.Path('.local/layout443-r1');sha=lambda b:hashlib.sha256(b).hexdigest();run=json.loads((cache/'run.json').read_bytes());jobs=json.loads((cache/'jobs.json').read_bytes());prepared=json.loads((cache/'prepared.json').read_bytes());request=(cache/'request.json').read_bytes();assert sha(request)==prepared['requestSHA256'];assert run['id']==49509071588 and run['head_sha']=='8ba83dba7b31de47ac32391791af81046b96477f' and run['conclusion']=='failure' and run['run_attempt']==1
allrows=[]
for ident in [16862338804,16863798005,16863596915]:
 directory=cache/'artifacts'/str(ident);meta=json.loads((directory/'artifact.json').read_bytes());p=directory/'original-proof.zip';raw=p.read_bytes();assert len(raw)==meta['size_in_bytes'] and sha(raw)==meta['digest'].removeprefix('sha256:');assert meta['workflow_run']['id']==run['id'] and meta['workflow_run']['head_sha']==run['head_sha'];members=[];selected={}
 with zipfile.ZipFile(p) as z:
  assert z.testzip() is None;assert len(set(i.filename for i in z.infolist()))==len(z.infolist())
  for info in z.infolist():
   name=info.filename;parts=pathlib.PurePosixPath(name);assert not parts.is_absolute() and '..' not in parts.parts and '\\' not in name and ':' not in name and not stat.S_ISLNK(info.external_attr>>16)
   body=z.read(info);members.append(dict(path=name,bytes=len(body),sha256=sha(body)));base=parts.name
   if base=='presentation-layout-root-request.json':assert body==request
   if base=='presentation-layout-allocation.json':
    plan=json.loads(body);assert plan['request']==json.loads(request) and plan['requestSha256']==prepared['requestSHA256'];assert plan['qaSource']==run['head_sha'];assert plan['workEndMs']-plan['firstStepAtMs']==35*60000 and plan['cleanupEndMs']-plan['workEndMs']==5*60000 and plan['uploadEndMs']-plan['cleanupEndMs']==3*60000;selected[name]=plan
   if base=='report.json' or base.endswith('-supervisor.json') or base.endswith('.build.json') or base in ['initial-source-binding.json','source-binding.json']:
    value=json.loads(body);summary={k:value[k] for k in ['status','source','tree','qaSource','qaTree','route','startedAtMs','finishedAtMs','inputEndMs','routeEndMs','firstStepAtMs','workEndMs','error','postVerified','finalPostVerified','cleanup','resources','files','stages','timedOut','exitCode','signal','ownedRootExitObserved','requestSha256','case','errors','served'] if k in value}
    if 'productionReceipt' in value:summary['productionReceipt']={k:value['productionReceipt'].get(k) for k in ['source','tree','route','outDir','lockSha256','builder']}
    if 'served' in summary:summary['servedCount']=len(summary.pop('served'))
    if base.endswith('.build.json'):summary['buildReceipt']={k:value.get(k) for k in ['source','tree','route','outDir','lockSha256','builder']};summary['buildFiles']=len(value.get('files',{}))
    selected[name]=summary
 row=dict(platform=meta['name'],id=ident,zipBytes=len(raw),zipSHA256=sha(raw),members=members,selected=selected);allrows.append(row);print(meta['name'],len(raw),len(members));
 for name,value in selected.items():
  if name.endswith('report.json'):print(name,json.dumps(value)[:3400])
(out/'zip-audit.json').write_text(json.dumps(dict(run=run['id'],QA=run['head_sha'],requestSHA256=prepared['requestSHA256'],platforms=allrows),indent=2)+'\n',encoding='utf-8')
