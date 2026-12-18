"""Offline audit of the retained small producer proof. Never executes native tools."""
from pathlib import Path,PurePosixPath
import base64,hashlib,json,plistlib,stat,subprocess,zipfile,zlib
D=Path(__file__).resolve().parent
P=D/'proof'
APP='5ceb85f2fd47604a039a185e25b055bbbde6c130'
TREE='16fcefa341cc114e857bb61e312410190cf200dc'
ZIP_SHA='f435920c3086eac7327af529d815a4c1fe96a4117527b8a9c4e8efd2f6dfada9'
sha=lambda b:hashlib.sha256(b).hexdigest()
def load(p):return json.loads(p.read_bytes())
def blob(p):return subprocess.check_output(['git','show',APP+':'+p],cwd=D,timeout=5)
def stream(r):
 b=base64.b64decode(r['base64'],validate=True)
 assert len(b)==r['bytes']and sha(b)==r['sha256']
 assert b.decode('utf-8',errors='replace')==r['utf8']
 return b
def command(r):
 assert not r['timedOut']and not r.get('error')
 return {k:stream(r[k])for k in ['stdout','stderr']}
def audit():
 raw=(P/'original-proof.zip').read_bytes();assert len(raw)==1171810 and sha(raw)==ZIP_SHA
 art,job,run=load(P/'artifact.json'),load(P/'job.json'),load(P/'run.json')
 assert art['id']==17209134008 and art['size_in_bytes']==len(raw)and art['digest']=='sha256:'+ZIP_SHA
 assert art['workflow_run']['id']==run['id']==50255902048
 assert art['workflow_run']['head_sha']==run['head_sha']==job['head_sha']==APP
 assert run['run_attempt']==job['run_attempt']==1 and job['id']==155002258979
 assert run['event']=='workflow_dispatch'and run['path']=='.github/workflows/desktop.yml'
 assert job['status']=='completed'and job['conclusion']=='success'
 assert job['started_at']<=art['created_at']<=job['completed_at']
 steps={s['name']:s for s in job['steps']}
 for n in ['macOS-pakket bouwen','Werkelijke macOS-bundelidentiteit en handtekening vastleggen','Bestandskoppelingen in de gebouwde macOS-app controleren','Bestanden native via macOS openen bij starten en in de draaiende app','Pakketrapport bewaren']:assert steps[n]['conclusion']=='success'
 members=load(P/'members.json');assert len(members)==26 and len({r['path']for r in members})==26
 expected={r['path']:r for r in members};contents={}
 with zipfile.ZipFile(P/'original-proof.zip')as z:
  assert z.testzip()is None and len(z.infolist())==26 and len(set(z.namelist()))==26 and set(z.namelist())==set(expected)
  for i in z.infolist():
   p=PurePosixPath(i.filename);assert not p.is_absolute()and '..'not in p.parts and '\\'not in i.filename and not stat.S_ISLNK(i.external_attr>>16)
   b=z.read(i);r=expected[i.filename];assert len(b)==r['bytes']==i.file_size and sha(b)==r['sha256']and format(zlib.crc32(b)&0xffffffff,'08x')==r['crc32'];contents[i.filename]=b
 sig=json.loads(contents['pakketcontrole-macOS-signature.json']);opened=json.loads(contents['pakketcontrole-macOS-openen.json']);assoc=json.loads(contents['pakketcontrole-macOS.json'])
 assert sig['collectionComplete']and sig['errors']==[]and not sig['nativeFunctionalAcceptance']and not sig['releaseSignatureAcceptance']
 cfg=blob('src-tauri/tauri.conf.json');script=blob('scripts/registreer-macos-pakketidentiteit.py')
 assert sha(cfg)==sig['configSha256']and sha(script)==sig['scriptSha256']
 config=json.loads(cfg);assert config['identifier']=='org.openaec.office-studio'and config['version']=='2026.51.1'
 assert sig['producer']=={'GITHUB_SHA':APP,'GITHUB_RUN_ID':'50255902048','GITHUB_RUN_ATTEMPT':'1','GITHUB_JOB':'desktop','RUNNER_OS':'macOS','RUNNER_ARCH':'ARM64'}
 assert command(sig['sourceHead'])['stdout']==(APP+'\n').encode()and sig['sourceHead']['exitCode']==0
 assert command(sig['sourceTree'])['stdout']==(TREE+'\n').encode()and sig['sourceTree']['exitCode']==0
 for c in sig['commands'].values():command(c)
 assert sig['commands']['lipo']['exitCode']==0 and stream(sig['commands']['lipo']['stdout'])==b'arm64\n'
 assert sig['commands']['codesignVerify']['exitCode']==1
 display=stream(sig['commands']['codesignDisplay']['stderr']).decode();verify=stream(sig['commands']['codesignVerify']['stderr']).decode()
 for value in ['Signature=adhoc','Info.plist=not bound','TeamIdentifier=not set','Sealed Resources=none']:assert value in display
 assert 'code has no resources but signature indicates they must be present'in verify
 inv=sig['inventory'];enc=json.dumps(inv['entries'],sort_keys=True,separators=(',',':'),ensure_ascii=True).encode();assert sha(enc)==inv['sha256']==sig['inventoryAfterSha256']and sig['bundleEntriesUnchanged']
 paths={r['path']:r for r in inv['entries']};assert len(paths)==len(inv['entries'])==7
 info=sig['infoPlist'];info_raw=base64.b64decode(info['rawBase64'],validate=True);plist=plistlib.loads(info_raw)
 assert len(info_raw)==info['bytes']==paths['Contents/Info.plist']['bytes']and sha(info_raw)==info['sha256']==paths['Contents/Info.plist']['sha256']==assoc['plistSha256']
 assert plist['CFBundleIdentifier']==config['identifier']==info['identifier']==assoc['identifier']
 assert plist['CFBundleShortVersionString']==plist['CFBundleVersion']==config['version']==info['version']==info['bundleVersion']
 assert plist['CFBundleExecutable']==info['executable']=='open-office-studio'
 extensions=sorted({x for t in plist['CFBundleDocumentTypes']for x in t.get('CFBundleTypeExtensions',[])})
 assert extensions==assoc['extensies']and len(extensions)==assoc['aantal']==32
 main=sig['mainMachO'];assert main['path']=='Contents/MacOS/open-office-studio'and main['sha256']==paths[main['path']]['sha256']and main['bytes']==paths[main['path']]['bytes']==80266320
 assert main['magicHex']=='cffaedfe'and main['recognizedMachOMagic']
 writer=[r for r in opened['stappen']if 'writer'in r];links=[r for r in opened['stappen']if 'naam'in r]
 assert len(writer)==4 and len({r['pid']for r in writer})==4 and len(links)==2 and opened['eigenAppAfgesloten']
 for r in links:assert r['viaLaunchServicesVerwerkt']and r['eenAppProces']and r['bronOngewijzigd']
 images=[]
 for r in writer:
  n=f"writer-{r['formaat']}-{r['writer']}.png";last=r['eersteLint'];assert sha(contents[n])==last['sha256']
  assert not r['eersteOpnameLeesbaar']and last['lint']and last['documenttekst']and last['scherm']['lint']and last['scherm']['documenttekst']
  assert last['seconden']==r['secondenTotLeesbaar']and r['gevraagdeVensterregio']==r['gemetenVensterregio']=='12,31,1000,668'
  assert last==r['opnamen'][-1]and all(not x['lint']or not x['documenttekst']for x in r['opnamen'][:-1])
  images.append({'path':n,'sha256':sha(contents[n]),'bytes':len(contents[n]),'recordedPid':r['pid'],'recordedSecondsToReadability':r['secondenTotLeesbaar'],'previousProcessClosedVia':r['vorigProcesAfgeslotenVia']})
 assert [r['vorigProcesAfgeslotenVia']for r in writer]==['NSRunningApplication.terminate']*3+['SIGTERM']
 return {'schema':'native454-small-proof-offline-audit-v1','status':'PASS_BOUNDED_OFFLINE_PROOF_JOINS_WITH_SIGNATURE_AND_FUNCTIONAL_LIMITS','artifact':{'id':art['id'],'bytes':len(raw),'sha256':ZIP_SHA,'crcAndMemberHashesVerified':26},'run':{'id':run['id'],'attempt':run['run_attempt'],'cachedStatus':run['status'],'cachedConclusion':run['conclusion'],'qualification':'Snapshot only; not promoted to whole-run success'},'job':{'id':job['id'],'status':job['status'],'conclusion':job['conclusion']},'source':{'eventHead':run['head_sha'],'actualCheckoutHead':sig['sourceHead']['stdout']['utf8'].strip(),'actualTree':sig['sourceTree']['stdout']['utf8'].strip(),'configSha256':sha(cfg),'collectorGitSha256':sha(script),'eventEqualsActualCheckout':True},'infoPlist':{'sha256':sha(info_raw),'identifier':plist['CFBundleIdentifier'],'version':plist['CFBundleShortVersionString'],'executable':plist['CFBundleExecutable'],'associations':32},'producerInventory':{'entries':len(paths),'recordedSha256':inv['sha256'],'internallyRecomputedManifestSha256':sha(enc),'beforeAfterEqualReported':True,'mainExecutableRecordedBytes':main['bytes'],'mainExecutableRecordedSha256':main['sha256'],'mainExecutableIndependentlyRehashed':False,'limits':'Executable/icon bytes absent from this small proof; producer-reported inventory joins only; extended attributes absent'},'signature':{'actualVerifyExitCode':1,'releaseSignatureAcceptance':'FAIL_NOT_RELEASE_SIGNED','display':'adhoc/linker-signed; Info.plist not bound; TeamIdentifier not set; Sealed Resources none','collectionCompleteIsNotSignaturePass':True},'launchServices':links,'writerFinalImages':images,'lifecycle':{'distinctRecordedWriterPids':4,'priorCloseMethods':[r['vorigProcesAfgeslotenVia']for r in writer],'finalOwnAppClosedReported':True,'qualification':'Reopen with distinct PIDs recorded, not four normal exit0 processes; source final cleanup also uses SIGTERM'},'runtimeClaims':'Launch/open/readability only; no edit/save/reopen-of-saved-output or new feature acceptance','reviewerNativeExecution':False}
if __name__=='__main__':
 result=audit();(D/'offline-result.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8',newline='\n');print(json.dumps({'status':result['status'],'members':26,'images':4,'signatureVerifyExit':1,'nativeExecution':False}))
