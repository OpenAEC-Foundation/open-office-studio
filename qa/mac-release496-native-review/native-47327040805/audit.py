"""Offline exact original helper-failure audit. No app, network or dispatch."""
from pathlib import Path, PurePosixPath
import argparse, datetime, hashlib, io, json, plistlib, subprocess, zipfile

SOURCE='e80f82fcdb45269d3769c70cbdb00054e77b5cdc'
APP='460c5dd9fb22db337cbfcb00f49d68a88cb253d1'
ZIP='4f0eca60f74b4df1631d1e7df239df6c931a827a06f7c6fbaebde19eaf763c82'
APPROVAL='67f1e2d804ad7dbc8e7e7765435b85cb340dc90151170d4b64a390669ed8f048'

def sha(b):return hashlib.sha256(b).hexdigest()
def need(v,m):
    if not v:raise ValueError(m)

def audit(original,approval,runtime):
    raw=Path(original).read_bytes();need(len(raw)==910750 and sha(raw)==ZIP,'Wrong original ZIP')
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
        need(j['id']==145020910103 and j['run_id']==47327040805 and j['run_attempt']==1 and j['head_sha']==SOURCE,'Wrong allocated job')
        for n in names:
            if n.startswith(p) and '/command-' in n and n.endswith('.json'):
                c=json.loads(z.read(n))
                for suffix,key in [('.stdout','stdoutSha256'),('.stderr','stderrSha256')]:need(sha(z.read(n[:-5]+suffix))==c[key],'Command raw stream differs')
        report=value('report.json');need(report['requestSha256']==APPROVAL and report['appCommit']==APP and report['signatureVerificationPassed'] is True and report['cases']==[],'Report binding differs')
        need(report['error']=='Original OCR box outside image','Different failure')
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
        for number in [1,2]:need(value(f'commands/command-{number:03}.json')['exitCode']==0,'Actual Swift compilation did not succeed')
        launch=value('launch-2006.json');need(launch['pid']==2006 and launch['documentSha256']=='0ade183fe9fae3e871b0590996afba8338f02e7fa59d2cf1699a0857d688c6dd','Wrong own document launch')
        review=(Path(runtime)/'.local/independent-release496-review/review-e80f82fc.json').read_bytes()
        need(sha(review)=='67f8b19df89458d7ebec746c4c55e9886b3a7430e148e60ceee8ba5fed5fd2a1' and json.loads(review)['candidateCommit']==SOURCE,'Wrong independent source review')
        max_record=value('max-readiness-2006.json');need(len(max_record['attempts'])==1 and max_record['attempts'][0]['exitCode']==0,'Different Maximize preparation count')
        max_result=max_record['attempts'][0]['nativeResult'];state=max_result['maxReadiness']
        need(state['attempt']==1 and state['markerCreated'] is True and state['markerPresent'] is True and state['inputNotReached'] is False and state['axPressCalled'] is True and state['axPressResult']==0,'No exact one-action result')
        need(max_record['completedUTCSeconds']<=max_record['launchDeadlineUTCSeconds']==max_record['launchStartedUTCSeconds']+45,'Maximize exceeded original launch deadline')
        after=max_result['after'];need(after['treeComplete'] is True and after['window']=={'height':677,'width':1024,'x':0,'y':31},'Maximize geometry not qualified')
        stage_names=sorted(n[len(p):] for n in names if n.startswith(p+'guard-payloads/max-readiness-') and n.endswith('.json'))
        stages=[value(n) for n in stage_names];events=[v['event'] for v in stages]
        need(len(stages)==12 and events.count('AXPress-returned')==1 and events.count('about-to-call-AXPress')==1 and events.count('marker-created')==1,'Different action ledger')
        need(events.index('marker-created')<events.index('about-to-call-AXPress')<events.index('AXPress-returned'),'Action ledger order differs')
        need(next(s for s in stages if s['event']=='about-to-call-AXPress')['axPressCalled'] is None,'Possible call boundary not retained')
        marker_names=[n for n in names if n.startswith(p+'guard-payloads/maximize-') and n.endswith('.txt')];need(len(marker_names)==1,'Ambiguous exclusive marker')
        action_rows=[]
        for request_id,action,posted,x1,x2 in [(25,'focus-body',3,441,277),(32,'line-end',4,277,284),(36,'backspace',2,284,277)]:
            req=value(f'requests/{request_id:03}.json');res=value(f'responses/{request_id:03}.json')
            need(req['action']==action and res['eventsPosted']==posted and res['status']=='input-sent-not-functional-proof','Different native input')
            caret=[]
            for label,x in [('before',x1),('after',x2)]:
                snap=res[label];f=next(n for n in snap['nodes'] if n['index']==snap['focus'])
                need(snap['pid']==snap['frontmostPid']==2006 and snap['treeComplete'] and f['role']=='AXTextArea' and f['description']=='Document input' and f['frame']['x']==x,'Different actual focus/caret')
                caret.append(f['frame'])
            for check in res['preDownChecks']:need(check['freshCompleteModalScan'] and check['modalCount']==0 and check['targetAndFocusRechecked'] and check['finalOwnershipAndModifiersRechecked'],'Missing final input fence')
            if action=='line-end':need(res['plan']=={'code':124,'kind':'key','modifiers':[55],'targetIndex':14},'Different planned CmdRight')
            if action=='backspace':need(res['plan']=={'code':51,'kind':'key','modifiers':[],'targetIndex':14},'Different plain Backspace')
            action_rows.append({'request':request_id,'action':action,'eventsPosted':posted,'plan':res['plan'],'caretBefore':caret[0],'caretAfter':caret[1],'receiverAcknowledgment':False})
        all_actions=[value(n[len(p):])['action'] for n in names if n.startswith(p+'requests/') and n.endswith('.json') and value(n[len(p):]).get('action')]
        need(all_actions==['focus-body','line-end','backspace'],'Unexpected later action')
        need(not any(n.startswith(p+'saved/') or '/normal-quit-' in n or n.endswith('-case.json') for n in names),'Unexpected save/normal quit/case pass')
        acquisitions=[value(f'acquisitions/{i:03}.json') for i in range(1,5)]
        for acq in acquisitions:
            need(acq['noInputSent'] is True and acq['maximumCaptures']==3 and acq['maximumSeconds']==10 and acq['absoluteMonotonicDeadline']==acq['startedMonotonic']+10 and acq['elapsedSeconds']<10 and len(acq['attempts'])<=3,'Different acquisition bounds')
            for row in acq['attempts']:need(row['capturedUTCSeconds']<row['ocrStartedUTCSeconds']<=row['ocrCompletedUTCSeconds'],'Capture timestamp restamped')
            for name in names:
                if name.startswith(p+'commands/') and name.endswith('.json'):
                    command=value(name[len(p):]);args=command['argv']
                    if len(args)>1 and args[1] in ['perform','maximize-prepared-step']:
                        need(not (command['startedUTCSeconds']<acq['completedUTCSeconds'] and command['completedUTCSeconds']>acq['startedUTCSeconds']),'Input overlapped passive acquisition')
        need(acquisitions[1]['attempts'][0]['status']=='ZERO_EXACT_CANDIDATE_REJECTED' and acquisitions[1]['attempts'][1]['status']=='EXACT_ORIGINAL_BODY_TARGET' and len(acquisitions[1]['attempts'])==2,'Actual passive recapture differs')
        need(acquisitions[3]['status']=='BLOCKED' and acquisitions[3]['error']=='Original OCR box outside image' and len(acquisitions[3]['attempts'])==1,'Different terminal box boundary')
        frames=[];bad_boxes=[]
        for stem in ['023','027','030','034','038']:
            image=read('images/'+stem+'.png');ocr=value('images/'+stem+'.ocr.json')
            need(sha(image)==ocr['imageSha256'] and ocr['imageModified'] is False,'Original image hash/mode differs')
            lines=[v for v in ocr['observations'] if v['text'].startswith('Een ')]
            need(len(lines)==1 and lines[0]['confidence']==1,'Different body OCR')
            frames.append({'file':stem+'.png','sha256':sha(image),'bodyOCR':lines[0]})
            for v in ocr['observations']:
                r=v['normalizedBottomLeft']
                if r['width']<=0 or r['height']<=0 or r['x']<0 or r['y']<0 or r['x']+r['width']>1 or r['y']+r['height']>1:bad_boxes.append({'frame':stem,**v})
        need([r['bodyOCR']['text'] for r in frames]==['Een mooi woord','Een mopi woord','Een mooi woord','Een mooi woord','Een moi woord'],'Different observed body states')
        need(len(bad_boxes)==1 and bad_boxes[0]['frame']=='038' and bad_boxes[0]['text']=='Q-Track Changes: ...' and bad_boxes[0]['normalizedBottomLeft']['y']==-0.0009453264954735197,'Different auxiliary OCR box')
        early=[]
        for n in names:
            if n.startswith(p+'responses/') and n.endswith('.json'):
                v=value(n[len(p):])
                if v.get('axReadFailure'):early.append({'response':PurePosixPath(n).name,'actualCurrentFailure':v['axReadFailure']})
        cleanup=value('always-cleanup.json');need(cleanup['status']=='CLEANUP_PASS' and cleanup['errors']==[] and cleanup['forcedOwnAppStop'] is True and cleanup['normalLifecycle'] is False,'Different cleanup')
        cp=next(n[len(p):] for n in names if 'cleanup-commands' in n and n.endswith('/command-001.json')).rsplit('/',1)[0]
        need(json.loads(read(cp+'/command-004.stdout'))['status']=='not-running' and json.loads(read(cp+'/command-006.stdout'))['apps']==[] and value(cp+'/command-007.json')['exitCode']==0 and b'ejected' in read(cp+'/command-007.stdout'),'Own cleanup not confirmed')
        return {'verdict':'FAIL_PRESERVED_AUXILIARY_OCR_BOX_STOP_WITH_SEPARATE_VISIBLE_DELETION_POSITION_MISMATCH',
          'recordedUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(),'run':47327040805,'job':145020910103,'attempt':1,
          'consumerCommit':SOURCE,'appCommit':APP,'approvalSha256':APPROVAL,'independentSourceReviewSha256':sha(review),'artifactId':15838180247,'originalZipSha256':ZIP,
          'zipBytes':len(raw),'members':len(names),'verifiedIndexRows':len(index),'canonicalRuntimeFilesVerified':len(manifest),
          'prelaunchSignatureAndIdentity':{'phases':phases,'mountedCopiedAnchorEqual':True,'executableSha256':anchor['executableSha256'],'infoSha256':anchor['infoSha256'],'inventorySha256':anchor['inventorySha256'],'postTrialIdentityChecks':'NOTRUN','limit':'Proof joins, not independent rehash of unavailable main MachO payload'},
          'actualSwiftCompileAndCapabilities':caps,'actualLaunch':launch,'maxReadiness':{'preparations':1,'axPressCalls':1,'axPressResult':0,'stages':12,'markerBeforeCall':True,'possibleCallNullRetained':True,'completedWithinOriginal45s':True,'whollyOnscreenAfter':True,'typedPreMarkerReacquisitionBranch':'NOT_EXERCISED','ledgerWriteLimit':'API write success, not fsync guarantee'},
          'currentHostEarlyAXReadFailures':early,'earlyFailureLimit':'Actual new host values; never retroactively assign this raw code/node to473165.',
          'acquisitions':acquisitions,'nativeInputLedger':action_rows,'originalFrames':frames,'formalStop':{'reason':report['error'],'outOfImageBoxes':bad_boxes,'boxRegion':'Bottom status bar, outside document body target; no normalization performed'},
          'separateContentObservation':{'expectedAfterOrdinaryBackspace':'Een mooi woor','visibleAndOCRAfterOrdinaryBackspace':'Een moi woord','frame':'038.png','visibleStatus':'13characters and Unsaved changes','caretFrames':'Focus441→277; plannedCmdRight277→284; Backspace284→277','interpretation':'End-of-line positioning was not functionally qualified; source/event-posting/AX caret/rendered body observations are distinct. No saved XML or receiver acknowledgment identifies driver versus product cause.'},
          'visualReview':'Original038 inspected at original resolution: body Een moi woord and unsaved state; no hidden AX text substitute.',
          'cleanup':cleanup,'cleanupInterpretation':'Owned PID2006 not-running/apps[]/detach0. Forced own TERM is cleanup only, never normal CmdQ acceptance.',
          'notRun':['CmdS/save/XML','Undo/Redo','OptionBackspace','normalCmdQ/newPIDreopen','Presentation','Spreadsheet','post-trial signing/identity','Original save cause'],
          'authority':{'newRuntimeEdit':False,'newHost':False,'newDownload':False,'newNative':False,'retry':False,'mainChanged':False}}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('zip');p.add_argument('approval');p.add_argument('runtime');p.add_argument('output');a=p.parse_args()
    result=audit(a.zip,a.approval,a.runtime)
    with Path(a.output).open('x',encoding='utf-8',newline='\n') as f:f.write(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
    print(json.dumps({k:result[k] for k in ['verdict','members','verifiedIndexRows','canonicalRuntimeFilesVerified']}))
