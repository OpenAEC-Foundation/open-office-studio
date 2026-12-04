"""Offline exact source/ZIP/identity/input/save/focus-boundary audit. No native input."""
from pathlib import Path, PurePosixPath
import argparse, datetime, hashlib, io, json, plistlib, subprocess, zipfile

SOURCE='83e5b0e8d3615b96e02bf2ba4716a9d2c96d323c'
APP='460c5dd9fb22db337cbfcb00f49d68a88cb253d1'
ZIP='d2617f1c5d515681c3eb255e0ad9b0295c96918f63d9addca872fea923c53b24'
APPROVAL='88e663e9b3f9207279e0c25ec9a60fe5f96560da962714771517fd43e3268a00'

def sha(b):return hashlib.sha256(b).hexdigest()
def need(v,m):
    if not v:raise ValueError(m)

def audit(original,approval,runtime):
    raw=Path(original).read_bytes();need(len(raw)==1221333 and sha(raw)==ZIP,'Wrong original ZIP')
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
        need(j['id']==145052549489 and j['run_id']==47336285111 and j['run_attempt']==1 and j['head_sha']==SOURCE,'Wrong allocated job')
        for n in names:
            if n.startswith(p) and '/command-' in n and n.endswith('.json'):
                c=json.loads(z.read(n))
                for suffix,key in [('.stdout','stdoutSha256'),('.stderr','stderrSha256')]:need(sha(z.read(n[:-5]+suffix))==c[key],'Command raw stream differs')
        report=value('report.json');need(report['requestSha256']==APPROVAL and report['appCommit']==APP and report['signatureVerificationPassed'] is True and report['cases']==[],'Report binding differs')
        need(report['error']=='Acquisition identity/focus/window geometry changed during capture','Different failure')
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
        launch=value('launch-2031.json');need(launch['pid']==2031 and launch['documentSha256']=='0ade183fe9fae3e871b0590996afba8338f02e7fa59d2cf1699a0857d688c6dd','Wrong own document launch')
        review=(Path(runtime)/'.local/independent-release496-review/review-83e5b0e8.json').read_bytes()
        need(sha(review)=='c064e334ef82095cb3e7c9890c6b575516b30ea854dd69bb349aa7bdf00c289f' and json.loads(review)['candidateCommit']==SOURCE,'Wrong independent source review')
        need(a['cases']==report['requestedCases']==['writer-word-delete'],'Wrong Writer-only scope')
        max_record=value('max-readiness-2031.json');attempts=max_record['attempts']
        need(len(attempts)==2 and max_record['newLaunchTimer'] is False,'Different readiness preparation')
        first,second=[a['nativeResult']['maxReadiness'] for a in attempts]
        need(attempts[0]['exitCode']==3 and attempts[0]['verdict']=='UNKNOWN_AX_READ_NO_INPUT_NEW_PREPARATION_ONLY','Different typed readiness rejection')
        need(first['axReadFailure']=={'attribute':'AXRole','name':'cannotComplete','nodeIndex':2,'path':[0,0],'phase':'maximize.pre.observe','rawValue':-25204,'readUnavailable':True,'role':None,'successWithoutValue':False},'Typed AX failure differs')
        need(first['actionNotReached'] is True and first['inputNotReached'] is True and first['axPressCalled'] is False and first['markerPresent'] is False,'First preparation may have input')
        need(attempts[1]['exitCode']==0 and second['markerCreated'] and second['markerPresent'] and second['axPressCalled'] is True and second['axPressResult']==0,'Different one successful press')
        need(max_record['completedUTCSeconds']<=max_record['launchDeadlineUTCSeconds']==max_record['launchStartedUTCSeconds']+45,'Readiness exceeded original45s')
        stage_names=sorted(n[len(p):] for n in names if n.startswith(p+'guard-payloads/max-readiness-') and n.endswith('.json'))
        stages=[value(n) for n in stage_names];events=[v['event'] for v in stages]
        need(len(stages)==15 and events.count('marker-created')==events.count('about-to-call-AXPress')==events.count('AXPress-returned')==1,'Unexpected one-action readiness ledger')
        need(next(s for s in stages if s['event']=='about-to-call-AXPress')['axPressCalled'] is None,'Possible call boundary lost')
        need(len([n for n in names if n.startswith(p+'guard-payloads/maximize-') and n.endswith('.txt')])==1,'Exclusive marker differs')
        action_rows=[]
        for request_id,action,posted,code,mods,x1,x2 in [(22,'focus-body',3,None,None,441,277),(29,'document-end',4,125,[55],277,330),(33,'backspace',2,51,[],330,322),(37,'save',4,1,[55],322,322)]:
            req=value(f'requests/{request_id:03}.json');res=value(f'responses/{request_id:03}.json')
            need(req['action']==action and res['eventsPosted']==posted and res['status']=='input-sent-not-functional-proof','Input ledger differs')
            need(not any(n.get('role') in ('AXDialog','AXSheet') or 'Dialog' in n.get('subrole','') or n.get('modal') is True or n.get('identifier') in ('open-panel','save-panel') for n in res['after']['nodes']),'Actual modal after input')
            if code is not None:need(res['plan']=={'code':code,'kind':'key','modifiers':mods,'targetIndex':14},'Different exact physical key plan')
            caret=[]
            for label,x in [('before',x1),('after',x2)]:
                snap=res[label];f=snap['nodes'][snap['focus']]
                need(snap['pid']==snap['frontmostPid']==2031 and snap['treeComplete'] and f['role']=='AXTextArea' and f['description']=='Document input' and f['frame']['x']==x,'Actual focus/caret differs')
                caret.append(f['frame'])
            for check in res['preDownChecks']:need(check['freshCompleteModalScan'] and check['modalCount']==0 and check['targetAndFocusRechecked'] and check['finalOwnershipAndModifiersRechecked'],'Missing final input fence')
            action_rows.append({'request':request_id,'action':action,'eventsPosted':posted,'plan':res['plan'],'caretBefore':caret[0],'caretAfter':caret[1],'postingAloneIsNotReceiverProof':True})
        all_actions=[value(n[len(p):])['action'] for n in names if n.startswith(p+'requests/') and n.endswith('.json') and value(n[len(p):]).get('action')]
        need(all_actions==['focus-body','document-end','backspace','save'],'Unexpected additional input')
        endpoint=value('requests/029.json')['writerEndpoint'];need(endpoint['paragraphs']==1 and endpoint['tables']==0 and endpoint['characters']==14 and endpoint['sourceFixtureSha256']==endpoint['fileSha256']==launch['documentSha256'],'Endpoint source binding differs')
        source_raw=subprocess.check_output(['git','show',APP+':docs/tests/ctrl-backspace-20261130/preflight.docx'],cwd=runtime)
        saved=read('saved/writer-ordinary-delete.docx');saved_oracle=value('saved/writer-ordinary-delete.oracle.json')
        from xml.etree import ElementTree as ET
        def docx_text(raw):
            with zipfile.ZipFile(io.BytesIO(raw)) as archive:
                need(archive.testzip() is None and len(archive.namelist())==len(set(archive.namelist())),'Invalid saved OOXML')
                xml=archive.read('word/document.xml');root=ET.fromstring(xml)
            return ''.join(t.text or '' for t in root.iter('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t')),sha(xml)
        source_text,source_xml=docx_text(source_raw);saved_text,saved_xml=docx_text(saved)
        need(sha(source_raw)==endpoint['fileSha256'] and source_xml==endpoint['xmlSha256'],'Initial source XML differs')
        need(source_text=='Een mooi woord' and saved_text==source_text[:-1]=='Een mooi woor','Independent ordinary save text differs')
        need(len(saved)==36618 and sha(saved)==saved_oracle['fileSha256']=='0ddfa0a01bd042a94531cb988f3cadc767ae1b1b8565cf252459454d44917336' and saved_xml==saved_oracle['xmlSha256']=='5fa0e9d061590498657f8795c1d3670f807b559859d1d9bd9121907f23553270','Saved bytes/oracle join differs')
        need(not any('/normal-quit-' in n or n.endswith('-case.json') or 'post-test-identity' in n for n in names),'Unexpected completed lifecycle/case')
        need([n[len(p):] for n in names if n.startswith(p+'saved/')]==['saved/writer-ordinary-delete.docx','saved/writer-ordinary-delete.oracle.json'],'Unexpected later saved checkpoint')
        acquisitions=[value(f'acquisitions/{i:03}.json') for i in range(1,6)]
        for acq in acquisitions:
            need(acq['noInputSent'] is True and acq['maximumCaptures']==3 and acq['maximumSeconds']==10 and acq['absoluteMonotonicDeadline']==acq['startedMonotonic']+10 and acq['elapsedSeconds']<10 and len(acq['attempts'])<=3,'Acquisition bounds differ')
            for row in acq['attempts']:
                need(row['capturedUTCSeconds']<row['ocrStartedUTCSeconds']<=row['ocrCompletedUTCSeconds'],'Capture timestamp restamped')
                stem=PurePosixPath(row['imagePath']).name;ocr_name=PurePosixPath(row['ocrPath']).name
                need(sha(read('images/'+stem))==row['imageSha256'] and sha(read('images/'+ocr_name))==row['ocrSha256'],'Actual acquisition hash differs')
                for d in row.get('nonActionDiagnostics',[]):
                    o=value('images/'+ocr_name);need(d['rawObservation']==o['observations'][d['rowIndex']] and d['originalImageSha256']==row['imageSha256'] and d['originalOcrSha256']==row['ocrSha256'] and d['capturedUTCSeconds']==row['capturedUTCSeconds'] and d['actionAuthority'] is False and d['inputPointAuthority'] is False and d['coordinatesModified'] is False,'Diagnostic is not exact no-authority raw observation')
            for n in names:
                if n.startswith(p+'commands/') and n.endswith('.json'):
                    cmd=value(n[len(p):]);args=cmd['argv']
                    if len(args)>1 and args[1] in ['perform','maximize-prepared-step']:need(not(cmd['startedUTCSeconds']<acq['completedUTCSeconds'] and cmd['completedUTCSeconds']>acq['startedUTCSeconds']),'Input overlapped passive acquisition')
        need(all(q['status']=='EXACT_ORIGINAL_BODY_TARGET' for q in acquisitions[:4]),'Earlier acquisition was not accepted')
        need(acquisitions[1]['attempts'][0]['status']=='ZERO_EXACT_CANDIDATE_REJECTED' and len(acquisitions[1]['attempts'])==2,'Actual passive retry differs')
        need(acquisitions[3]['attempts'][0]['nonActionDiagnostics'] and acquisitions[4]['attempts'][0]['nonActionDiagnostics'],'New narrow diagnostic not exercised')
        terminal=acquisitions[4];need(terminal['status']=='BLOCKED' and terminal['error']==report['error'] and len(terminal['attempts'])==2 and terminal['attempts'][0]['status']=='ZERO_EXACT_CANDIDATE_REJECTED' and terminal['attempts'][1]['status']=='HARD_FAILURE','Different stop')
        # Replay the EXACT frozen read-only binding, not a weaker comparison.
        import sys
        for path in ['acquisition.py','input/policy.py']:need((Path(runtime)/'qa/mac-release496-native'/path).read_bytes()==git('qa/mac-release496-native/'+path),'Local comparison module not canonical')
        sys.path.insert(0,str(Path(runtime)/'qa/mac-release496-native'));from acquisition import binding
        before=value('responses/041.json');after=value('responses/043.json');request=value('requests/041.json')
        identity={k:request[k] for k in ['pid','birth','executable','executableSha256']};identity.update(bundleIdentifier='org.openaec.office-studio',version='2026.49.6',documentName='Mac496 Writer.docx')
        b=binding(before,identity,'writer',True,before['at']);c=binding(after,identity,'writer',True,after['at'])
        need(b!=c and b['focusChain'][0]['index']==15 and c['focusChain'][0]['index']==14,'Different bound change')
        diagnostic_copy=json.loads(json.dumps(c));diagnostic_copy['focusChain'][0]['index']=15
        need(b==diagnostic_copy,'More than the focused node index differs in frozen binding')
        bf=before['nodes'][before['focus']];af=after['nodes'][after['focus']]
        need(before['focus']==15 and after['focus']==14 and len(before['nodes'])==409 and len(after['nodes'])==402,'Different native snapshot indexing')
        need({k:v for k,v in bf.items() if k!='index'}=={k:v for k,v in af.items() if k!='index'},'Other surfaced focus-node attributes changed')
        need(before['nodes'][14]['description']=='Notifications' and not any(n.get('description')=='Notifications' for n in after['nodes']),'Notification region observation differs')
        need(acquisitions[4]['attempts'][1]['beforeAXAtUTCSeconds']==before['at'] and before['at']<terminal['attempts'][1]['capturedUTCSeconds']<terminal['attempts'][1]['ocrCompletedUTCSeconds']<after['at'],'Terminal before/frame/after timing differs')
        frames=[]
        for stem in ['020','024','027','031','035','039','042']:
            image=read('images/'+stem+'.png');ocr=value('images/'+stem+'.ocr.json')
            need(sha(image)==ocr['imageSha256'] and ocr['imageModified'] is False and ocr['editorInputSent'] is False,'Original frame differs')
            lines=[v for v in ocr['observations'] if v['text'].startswith('Een ')]
            need(len(lines)==1 and lines[0]['confidence']==1,'Different original body OCR')
            frames.append({'file':stem+'.png','sha256':sha(image),'bodyOCR':lines[0]})
        need([f['bodyOCR']['text'] for f in frames]==['Een mooi woord','Een mopi woord','Een mooi woord','Een mooi woord','Een mooi woor','Een mooi woorl','Een mooi woorl'],'Different OCR history')
        need(read('images/039.png')==read('images/042.png'),'Repeated native image is not byte-identical')
        cleanup=value('always-cleanup.json');need(cleanup['status']=='CLEANUP_PASS' and cleanup['errors']==[] and cleanup['forcedOwnAppStop'] is True and cleanup['normalLifecycle'] is False,'Cleanup differs')
        cp=next(n[len(p):] for n in names if 'cleanup-commands' in n and n.endswith('/command-001.json')).rsplit('/',1)[0]
        need(value(cp+'/command-004.json')['exitCode']==0 and json.loads(read(cp+'/command-004.stdout'))['status']=='not-running' and json.loads(read(cp+'/command-006.stdout'))['apps']==[] and value(cp+'/command-007.json')['exitCode']==0 and b'ejected' in read(cp+'/command-007.stdout'),'Own termination/detach not confirmed')
        return {'verdict':'FAIL_PRESERVED_AFTER_BOUNDED_ORDINARY_DELETE_AND_SAVE_PASS; FOCUS_BINDING_INDEX_CHANGED_BEFORE_UNDO',
          'recordedUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(),'run':47336285111,'job':145052549489,'attempt':1,
          'consumerCommit':SOURCE,'appCommit':APP,'approvalSha256':APPROVAL,'independentSourceReviewSha256':sha(review),'artifactId':15840638668,'originalZipSha256':ZIP,
          'zipBytes':len(raw),'members':len(names),'verifiedIndexRows':len(index),'canonicalRuntimeFilesVerified':len(manifest),
          'prelaunchSignatureAndIdentity':{'phases':phases,'mountedCopiedAnchorEqual':True,'executableSha256':anchor['executableSha256'],'infoSha256':anchor['infoSha256'],'inventorySha256':anchor['inventorySha256'],'postTrialIdentityChecks':'NOTRUN','limit':'Proof joins, not independently rehashing unavailable main executable bytes'},
          'actualSwiftCompileAndCapabilities':caps,'actualLaunch':launch,'maxReadiness':{'preparations':2,'firstPreMarkerFailure':first,'axPressCalls':1,'axPressResult':0,'stages':len(stages),'typedPreMarkerReacquisitionBranch':'EXERCISED_SUCCESS_ON_FRESH_PREPARATION','sameOriginal45sDeadline':True,'completedSecondsAfterLaunch':max_record['completedUTCSeconds']-max_record['launchStartedUTCSeconds'],'noPostMarkerRetry':True,'ledgerWriteLimit':'API write success, not fsync guarantee'},
          'nativeInputLedger':action_rows,'acquisitions':acquisitions,'originalFrames':frames,
          'boundedFunctionalObservation':{'scope':'This fixed Writer fixture/session only: qualified MetaDown125+55, ordinary Backspace and one CmdS','status':'BOUNDED_PASS_FOR_ORDINARY_DELETE_AND_SAVE_ONLY','originalText':source_text,'savedText':saved_text,'savedFileBytes':len(saved),'savedFileSha256':sha(saved),'savedXmlSha256':saved_xml,'oneFinalCharacterRemoved':True,'saveAsOpened':False,'normalQuitNewPid':'NOTRUN','fullOrdinaryPreflight':'NOT_COMPLETE'},
          'formalStop':{'error':report['error'],'acquisition':5,'attempt':2,'beforeResponse':'041.json','afterResponse':'043.json','exactOnlyFrozenBindingDifference':{'path':'focusChain[0].index','before':15,'after':14},'completeBindingBefore':b,'completeBindingAfter':c,'focusNodeBefore':bf,'focusNodeAfter':af,'nativeNodeCounts':[409,402],'observedNotificationRegion':'Present before index14, absent after; other surfaced focus-node fields identical','guardStillHardFailed':True,'objectIdentityLimitation':'Snapshots expose enumerated indices and attributes; no persistent AX element ID or receiver ack proves object continuity, cause or safe input after the mismatch. No normalization is used for a verdict or action.'},
          'visualReview':{'original035':'Visible Een mooi woor, unsaved marker before CmdS','original039And042':'Visible Een mooi woor followed by white caret; saved toast present. OCR literal is Een mooi woorl in both. This is not proof of an inserted l. Original frame bytes are identical.','savedXmlDistinctEvidence':'Saved before failed Undo acquisition; does not by itself prove current in-memory body after the capture.'},
          'guardBranchesActuallyExercised':['Typed pre-marker AX cannotComplete -> fresh preparation -> one AXPress','Passive exact-candidate miss -> fresh exact frame','Narrow raw out-of-image non-action status observation while strict body target remains accepted','Critical whole-body exact target Een mooi woor before actual CmdS','Current fixed-doc XML/file endpoint plus per-down ownership fences','Snapshot binding index difference -> hard stop before any Undo event'],
          'cleanup':cleanup,'cleanupInterpretation':'Owned PID2031 not-running/apps[]/detach0. Forced own stop is cleanup only, never normal CmdQ acceptance.',
          'notRun':['Undo/Redo','preflight restored-baseline save','normalCmdQ/newPIDreopen','OptionBackspace','complete Writer case','Presentation','Spreadsheet','post-trial signing/identity','Original save cause'],
          'authority':{'newRuntimeEdit':False,'newHost':False,'newDownload':False,'newNative':False,'retry':False,'mainChanged':False}}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('zip');p.add_argument('approval');p.add_argument('runtime');p.add_argument('output');a=p.parse_args()
    result=audit(a.zip,a.approval,a.runtime)
    with Path(a.output).open('x',encoding='utf-8',newline='\n') as f:f.write(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
    print(json.dumps({k:result[k] for k in ['verdict','members','verifiedIndexRows','canonicalRuntimeFilesVerified']}))
