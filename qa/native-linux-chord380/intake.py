"""Released DEB only. No download/install occurs without one reviewed root allocation."""
import hashlib,json,os,stat,subprocess,sys,tarfile,tempfile,time
from datetime import datetime
from pathlib import Path,PurePosixPath
HERE=Path(__file__).resolve().parent
REPO='OpenAEC-Foundation/open-office-studio'
SOURCE='460c5dd9fb22db337cbfcb00f49d68a88cb253d1'
TREE='81857cb3072bd83259e61a71314b2f33e4ea312a'
SHA='30a830a8943e464dccf34c0afe3df717936e95c51304c456b2e961ff7630f298'
def sha(b):return hashlib.sha256(b).hexdigest()
def validate_asset(a,p):
 assert a['id']==p['assetId']==830795057 and a['name']==p['assetName']=='Open.Office.Studio_2026.49.6_amd64.deb'
 assert a['size']==p['bytes']==74280926 and a['digest']=='sha256:'+p['sha256']=='sha256:'+SHA
 assert a['state']=='uploaded' and a['created_at']==p['createdAt'] and a['updated_at']==p['updatedAt']
def validate_tar(members):
 paths=[]
 for m in members:
  p=PurePosixPath(m.name);assert not p.is_absolute()and '..'not in p.parts and '\\'not in m.name and ':'not in m.name
  assert m.isfile()or m.isdir()or m.issym()or m.islnk(),'No device/FIFO entries'
  assert not(m.mode&0o6000),'No setuid/setgid payload'
  if m.issym()or m.islnk():
   target=PurePosixPath(m.linkname);assert not target.is_absolute()and '\\'not in m.linkname
   stack=list(p.parent.parts)if m.issym()else[]
   for part in target.parts:
    if part=='..':assert stack;stack.pop()
    elif part not in ('','.'):stack.append(part)
  paths.append(m.name)
 assert len(paths)==len(set(paths))<10000
def main():
 c=json.loads((HERE/'plan.json').read_bytes());assert c['ready']and c['allocation']and c['allocation']['approved'],'BLOCKED: disabled380 consumer'
 a=c['allocation'];p=c['release'];app=c['application']
 assert sys.platform=='linux'and os.environ['GITHUB_ACTIONS']=='true'and os.environ['RUNNER_ENVIRONMENT']=='github-hosted'
 assert os.environ['GITHUB_REPOSITORY']==REPO and a['host']=='ubuntu-22.04'
 assert os.environ['OOS_ALLOCATION_TOKEN']==a['token']and os.environ['GITHUB_WORKFLOW_REF']==a['workflowRef']
 assert int(os.environ['GITHUB_RUN_ATTEMPT'])==1
 start=float(os.environ['OOS_JOB_START_EPOCH']);assert start+25*60<=datetime.fromisoformat(c['timing']['workStopUtc'].replace('Z','+00:00')).timestamp(),'Do not begin a host too late for15:40CET wind-down'
 assert start<=time.time()<start+7*60
 assert app['commit']==SOURCE and app['tree']==TREE and app['version']=='2026.49.6'
 assert p['producerRun']==47271903268 and p['linuxJob']==144837109193 and p['publishJob']==144864427895 and p['attempt']==1
 source=Path(os.environ['OOS_CANDIDATE_SOURCE']);assert subprocess.check_output(['git','-C',str(source),'rev-parse','HEAD'],text=True).strip()==SOURCE
 assert subprocess.check_output(['git','-C',str(source),'rev-parse','HEAD^{tree}'],text=True).strip()==TREE
 for pin in c['sourceInputs']:
  b=(source/pin['path']).read_bytes();assert len(b)==pin['bytes']and sha(b)==pin['sha256']
 out=Path('.local/linux-chord380-input');out.mkdir(parents=True,exist_ok=False)
 def api(path):
  raw=subprocess.check_output(['gh','api',f'repos/{REPO}/{path}']);return raw,json.loads(raw)
 def keep(name,pair):raw,v=pair;(out/name).write_bytes(raw);return v
 run=keep('producer-attempt.json',api('actions/runs/47271903268/attempts/1'))
 assert run['head_sha']==SOURCE and run['path']=='.github/workflows/release.yml'and run['run_attempt']==1
 linux=keep('linux-job.json',api('actions/jobs/144837109193'));publish=keep('publish-job.json',api('actions/jobs/144864427895'))
 for j in [linux,publish]:assert j['run_id']==47271903268 and j['run_attempt']==1 and j['head_sha']==SOURCE and j['status']=='completed'and j['conclusion']=='success'
 release=keep('release.json',api('releases/tags/v2026.49.6'));assert release['tag_name']=='v2026.49.6'and not release['draft']and any(x['id']==830795057 for x in release['assets'])
 ref=keep('tag-ref.json',api('git/ref/tags/v2026.49.6'));obj=ref['object']
 for i in range(4):
  if obj['type']=='commit':break
  assert obj['type']=='tag';obj=keep('tag-'+str(i)+'.json',api('git/tags/'+obj['sha']))['object']
 assert obj['type']=='commit'and obj['sha']==SOURCE
 asset=keep('asset.json',api('releases/assets/830795057'));validate_asset(asset,p)
 assert linux['completed_at']<=publish['started_at']<=asset['created_at']<=asset['updated_at']<=publish['completed_at']
 package=out/p['assetName']
 with package.open('xb')as f:subprocess.run(['gh','api','-H','Accept: application/octet-stream',f'repos/{REPO}/releases/assets/830795057'],stdout=f,check=True)
 assert package.stat().st_size==74280926
 h=hashlib.sha256()
 with package.open('rb')as f:
  while b:=f.read(1024*1024):h.update(b)
 assert h.hexdigest()==SHA
 for key,expected in [('Package','open-office-studio'),('Version','2026.49.6'),('Architecture','amd64')]:assert subprocess.check_output(['dpkg-deb','--field',str(package),key],text=True).strip()==expected
 with tempfile.TemporaryDirectory(prefix='chord380-payload-')as tmp:
  tarpath=Path(tmp)/'payload.tar'
  with tarpath.open('wb')as f:subprocess.run(['dpkg-deb','--fsys-tarfile',str(package)],stdout=f,check=True)
  with tarfile.open(tarpath)as tar:validate_tar(tar.getmembers())
  payload=Path(tmp)/'unpacked';payload.mkdir();subprocess.run(['dpkg-deb','--extract',str(package),str(payload)],check=True)
  binary=payload/'usr/bin/open-office-studio';data=binary.read_bytes();assert data[:6]==b'\x7fELF\x02\x01'and int.from_bytes(data[18:20],'little')==62
  desktops=list((payload/'usr/share/applications').glob('*.desktop'));assert len(desktops)==1;desktop=desktops[0].read_text();assert 'Exec=open-office-studio %F'in desktop and 'StartupWMClass=open-office-studio'in desktop
  receipt={'status':'verified-official-release-deb-payload','application':app,'release':p,'package':str(package.resolve()),'payloadSha256':sha(data),'payloadMode':stat.S_IMODE(binary.stat().st_mode),'desktop':desktop,'executionRun':os.environ['GITHUB_RUN_ID'],'harness':os.environ['GITHUB_SHA'],'scope':'Released460 baseline only; no current-tree/native380 acceptance before real case'}
 (out/'verified.json').write_text(json.dumps(receipt,indent=2)+'\n');print(json.dumps({'status':receipt['status'],'package':str(package),'payloadSha256':receipt['payloadSha256']}))
if __name__=='__main__':main()
