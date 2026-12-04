"""Offline audit of the one preserved 47310611915 ZIP; no runtime operations."""
from pathlib import Path, PurePosixPath
import argparse, datetime, hashlib, io, json, plistlib, subprocess, zipfile

ZIP_SHA = '4072ec3939cca755f761d720076ea61b59e76fd3c9662aaef03c8e4255cac74f'
APPROVAL_SHA = 'a915f377e2e4dc7f176d9b2f2bed70a2ffe745007e7dd4e30c8aab77a1b71f7f'
SOURCE = '5530d7ebc97949d76f2c24c0b3bcb446e11958a2'
APP = '460c5dd9fb22db337cbfcb00f49d68a88cb253d1'
LEAF = '2c707e1de72e68120f52658dbf0d2e8075cc160e930e69ab061b4db2b0218d75'
DMG = '3ebfb6b03ef449654ba3f813ffceacb29597cf7e9483b789cf1c9878fc2a88e9'

def sha(b): return hashlib.sha256(b).hexdigest()
def need(v, msg):
    if not v: raise ValueError(msg)

def audit(original, approval, runtime):
    data=Path(original).read_bytes(); need(len(data)==434485 and sha(data)==ZIP_SHA,'Wrong original ZIP')
    raw_approval=Path(approval).read_bytes(); need(sha(raw_approval)==APPROVAL_SHA,'Wrong live approval')
    authority=json.loads(raw_approval); need(authority['producerCommit']==SOURCE and authority['appCommit']==APP,'Wrong source binding')
    git=lambda name:subprocess.check_output(['git','show',SOURCE+':'+name],cwd=runtime)
    manifest=json.loads(git('qa/mac-release496-native/files.json'))
    need(sha(git('qa/mac-release496-native/files.json'))==authority['filesManifestSha256'],'Manifest mismatch')
    for path, digest in manifest.items(): need(sha(git(path))==digest,'Source changed: '+path)
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names=z.namelist(); need(len(names)==len(set(names)) and z.testzip() is None,'ZIP duplicate/CRC')
        need(all(not PurePosixPath(n).is_absolute() and '..' not in PurePosixPath(n).parts and '\\' not in n for n in names),'Unsafe name')
        prefix='mac496-native-proof/'
        read=lambda n:z.read(prefix+n)
        value=lambda n:json.loads(read(n))
        index=value('evidence-index.json')['files']; need(len(index)==len({r['file'] for r in index}),'Duplicate index')
        for r in index: need(len(read(r['file']))==r['bytes'] and sha(read(r['file']))==r['sha256'],'Index mismatch: '+r['file'])
        need({n[len(prefix):] for n in names if n.startswith(prefix) and not n.endswith('/') and n!=prefix+'evidence-index.json'}=={r['file'] for r in index},'Index incomplete')
        report=value('report.json'); need(report['appCommit']==APP and report['requestSha256']==APPROVAL_SHA,'Report binding differs')
        need(report['signatureVerificationPassed'] is True and report['cases']==[] and report['error']=='Expected one confidently visible original body word: Een mooi woord','Different failure')
        allocation=json.loads(z.read('mac496-allocation.json'))
        job=allocation['job']; need(job['id']==144965301689 and job['run_id']==47310611915 and job['run_attempt']==1 and job['head_sha']==SOURCE,'Wrong allocated host')
        need(allocation['allocationEndUTCSeconds']-allocation['workUntilUTCSeconds']==allocation['cleanupUploadReserveSeconds']==300,'Wrong cleanup reserve')
        for n in names:
            if n.startswith(prefix) and '/command-' in n and n.endswith('.json'):
                command=json.loads(z.read(n))
                for suffix,key in [('.stdout','stdoutSha256'),('.stderr','stderrSha256')]:
                    need(sha(z.read(n[:-5]+suffix))==command[key],'Command raw stream differs: '+n)
        mounted=value('identity-mounted-before.json'); installed=value('identity-installed-before.json'); anchor=value('identity-anchor.json')
        need(mounted==installed==anchor,'Prelaunch identity join differs')
        inventories=[]; signatures=[]
        for phase, base in [('mounted-before',6),('installed-before',14)]:
            inv=value('inventory-'+phase+'.json'); entries=inv['entries']
            need(sha(json.dumps(entries,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode())==inv['sha256']==anchor['inventorySha256'],'Inventory digest')
            info=read('Info-'+phase+'.plist'); need(sha(info)==anchor['infoSha256'],'Info digest')
            cf=plistlib.loads(info); need(cf['CFBundleIdentifier']==anchor['identifier']=='org.openaec.office-studio' and cf['CFBundleShortVersionString']=='2026.49.6','CF identity')
            need(next(r for r in entries if r['path']=='Contents/Info.plist')['sha256']==sha(info),'Inventory Info join')
            need(next(r for r in entries if r['path']=='Contents/MacOS/open-office-studio')['sha256']==anchor['executableSha256'],'Inventory MachO join')
            rec=lambda n:value('commands/command-'+f'{n:03}'+'.json')
            stream=lambda n,s:read('commands/command-'+f'{n:03}'+s)
            for n in range(base,base+7): need(rec(n)['exitCode']==0 and rec(n)['processGroupDrained'] is True,'Apple command did not complete')
            app=rec(base+1)['argv'][-1]; display=(stream(base+2,'.stdout')+stream(base+2,'.stderr')).decode()
            assess=(stream(base+3,'.stdout')+stream(base+3,'.stderr')).decode()
            need(assess==app+': accepted\nsource=Notarized Developer ID\n','Different assessor output')
            cn='Developer ID Application: Maarten Vroegindeweij (7KFV4QY98M)'
            for field in ['Authority='+cn,'TeamIdentifier=7KFV4QY98M','Notarization Ticket=stapled','flags=0x10000(runtime)']: need(field in display,'Signature raw field missing')
            certs=[read('certificates/'+phase+'/certificate'+str(i)) for i in range(3)]
            need([sha(c) for c in certs]==anchor['certificateSha256'] and len(certs[0])==1498 and sha(certs[0])==LEAF,'Exported DER mismatch')
            need(certs[0]==git('qa/mac-release496-native/fixtures/released496-leaf.der'),'Actual fixed DER differs')
            inventories.append(inv);signatures.append({'phase':phase,'allCommandsExit0':True,'exactTwoLineAssessment':True,'leafSha256':sha(certs[0])})
        need(inventories[0]==inventories[1],'Mounted/copy inventory differs')
        actual=value('actual-dmg.json'); need(actual['bytes']==74639643 and actual['sha256']==DMG and actual['fullyHashedBeforeMount'] is True,'DMG mismatch')
        caps=value('compile-capabilities.json'); need(caps['actualSwiftCompile'] is True and all(caps['capabilities'][k] for k in ['accessibility','eventPosting','screenCapture']),'Actual capability failure')
        launch=value('launch-1993.json'); need(launch['documentSha256']=='0ade183fe9fae3e871b0590996afba8338f02e7fa59d2cf1699a0857d688c6dd' and launch['pid']==1993,'Wrong opened file')
        requests=[(n,value(n[len(prefix):])) for n in names if n.startswith(prefix+'requests/') and n.endswith('.json')]
        actions=[(n,v['action']) for n,v in requests if v.get('action')]
        need(actions==[(prefix+'requests/022.json','focus-body')],'Different posted action scope')
        action=value('responses/022.json'); need(action['eventsPosted']==3 and action['focusMatchedAfterClick'] is True and action['plan']['kind']=='click','Click not confirmed')
        need(action['before']['focus']==action['after']['focus']==14 and action['before']['treeComplete'] and action['after']['treeComplete'],'Focus changed/partial')
        focus_before=next(n for n in action['before']['nodes'] if n['index']==14); focus_after=next(n for n in action['after']['nodes'] if n['index']==14)
        need(focus_before['role']==focus_after['role']=='AXTextArea' and focus_after['description']=='Document input','Wrong input focus')
        frames=[]
        for stem, expected in [('021','Een mooi woord'),('024','Een mopi woord')]:
            image=read('images/'+stem+'.png'); ocr=value('images/'+stem+'.ocr.json')
            need(sha(image)==ocr['imageSha256'] and ocr['imageModified'] is False,'Original capture changed')
            matches=[r for r in ocr['observations'] if r['text']==expected]; need(len(matches)==1 and matches[0]['confidence']==1,'Different original OCR')
            frames.append({'file':stem+'.png','sha256':sha(image),'ocrText':expected,'confidence':1,'box':matches[0]['normalizedBottomLeft']})
        cleanup=value('always-cleanup.json'); need(cleanup['status']=='CLEANUP_PASS' and cleanup['errors']==[] and cleanup['forcedOwnAppStop'] is True and cleanup['normalLifecycle'] is False,'Cleanup facts differ')
        cp=next(n[len(prefix):] for n in names if n.endswith('/command-001.json') and 'cleanup-commands' in n).rsplit('/',1)[0]
        need(json.loads(read(cp+'/command-004.stdout'))['status']=='not-running' and json.loads(read(cp+'/command-006.stdout'))['apps']==[],'Own process still present in cleanup proof')
        need(value(cp+'/command-007.json')['exitCode']==0 and b'ejected' in read(cp+'/command-007.stdout'),'Detach not confirmed')
        return {'verdict':'FAIL_PRESERVED_EXACT_OCR_GATE_AFTER_ONE_FOCUS_CLICK_NO_EDIT_SAVE_QUIT_ACCEPTANCE',
          'recordedUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(),'run':47310611915,'job':144965301689,'attempt':1,
          'consumerCommit':SOURCE,'appCommit':APP,'approvalSha256':APPROVAL_SHA,'artifactId':15827539006,'originalZipSha256':ZIP_SHA,
          'zipBytes':len(data),'members':len(names),'verifiedIndexRows':len(index),'canonicalRuntimeFilesVerified':len(manifest),
          'actualAllocation':{'job':job['id'],'run':job['run_id'],'attempt':job['run_attempt'],'source':job['head_sha'],'started_at':job['started_at'],'cleanupUploadReserveSeconds':300},
          'prelaunchSignatureAndIdentity':{'phases':signatures,'mountedCopiedAnchorEqual':True,'fullInventoryEntries':len(inventories[0]['entries']),
            'executableSha256':anchor['executableSha256'],'infoSha256':anchor['infoSha256'],'inventorySha256':anchor['inventorySha256'],
            'originDisplayAbsent':True,'postTrialIdentityChecks':'NOTRUN','actualBundleBytesNotRetained':'Digests and exact Apple commands retained; no independent rehash of unavailable main MachO bytes'},
          'actualSwiftAndCapabilities':caps,'actualLaunch':launch,'bodyPerformActionsPosted':actions,'keyOrSaveOrCommandQRequests':[],
          'separateWindowControl':{k:value('responses/018.json')[k] for k in ['status','functionalPass','noSizeSetter']},
          'focusClick':{'eventsPosted':3,'targetAndFocusMatched':True,'focusedRole':'AXTextArea Document input','beforeFrame':focus_before['frame'],'afterFrame':focus_after['frame']},
          'originalFrames':frames,'visualReview':'Both original frames inspected. Body visible; second frame contains caret intersecting middle word. No modal. Caret/render/OCR interference is a hypothesis, not a proven product-text mutation or causal explanation.',
          'cleanup':cleanup,'cleanupInterpretation':'Owned PID1993 not-running, apps[], detach0. Step exits1 intentionally because normalLifecycle=false after forced own SIGTERM. No recorded cleanup error/resource leak; no normal CmdQ acceptance.',
          'open':['Writer delete/history/save/newPID NOTRUN','Presentation NOTRUN','Spreadsheet NOTRUN','No original Mac save-cause conclusion'],
          'authority':{'newCode':False,'newHost':False,'newDownload':False,'newInput':False,'mainChanged':False,'retry':False}}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('zip');p.add_argument('approval');p.add_argument('runtime');p.add_argument('output');a=p.parse_args()
    result=audit(a.zip,a.approval,a.runtime)
    with Path(a.output).open('x',encoding='utf-8',newline='\n') as f:f.write(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
    print(json.dumps({k:result[k] for k in ['verdict','members','verifiedIndexRows','canonicalRuntimeFilesVerified']}))
