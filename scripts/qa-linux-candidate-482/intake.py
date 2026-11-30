"""Fail-closed original Linux artifacts only; dormant until root allocation."""
import hashlib,json,os,re,stat,subprocess,tempfile,zipfile
from datetime import datetime
from pathlib import Path,PurePosixPath

PLAN=Path(__file__).with_name('plan.json')
config=json.loads(PLAN.read_bytes());p=config['producer'];app=config['application']
assert config['ready'] and config['executionImplemented'], 'BLOCKED: disabled candidate QA'
allocation=config['allocation'];assert allocation['approved'] and allocation['host']=='ubuntu-22.04'
assert os.environ['GITHUB_ACTIONS']=='true' and os.environ['RUNNER_ENVIRONMENT']=='github-hosted'
assert os.environ['OOS_ALLOCATION_TOKEN']==allocation['token']
assert os.environ['GITHUB_WORKFLOW_REF']==allocation['workflowRef']
if allocation.get('executionRun'):assert os.environ['GITHUB_RUN_ID']==str(allocation['executionRun'])
assert app==dict(commit='fe4796f778524115e3769fcb88059b0588684d52',tree='51d9867740b7cafc461dd9729d336f4c52001d9b',version='2026.48.2')
assert p['run']==46400351205 and isinstance(p['job'],int) and p['job']>0 and isinstance(p['attempt'],int) and p['attempt']>0
for key in ('artifactZipSha256','packageSha256','canonicalReportSha256','centralDirectorySha256'):assert re.fullmatch('[0-9a-f]{64}',p[key] or '')
assert isinstance(p['artifactId'],int) and p['artifactId']>0 and isinstance(p['packageMember'],str)
repo='OpenAEC-Foundation/open-office-studio';assert os.environ['GITHUB_REPOSITORY']==repo
def api(path):return subprocess.check_output(['gh','api',f'repos/{repo}/{path}'])
def sha(b):return hashlib.sha256(b).hexdigest()
def write(path,v):path.write_text(json.dumps(v,indent=2)+'\n')
out=Path('.local/linux-candidate-482-input');out.mkdir(parents=True,exist_ok=False)
attempt=json.loads(api(f"actions/runs/{p['run']}/attempts/{p['attempt']}"))
assert attempt['id']==p['run'] and attempt['run_attempt']==p['attempt'] and attempt['head_sha']==app['commit']
assert attempt['path']=='.github/workflows/desktop.yml'
# Overall workflow conclusion is preserved, never substituted for this Linux job.
job=json.loads(api(f"actions/jobs/{p['job']}"))
assert job['run_id']==p['run'] and job['run_attempt']==p['attempt'] and job['head_sha']==app['commit']
assert job['status']=='completed' and job['conclusion']=='success'
jobs=json.loads(api(f"actions/runs/{p['run']}/attempts/{p['attempt']}/jobs?per_page=100"))['jobs']
assert any(j['id']==p['job'] for j in jobs)
required=['Linux-pakket bouwen','Linux-installers werkelijk uitpakken en controleren','Run actions/upload-artifact@v4','Pakketrapport bewaren','Native Linux Writer edit, save and full application reopen','Preserve actual native Linux roundtrip proof']
for name in required:
 matches=[s for s in job['steps'] if s['name']==name];assert len(matches)==1 and matches[0]['conclusion']=='success',name
write(out/'producer-attempt.json',attempt);write(out/'producer-job.json',job)
def artifact(pin,name,member,limit):
 meta=json.loads(api(f"actions/artifacts/{pin['id']}"))
 assert meta['id']==pin['id'] and meta['name']==name and not meta['expired']
 assert meta['workflow_run']['id']==p['run'] and meta['workflow_run']['head_sha']==app['commit']
 assert meta['digest']=='sha256:'+pin['sha256'] and meta['size_in_bytes']==pin['bytes']
 assert job['started_at']<=meta['created_at']<=job['completed_at'], 'Attempt/job time binding'
 assert 0<pin['bytes']<limit
 raw=out/(name+'.zip')
 with raw.open('xb') as f:subprocess.run(['gh','api',f"repos/{repo}/actions/artifacts/{pin['id']}/zip"],stdout=f,check=True)
 assert raw.stat().st_size==pin['bytes']
 h=hashlib.sha256()
 with raw.open('rb') as f:
  while chunk:=f.read(1024*1024):h.update(chunk)
 assert h.hexdigest()==pin['sha256']
 write(out/(name+'-metadata.json'),meta)
 with zipfile.ZipFile(raw) as z:
  entries=z.infolist();assert len(entries)==len({e.filename for e in entries})<1000
  assert sum(e.file_size for e in entries)<4*1024**3
  for e in entries:
   path=PurePosixPath(e.filename);assert not path.is_absolute() and '..' not in path.parts and '\\' not in e.filename and ':' not in e.filename and not stat.S_ISLNK(e.external_attr>>16)
  if name=='open-office-studio-Linux':
   manifest=PLAN.parent/'input-contract/linux-central-directory.json'
   assert sha(manifest.read_bytes())==p['centralDirectorySha256']
   expected=json.loads(manifest.read_bytes())
   assert expected['artifactId']==pin['id'] and expected['officialArchiveBytes']==pin['bytes']
   actual=[dict(name=e.filename,uncompressedBytes=e.file_size,compressedBytes=e.compress_size,compressionMethod=e.compress_type,localHeaderOffset=e.header_offset,crc32=f'{e.CRC:08x}') for e in entries]
   assert actual==expected['members'], 'Exact original member list including vendor launchers; never emit/execute extras'
  assert member in z.namelist() and len([x for x in entries if x.filename==member])==1
  data=z.read(member)
 return data
archivePin=dict(id=p['artifactId'],sha256=p['artifactZipSha256'],bytes=p['artifactBytes'])
reportPin=p['reportArtifact']
rawReport=artifact(reportPin,'pakketcontrole-Linux',p['reportMember'],2*1024**2)
assert sha(rawReport)==p['canonicalReportSha256'];(out/'canonical-report.json').write_bytes(rawReport)
report=json.loads(rawReport)
assert report['platform']=='linux' and report['programma']=='open-office-studio' and report['versie']==app['version']
data=artifact(archivePin,'open-office-studio-Linux',p['packageMember'],2*1024**3)
assert sha(data)==p['packageSha256'] and len(data)==p['packageBytes']
name=PurePosixPath(p['packageMember']).name;assert name=='Open Office Studio_2026.48.2_amd64.deb'
entry=[x for x in report['pakketten'] if x['naam']==name];assert len(entry)==1 and entry[0]['sha256']==p['packageSha256'] and entry[0]['bytes']==len(data)
package=out/name;package.write_bytes(data)
for field,wanted in [('Package','open-office-studio'),('Version',app['version']),('Architecture','amd64')]:
 assert subprocess.check_output(['dpkg-deb','--field',str(package),field],text=True).strip()==wanted
with tempfile.TemporaryDirectory(prefix='candidate482-payload-') as temp:
 subprocess.run(['dpkg-deb','--extract',str(package),temp],check=True)
 binary=Path(temp)/'usr/bin/open-office-studio';b=binary.read_bytes();assert b[:6]==b'\x7fELF\x02\x01'
 payload=sha(b)
 if p.get('installedPayloadSha256'):assert payload==p['installedPayloadSha256']
 desktop=list((Path(temp)/'usr/share/applications').glob('*.desktop'));assert len(desktop)==1
 desktopText=desktop[0].read_text();assert 'open-office-studio' in desktopText
write(out/'verified.json',dict(status='verified-original-artifacts-deb-report-payload',application=app,producer=p,payloadSha256=payload,canonicalReportSha256=sha(rawReport),desktop=desktopText,package=str(package.resolve()),executionRun=os.environ['GITHUB_RUN_ID'],harness=os.environ['GITHUB_SHA']))
print(json.dumps(dict(status='verified',package=str(package),payloadSha256=payload)))
