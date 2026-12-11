"""Read retained allocation4 only. No acquisition, host, ELF execution or signal."""
import base64, hashlib, importlib, io, json, pathlib, re, subprocess, sys, tarfile, zipfile
ROOT=pathlib.Path('C:/Users/alper/Desktop/Documents/ChatGPT/code slaafjes/.local/integration-20261211/issue403-allocation4')
REPO=pathlib.Path('C:/Users/alper/.codex/worktrees/issue403-ci-20261211/open-office-studio')
OUT=pathlib.Path(__file__).resolve().parent
SOURCE='85991f1f317bf6ac81898f4ca6a82f0af9594bdd'
def sha(b):return hashlib.sha256(b).hexdigest()
def load(p):return json.loads(pathlib.Path(p).read_bytes())
archive=ROOT/'original-proof.zip';raw=archive.read_bytes()
assert len(raw)==75568328 and sha(raw)=='6d95513df58d3649a38dcf1943c012b7cfc68b3417c2e3ced62a01af54e0807b'
members=load(ROOT/'members.json');assert len(members)==82
with zipfile.ZipFile(io.BytesIO(raw)) as z:
    assert len(z.infolist())==82 and z.testzip() is None
    assert {x.filename for x in z.infolist()}=={x['path'] for x in members}
    for row in members:
        value=z.read(row['path']);assert len(value)==row['bytes'] and sha(value)==row['sha256']
        assert (ROOT/'unpacked'/row['path']).read_bytes()==value
ranges=[];position=0
for i in range(3):
    value=load(ROOT/f'range-part-{i}.json');assert value['start']==position and value['code']==0 and value['timedOut'] is False
    assert value['header']['status']==206
    assert value['header']['range'].strip()==f"Content-Range: bytes {value['start']}-{value['end']}/{len(raw)}"
    part=raw[value['start']:value['end']+1];assert len(part)==value['bytes'] and sha(part)==value['sha256']
    position=value['end']+1;assert value['persistedBytes']==position;ranges.append(value)
assert position==len(raw)
artifact=load(ROOT/'artifact.json');run=load(ROOT/'run.json');job=load(ROOT/'job.json')
assert artifact['id']==16521011061 and artifact['digest']=='sha256:'+sha(raw) and artifact['workflow_run']['id']==48779861160
assert artifact['workflow_run']['head_sha']==SOURCE and run['head_sha']==SOURCE and run['run_attempt']==1
assert job['id']==149965168765 and job['conclusion']=='failure' and job['started_at']<=artifact['created_at']<=job['completed_at']
p=ROOT/'unpacked/open-office-studio/open-office-studio/.local/issue403-ci'
source=load(p/'source.json');ledger=load(p/'package-ledger.json');pre=load(p/'driver-preflight/report.json');fp=load(p/'fingerprint/report.json');cleanup=load(p/'cleanup.json')
assert source['source']==ledger['sourceCommit']==SOURCE and source['tree']==ledger['sourceTree']=='f7a9e758ee5cc7cd41c146c984ffe716fd071123'
assert source['fullGitInputs']==subprocess.check_output(['git','ls-tree','-r',SOURCE],cwd=REPO).decode().splitlines()
request=load(p/'root-request.json');clock=load(p/'first-clock.json');assert clock['request']==request and request['sourceCommit']==SOURCE
assert ledger['traceFlag']=='1' and ledger['identity']=='org.openaec.office-studio.qa403' and ledger['version']=='2026.50.1'
commands=[]
for path in sorted((p/'commands').glob('*.json')):
    value=load(path);assert value['leaseClosed'] and value['ownedRootExitObserved'] and value['remaining']==[]
    assert value['normal']==(path.stem!='fresh-fingerprint')
    assert value['actualReturnCode']==(1 if path.stem=='fresh-fingerprint' else 0)
    commands.append(dict(name=path.name,sha256=sha(path.read_bytes()),normal=value['normal'],actualReturnCode=value['actualReturnCode']))
assert len(commands)==15 and cleanup['closed'] and cleanup['unknownScopedProcesses']==cleanup['remaining']==cleanup['commands']==[] and len(cleanup['alreadyClosedReceipts'])==15
assert cleanup['executionComplete'] is False
tools=load(p/'tools.json');toolchain=load(p/'toolchain.json');provenance=load(p/'driver-provenance.json')
sys.path.insert(0,str(REPO/'qa/issue403-research-20261211'));module=importlib.import_module('driver_provenance')
parts={key:(p/path).read_bytes() for key,path in dict(crates2='tools/.crates2.json',crates1='tools/.crates.toml',binary='tools/bin/tauri-driver',installReceipt='commands/tauri-driver.json',installStdout='commands/tauri-driver.stdout',installStderr='commands/tauri-driver.stderr',helpReceipt='commands/tauri-driver-help.json',helpStdout='commands/tauri-driver-help.stdout',helpStderr='commands/tauri-driver-help.stderr').items()}
value=module.validate_provenance(parts,pathlib.PurePosixPath(tools['tauri-driver']['path']),pathlib.PurePosixPath(tools['tauri-driver']['path']).parent.parent,tools['tauri-driver']['sha256'],toolchain['rustc'])
assert value==provenance==load(p/'prepared.json')['tauriDriverProvenance']
assert pre['ready'] and pre['driverClosed'] and pre['driverExitNormal'] and pre['exitCode']==0 and not pre['appLaunched'] and not pre['sessionCreated']
for report in [pre,fp]:
    status=report['readyStatus'];assert status['outcome']=='READY' and status['status']['ready'] is True and status['httpStatus']==200
    assert status['effectiveURL']=='http://127.0.0.1:'+str(status['endpointsBefore']['proxyPort'])+'/status'
    for when in ['endpointsBefore','endpointsAfter']:
        endpoint=status[when];backend=endpoint['backend'];driver=endpoint['driver']
        assert backend['ppid']==driver['pid'] and backend['uid']==driver['uid'] and backend['start']>=driver['start']
        assert endpoint['backendScope']==request['nonce'] and endpoint['backendSHA256']==tools['WebKitWebDriver']['sha256']
        assert {x['inode'] for x in endpoint['proxyListeners']}<=set(endpoint['proxyFDs']) and {x['inode'] for x in endpoint['nativeListeners']}<=set(endpoint['nativeFDs'])
    assert status['endpointsBefore']['backend']==status['endpointsAfter']['backend']
assert fp['runningELF']['identity']['pid']==14153 and fp['runningELF']['sha256']==ledger['elfSha256'] and fp['driverClosed'] and fp['driverExitCode']==0
assert fp['applicationMetadata']==dict(identifier='org.openaec.office-studio.qa403',tauriVersion='2.12.4',version='2026.50.1')
assert all(fp[k] is False for k in ['functionalPass','tracePass','initPass','normalExit','frontendQualified'])
front=load(p/'fingerprint/readonly-frontend.json');actual_index=(p/'fingerprint/readonly-actual-index.html').read_bytes();expected_index=base64.b64decode(ledger['frontend']['indexBase64'])
assert len(actual_index)==439 and sha(actual_index)==front['indexSha256']=='4423372b7453564e0bea0ff8405710a12e2f7ae6d70dfb357704f03d2d96d13a'
assert actual_index!=expected_index and sha(expected_index)==ledger['frontend']['indexSha256']
assert front['error']=='Error: embedded index bytes differ' and front['moduleBytes']==0 and len(front['responses'])==1 and front['loadedLiteral']==ledger['frontend']['moduleLiteral']=='/assets/index-C9cJ532S.js'
assert b'/assets/index-C9cJ532S.js' in actual_index and b'/assets/index-C9cJ532S.js' in expected_index
deb=(p/'package/original.deb').read_bytes();assert len(deb)==ledger['debBytes'] and sha(deb)==ledger['debSha256']
assert deb[:8]==b'!<arch>\n';offset=8;ar={}
while offset<len(deb):
    header=deb[offset:offset+60];assert header[-2:]==b'`\n';size=int(header[48:58]);name=header[:16].decode().strip().rstrip('/');ar[name]=deb[offset+60:offset+60+size];offset+=60+size+(size%2)
with tarfile.open(fileobj=io.BytesIO(next(v for k,v in ar.items() if k.startswith('control.tar'))),mode='r:*') as t:control=t.extractfile(next(x for x in t if x.name.endswith('/control') or x.name=='control')).read().decode()
assert 'Package: open-office-studio-qa403-shared-context\n' in control and 'Version: 2026.50.1\n' in control and 'zenity' in control
with tarfile.open(fileobj=io.BytesIO(next(v for k,v in ar.items() if k.startswith('data.tar'))),mode='r:*') as t:
    item=next(x for x in t if x.name.lstrip('./')=='usr/bin/open-office-studio');elf=t.extractfile(item).read()
assert len(elf)==ledger['elfBytes'] and sha(elf)==ledger['elfSha256'] and elf[:6]==b'\x7fELF\x02\x01'
receipt=dict(status='QUALIFIED_FAILED_ALLOCATION_BEFORE_FRONTEND_QUALIFICATION',sourceCommit=SOURCE,sourceTree=ledger['sourceTree'],run=48779861160,attempt=1,job=149965168765,artifact=16521011061,archive=dict(localRetained=str(archive),bytes=len(raw),sha256=sha(raw),members=82,allMemberCRCHashAndUnpackedBytesVerified=True,retainedOfficialMetadataOnly=True),transport=dict(nonOverlapping206Ranges=ranges,completeWholeFiles=1,automaticRetry=False,reviewerAcquisitionCalls=0,underlyingWireRedirectCountNotObserved=True),package=dict(debBytes=len(deb),debSha256=sha(deb),control=control,independentlyReadPayloadELFBytes=len(elf),independentlyReadPayloadELFSha256=sha(elf),installedAndRunningEquality='Producer receipts; no live installed/running ELF read or execution by reviewer'),preBuildDriver=dict(ready=True,driverExitNormal=True,driverClosed=True,heldDriverPID=pre['driver']['pid'],closureAlsoCommandLeaseClosed=True),fingerprint=dict(ready=True,runningPID=14153,runningELFSha256=fp['runningELF']['sha256'],applicationMetadata=fp['applicationMetadata'],actualEnvironment=fp['actualEnvironment'],frontend=front,primaryError=fp['primaryError'],moduleFetchReached=False,frontendQualified=False,initPass=False,functionalPass=False,tracePass=False,normalExit=False,driverClosed=True,driverExitCode=0,indexExpectedSha256=sha(expected_index),indexActualSha256=sha(actual_index),indexActualBytes=len(actual_index),loadedModuleLiteralExact=True),supportedHelpAndCargoProvenanceFreshMatch=True,commands=commands,cleanup=cleanup,limits=['No HTTP/host/app/ELF/signals performed by reviewer; only retained bytes and Git objects read.','App launch, node presence, metadata and driver ready do not certify editor initialization or functional403acceptance.','First frontend mismatch preserved; module fetching and four native input lifecycles not reached.','No HTML semantic equivalence, transformation cause or general normalization accepted here.','Historical four failed allocations/consumed nonces remain; source closure for any correction requires separate exact pin.'],sidecarHashes={x.name:sha(x.read_bytes()) for x in ROOT.glob('*.json')},importantMemberHashes={str(x.relative_to(p)):sha(x.read_bytes()) for x in [p/'source.json',p/'package-ledger.json',p/'driver-provenance.json',p/'driver-preflight/report.json',p/'fingerprint/report.json',p/'fingerprint/protocol.jsonl',p/'fingerprint/readonly-frontend.json',p/'cleanup.json']})
(OUT/'receipt.json').write_bytes((json.dumps(receipt,indent=2)+'\n').encode());print('receiptSHA',sha((OUT/'receipt.json').read_bytes()))
