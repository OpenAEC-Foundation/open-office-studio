"""Offline exact original helper-failure audit. No app, network or dispatch."""
from pathlib import Path, PurePosixPath
import argparse, datetime, hashlib, io, json, plistlib, subprocess, zipfile

SOURCE='5b2685b30ddd439a8772ea45e92602fec31374fe'
APP='460c5dd9fb22db337cbfcb00f49d68a88cb253d1'
ZIP='a3bb9e63d84d352b151b9de6697b88838e6df7a9a5e8bd0680fba9e977da4fd7'
APPROVAL='0e1eb8b22f04da8dd02b9c9532f523018c4da2960ff0b2e67c18d412c4c9f8e7'

def sha(b):return hashlib.sha256(b).hexdigest()
def need(v,m):
    if not v:raise ValueError(m)

def audit(original,approval,runtime):
    raw=Path(original).read_bytes();need(len(raw)==134631 and sha(raw)==ZIP,'Wrong original ZIP')
    a_raw=Path(approval).read_bytes();need(sha(a_raw)==APPROVAL,'Wrong approval');a=json.loads(a_raw)
    need(a['producerCommit']==SOURCE and a['appCommit']==APP,'Wrong approved source')
    git=lambda name:subprocess.check_output(['git','show',SOURCE+':'+name],cwd=runtime)
    m=git('qa/mac-release496-native/files.json');need(sha(m)==a['filesManifestSha256'],'Manifest differs');manifest=json.loads(m)
    for path,h in manifest.items():need(sha(git(path))==h,'Canonical source differs: '+path)
    need(sha(git('.github/workflows/release.yml'))==a['workflowSha256'],'Workflow differs')
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        names=z.namelist();need(len(names)==len(set(names)) and z.testzip() is None,'ZIP duplicate/CRC')
        need(all(not PurePosixPath(n).is_absolute() and '..' not in PurePosixPath(n).parts and '\\' not in n for n in names),'Unsafe member')
        p='mac496-native-proof/';read=lambda n:z.read(p+n);value=lambda n:json.loads(read(n))
        index=value('evidence-index.json')['files'];need(len(index)==len({r['file'] for r in index}),'Duplicate index')
        for r in index:need(len(read(r['file']))==r['bytes'] and sha(read(r['file']))==r['sha256'],'Changed member: '+r['file'])
        need({n[len(p):] for n in names if n.startswith(p) and not n.endswith('/') and n!=p+'evidence-index.json'}=={r['file'] for r in index},'Incomplete index')
        allocation=json.loads(z.read('mac496-allocation.json'));j=allocation['job']
        need(j['id']==144985116246 and j['run_id']==47316537343 and j['run_attempt']==1 and j['head_sha']==SOURCE,'Wrong allocated job')
        for n in names:
            if n.startswith(p) and '/command-' in n and n.endswith('.json'):
                c=json.loads(z.read(n))
                for suffix,key in [('.stdout','stdoutSha256'),('.stderr','stderrSha256')]:need(sha(z.read(n[:-5]+suffix))==c[key],'Command raw stream differs')
        report=value('report.json');need(report['requestSha256']==APPROVAL and report['appCommit']==APP and report['signatureVerificationPassed'] is True and report['cases']==[],'Report binding differs')
        need(report['error']=='Native helper blocked; see response 16','Different failure')
        before=value('identity-mounted-before.json');installed=value('identity-installed-before.json');anchor=value('identity-anchor.json')
        need(before==installed==anchor,'Mounted/copied/anchor differs')
        phases=[]
        for phase,base in [('mounted-before',6),('installed-before',14)]:
            inv=value('inventory-'+phase+'.json');rows=inv['entries']
            need(sha(json.dumps(rows,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode())==inv['sha256']==anchor['inventorySha256'],'Inventory digest differs')
            info=read('Info-'+phase+'.plist');cf=plistlib.loads(info)
            need(sha(info)==anchor['infoSha256'] and cf['CFBundleIdentifier']==anchor['identifier']=='org.openaec.office-studio' and cf['CFBundleShortVersionString']=='2026.49.6','CF identity differs')
            need(next(r for r in rows if r['path']=='Contents/Info.plist')['sha256']==sha(info),'Inventory Info differs')
            need(next(r for r in rows if r['path']=='Contents/MacOS/open-office-studio')['sha256']==anchor['executableSha256'],'Inventory MachO differs')
            command=lambda n:value('commands/command-'+f'{n:03}'+'.json')
            stream=lambda n,s:read('commands/command-'+f'{n:03}'+s)
            for n in range(base,base+7):need(command(n)['exitCode']==0 and command(n)['processGroupDrained'] is True,'Apple command did not complete0')
            app=command(base+1)['argv'][-1];display=(stream(base+2,'.stdout')+stream(base+2,'.stderr')).decode()
            need((stream(base+3,'.stdout')+stream(base+3,'.stderr')).decode()==app+': accepted\nsource=Notarized Developer ID\n','Assessor differs')
            for field in ['Authority=Developer ID Application: Maarten Vroegindeweij (7KFV4QY98M)','TeamIdentifier=7KFV4QY98M','Notarization Ticket=stapled','flags=0x10000(runtime)']:need(field in display,'Signature raw field differs')
            certs=[read('certificates/'+phase+'/certificate'+str(i)) for i in range(3)]
            need([sha(c) for c in certs]==anchor['certificateSha256'] and certs[0]==git('qa/mac-release496-native/fixtures/released496-leaf.der'),'Actual fixed DER differs')
            phases.append({'phase':phase,'inventory':inv['sha256'],'inventoryEntries':len(rows),'appleCommands0':True,'exactReferenceLeaf':True})
        need(value('inventory-mounted-before.json')==value('inventory-installed-before.json'),'Inventory copy differs')
        dmg=value('actual-dmg.json');need(dmg['bytes']==74639643 and dmg['sha256']=='3ebfb6b03ef449654ba3f813ffceacb29597cf7e9483b789cf1c9878fc2a88e9' and dmg['fullyHashedBeforeMount'] is True,'Whole DMG differs')
        caps=value('compile-capabilities.json');need(caps['actualSwiftCompile'] is True and all(caps['capabilities'][k] for k in ['accessibility','eventPosting','screenCapture']),'Actual capability differs')
        launch=value('launch-1965.json');need(launch['pid']==1965 and launch['documentSha256']=='0ade183fe9fae3e871b0590996afba8338f02e7fa59d2cf1699a0857d688c6dd','Wrong own document launch')
        inspect=value('responses/015.json');need(inspect['treeComplete'] is True and inspect['pid']==inspect['frontmostPid']==1965 and inspect['focus']==4 and len(inspect['nodes'])==35,'Different last complete snapshot')
        focus=inspect['nodes'][4];need(focus['role']=='AXWebArea' and not any(n.get('description')=='Document input' for n in inspect['nodes']),'Different document-focus readiness')
        need(not any(n['role'] in ['AXDialog','AXSheet'] or n.get('modal') is True for n in inspect['nodes']),'Different modal state')
        failed=value('responses/016.json');need(failed=={'error':'blocked("Unreadable AX attribute: AXSubrole")','functionalPass':False,'status':'blocked'},'Different helper failure')
        cmd=value('commands/command-037.json');need(cmd['argv'][1]=='maximize-once' and cmd['exitCode']==3 and read('commands/command-037.stderr')==b'' and json.loads(read('commands/command-037.stdout'))==failed,'Helper raw output differs')
        requests=[value(n[len(p):]) for n in names if n.startswith(p+'requests/') and n.endswith('.json')]
        need(not any(r.get('action') for r in requests),'Unexpected body/key action')
        need(not any(n.startswith(p+'images/') or n.startswith(p+'acquisitions/') for n in names),'Unexpected image/acquisition')
        marker_names=[n for n in names if n.startswith(p+'guard-payloads/') and '/maximize-' in n]
        need(marker_names==[],'Maximize marker was reached')
        wrapper=git('qa/mac-release496-native/main.swift').decode()
        # Source ordering closes the non-input boundary; no AX error code/node
        # is fabricated from the helper's intentionally short final error.
        need(wrapper.index('folder.appendingPathComponent("maximize-')<wrapper.index('AXUIElementPerformAction(target'),'Unexpected Maximize marker order')
        cleanup=value('always-cleanup.json');need(cleanup['status']=='CLEANUP_PASS' and cleanup['errors']==[] and cleanup['forcedOwnAppStop'] is True and cleanup['normalLifecycle'] is False,'Different cleanup')
        cp=next(n[len(p):] for n in names if 'cleanup-commands' in n and n.endswith('/command-001.json')).rsplit('/',1)[0]
        need(json.loads(read(cp+'/command-004.stdout'))['status']=='not-running' and json.loads(read(cp+'/command-006.stdout'))['apps']==[] and value(cp+'/command-007.json')['exitCode']==0 and b'ejected' in read(cp+'/command-007.stdout'),'Cleanup termination/detach missing')
        return {'verdict':'FAIL_PRESERVED_AX_SUBROLE_READ_BEFORE_MAXIMIZE_ACTION_OR_BODY_ACQUISITION',
          'recordedUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(),'run':47316537343,'job':144985116246,'attempt':1,
          'consumerCommit':SOURCE,'appCommit':APP,'approvalSha256':APPROVAL,'artifactId':15831142473,'originalZipSha256':ZIP,
          'zipBytes':len(raw),'members':len(names),'verifiedIndexRows':len(index),'canonicalRuntimeFilesVerified':len(manifest),
          'prelaunchSignatureAndIdentity':{'phases':phases,'mountedCopiedAnchorEqual':True,'executableSha256':anchor['executableSha256'],'infoSha256':anchor['infoSha256'],'inventorySha256':anchor['inventorySha256'],'postTrialIdentityChecks':'NOTRUN','limit':'Proof digest joins independently replayed; main MachO bytes are not retained for independent payload rehash.'},
          'compileAndCapabilities':caps,'actualLaunch':launch,'lastCompleteAX':{'response':15,'at':inspect['at'],'nodes':35,'focus':focus,'window':inspect['window'],'screen':inspect['screen'],'noRecordedModal':True,'noDocumentInputNode':True},
          'failure':{'operation':'maximize-once','command':37,'requestResponse':16,'exitCode':3,'stdout':failed,'stderrBytes':0,'underlyingAXErrorCode':'NOT_RECORDED','failingNode':'NOT_RECORDED','exactPhase':'Initial full observe OR first freshModals; short error cannot distinguish. Both precede marker and AXPress.'},
          'inputLedger':{'performRequests':0,'bodyKeySaveQuitRequests':0,'screenshots':0,'acquisitions':0,'maximizeActionReached':False,'basis':'Complete copied guard subtree has no marker which canonical source writes before AXPress. No successful Maximize receipt or post-action evidence.','limit':'No universal observation of external/OS events is claimed.'},
          'actualAppStateLimits':['Owned Writer path/CF/MachO and active unique window are recorded. The window exceeds the main display; Python therefore calls the existing Maximize-once wrapper.','Last complete AX focus is WebArea rather than Document input. This is a readiness observation, not proof of missing rendered text. No original screenshot exists in this run.','Earlier launch reads also failed Unique focused window/AXRole/AXSubrole before one complete35-node snapshot. No exact errno or node is available.','All three prelaunch capability booleans were true; this does not establish a privacy denial or a permanent OS limitation.'],
          'cleanup':cleanup,'cleanupInterpretation':'Owned PID1965 not-running, apps[], detach0. Step1 intentionally rejects forced termination as normal lifecycle. No recorded cleanup error/resource leak; no normal CmdQ acceptance.',
          'open':['Passive OCR delta NOT_EXERCISED','Writer/Presentation edit/save/normalCmdQ/newPID NOTRUN','Spreadsheet NOTRUN','Original save cause OPEN'],
          'authority':{'newRuntimeEdit':False,'newHost':False,'newDownload':False,'newNative':False,'retry':False,'mainChanged':False}}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('zip');p.add_argument('approval');p.add_argument('runtime');p.add_argument('output');a=p.parse_args()
    result=audit(a.zip,a.approval,a.runtime)
    with Path(a.output).open('x',encoding='utf-8',newline='\n') as f:f.write(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
    print(json.dumps({k:result[k] for k in ['verdict','members','verifiedIndexRows','canonicalRuntimeFilesVerified']}))
