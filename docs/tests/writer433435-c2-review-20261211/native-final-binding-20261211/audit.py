"""Offline final source/package/process/output binding; never execute the app."""
import sys
sys.dont_write_bytecode=True
import argparse,datetime as dt,hashlib,importlib.util,json,pathlib,struct,subprocess,zipfile
HERE=pathlib.Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('offline_package_reader',HERE.parent/'runtime-audit.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
def sha(b):return hashlib.sha256(b).hexdigest()
def file_hash(p):
 h=hashlib.sha256()
 with pathlib.Path(p).open('rb') as f:
  for b in iter(lambda:f.read(1024*1024),b''):h.update(b)
 return h.hexdigest()
def js(n):return json.loads((HERE/'raw'/n).read_bytes())
def utc(s):return dt.datetime.fromisoformat(s.replace('Z','+00:00'))
ap=argparse.ArgumentParser();ap.add_argument('--package-cache',required=True);a=ap.parse_args()
cache=pathlib.Path(a.package_cache)
archive=js('archive-verification.json');app=r.APP;tree=r.TREE
assert archive['source']==app and archive['tree']==tree and archive['run']==48761149346 and archive['attempt']==1
repo=HERE.parents[3]
assert subprocess.check_output(['git','-C',str(repo),'rev-parse',app+'^{tree}']).decode().strip()==tree
producer=js('producer-run-api.json');assert producer['headSha']==app and producer['status']=='completed' and producer['conclusion']=='success'
windows=[j for j in producer['jobs'] if j['databaseId']==149901111493]
assert len(windows)==1 and windows[0]['conclusion']=='success'
archives=[]
for apiname,filename in [('office-artifact-api.json','office.zip'),('report-artifact-api.json','package-report.zip')]:
 api=js(apiname);p=cache/filename
 assert api['workflow_run']['id']==48761149346 and api['workflow_run']['head_sha']==app and not api['expired']
 assert p.stat().st_size==api['size_in_bytes'] and file_hash(p)==api['digest'].split(':')[1]
 assert utc(windows[0]['startedAt'])<=utc(api['created_at'])<=utc(windows[0]['completedAt'])
 z=zipfile.ZipFile(p);assert z.testzip() is None
 assert len(z.namelist())==1 and all(r.safe(n) for n in z.namelist())
 name=z.namelist()[0];member=z.read(name)
 witness=next(w for w in archive['archives'] if w['artifact']==api['id'])
 assert witness['sha256']==file_hash(p) and witness['bytes']==p.stat().st_size and witness['members']==[{'name':name,'bytes':len(member),'sha256':sha(member)}]
 if filename=='office.zip':
  ins=js('installer-identity.json');assert ins['Length']==len(member) and ins['SHA256'].lower()==sha(member)
  assert file_hash(cache/pathlib.PurePosixPath(name))==sha(member)
  report=js('pakketcontrole-Windows.json');assert report['pakketten'][0]['sha256']==sha(member)
  assert report['pakketten'][0]['bytes']==len(member) and report['versie']=='2026.50.1'
 else:assert member==(HERE/'raw/pakketcontrole-Windows.json').read_bytes()
 archives.append({'artifact':api['id'],'bytes':p.stat().st_size,'sha256':file_hash(p),'members':[{'name':name,'bytes':len(member),'sha256':sha(member)}],'allCRC':True})
installed=js('installed-identity.json');p=pathlib.Path(installed['Path'])
assert p.stat().st_size==installed['Bytes']==85124608 and file_hash(p)==installed['SHA256'].lower()
with p.open('rb') as f:
 assert f.read(2)==b'MZ';f.seek(0x3c);off=struct.unpack('<I',f.read(4))[0];f.seek(off);assert f.read(4)==b'PE\x00\x00';machine=struct.unpack('<H',f.read(2))[0];f.seek(off+24);magic=struct.unpack('<H',f.read(2))[0]
assert machine==0x8664 and magic==0x20b
assert installed['FileVersion']=='2026.50.1' and installed['Authenticode']=='NotSigned'
readback=js('independent-windows-file-metadata.json')
assert readback['installed']['Path']==installed['Path'] and readback['installed']['FileVersion']=='2026.50.1' and readback['installed']['Authenticode']=='NotSigned'
assert readback['installer']['SHA256'].lower()==js('installer-identity.json')['SHA256'].lower() and readback['installer']['Authenticode']=='NotSigned'
lives=[];previous=None
for i,pid in enumerate([25396,15164,16164],1):
 start=js(f'native-lifetime{i}-start.json');end=js(f'native-lifetime{i}-exit.json')
 assert start['pid']==end['pid']==pid and start['path']==end['path']==installed['Path'] and start['birth']==end['birth'] and end['exitCode']==0
 assert utc(start['birth'])<=utc(start['observedAt'])<utc(end['exitedAt'])
 if previous:assert previous<utc(start['birth'])
 previous=utc(end['exitedAt']);lives.append({'start':start,'exit':end})
native=HERE.parent/'native-fastpair-20261211/raw'
for name in ['433-real-fast-pair.docx','433-fast-undo.docx','433-fast-redo.docx']:
 assert (native/name).is_file()
reopened=r.package((HERE/'raw/433-fast-reopened.docx').read_bytes(),True)
wanted=[{'text':'BOLD ITALIC tailBOLD ITALIC tail','bold':list(range(16,20)),'italic':list(range(21,27))}]
assert reopened['paragraphs']==wanted and r.package((native/'433-fast-redo.docx').read_bytes(),True)['paragraphs']==wanted
visible=js('433-fast-new-pid-reopened.json')
assert visible['pid']==16164 and installed['Path'] in visible['window']['app'] and visible['window']['title']=='433-real-fast-pair.docx — Open Office Studio (Text)'
assert utc(lives[2]['start']['birth'])<utc(visible['observedAt'])<utc(lives[2]['exit']['exitedAt'])
assert any('5 words, 32 characters' in x for x in visible['textWitness'])
cleanup=js('cleanup-observed.json')
assert cleanup['ownOfficeWindowsAbsent'] and cleanup['ownHtmlBrowserWindowAbsent'] and cleanup['privateUserWindowNotClosed'] and cleanup['normalExitPids']==[25396,15164,16164]
assert utc(lives[-1]['exit']['exitedAt'])<utc(cleanup['observedAt'])
assert archive['nativeStarted'] is False and cleanup['finalKernelResetPending'] is True
workflow=subprocess.check_output(['git','-C',str(repo),'show',app+':.github/workflows/desktop.yml'])
assert b'github.event.pull_request.head.sha || github.sha' in workflow and b'pnpm desktop:build --bundles nsis' in workflow
result={'status':'PASS_BOUNDED_WINDOWS_NATIVE_433_DATA_AND_IDENTITY_WITH_LIMITS','appSource':app,'appTree':tree,
 'producerRun':48761149346,'attempt':1,'windowsJob':149901111493,'producerSourceCheckout':'Exact supplied APP source; canonical desktop workflow selects PR head or event SHA and builds NSIS',
 'workflowSha256':sha(workflow),'actualArchiveRehashes':archives,
 'actualInstalledPE':{'path':installed['Path'],'bytes':p.stat().st_size,'sha256':file_hash(p),'machine':'AMD64/0x8664','optionalHeader':'PE32+/0x20b','fileVersion':installed['FileVersion'],'authenticode':'NotSigned'},
 'installationBindingLimit':'Official immutable producer source and whole installer bytes are bound; installed PE matches independent actual hash, version/path and operator identity. The producer report does not retain an inner-PE hash and this review did not install/extract or cryptographically equate the installed PE to an NSIS inner member.',
 'lifetimes':lives,'reopenedDocx':reopened,'reopenVisibleReceipt':visible,'reopenImageViewed':True,
 'cleanupSnapshot':cleanup,'laterKernelReset':{'status':'ROOT_RELAYED_OWNER_TOOL_CONFIRMATION','atUTC':'2026-12-11T11:00:07Z','source':'Root task/message: owner supported runtime reset confirmed later than retained cleanup snapshot','independentlyObservedByReviewer':False},
 'priorSnapshots':{'archiveVerificationNativeStartedFalse':'PRE-native package verification, not final execution status','cleanupFinalKernelResetPendingTrue':'10:59:59 retained snapshot, not overwritten with a fabricated reset flag'},
 'limits':['Immediate435 native remains DELIVERY_NOT_QUALIFIED; delayed rich control is not substituted.','Unsigned development test package, not signed release acceptance.','Normal exit0/path/birth records and final own-window absence are retained; there is no exhaustive helper-process or yellow-border disappearance proof.','Native141ms is the prior API envelope, not physical key latency or a genuine event/MIME transcript.','No physical Mac shortcut, fullnative suite or universal font/size claim.'],
 'reviewerExecution':'Offline local byte/source/process-receipt/XML/image reads only; no GUI/capture/app/browser/SDK/input/CI/host/GET.'}
(HERE/'audit.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'status':result['status'],'actualInstalledPE':result['actualInstalledPE'],'reopened':reopened['sha256'],'lifetimes':[l['exit']['pid'] for l in lives]}))
