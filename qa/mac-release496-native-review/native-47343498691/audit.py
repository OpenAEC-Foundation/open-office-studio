"""Offline exact source/ZIP/identity/input/save/focus-boundary audit. No native input."""
from pathlib import Path, PurePosixPath
import argparse, datetime, hashlib, io, json, plistlib, subprocess, zipfile

SOURCE='bdeee5b290129a60ba34c9971152ebc4746132a6'
APP='460c5dd9fb22db337cbfcb00f49d68a88cb253d1'
ZIP='0baeeafa3a331e09ea3c4e98371783e04879a22f351b22f39a953873b4eb4a5b'
APPROVAL='52460475165669006ab634aa350955401b3f5ae42c24484e75f1dda8b8ebf604'

def sha(b):return hashlib.sha256(b).hexdigest()
def need(v,m):
    if not v:raise ValueError(m)

def audit(original,approval,runtime):
    raw=Path(original).read_bytes();need(len(raw)==1323020 and sha(raw)==ZIP,'Wrong original ZIP')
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
        need(j['id']==145077289723 and j['run_id']==47343498691 and j['run_attempt']==1 and j['head_sha']==SOURCE,'Wrong allocated job')
        for n in names:
            if n.startswith(p) and '/command-' in n and n.endswith('.json'):
                c=json.loads(z.read(n))
                for suffix,key in [('.stdout','stdoutSha256'),('.stderr','stderrSha256')]:need(sha(z.read(n[:-5]+suffix))==c[key],'Command raw stream differs')
        report=value('report.json');need(report['requestSha256']==APPROVAL and report['appCommit']==APP and report['signatureVerificationPassed'] is True and report['cases']==[],'Report binding differs')
        need(report['error'].startswith('Owned command failed: ') and report['error'].endswith('/commands/command-075'),'Different failure')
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
        launch=value('launch-2050.json');need(launch['pid']==2050 and launch['documentSha256']=='0ade183fe9fae3e871b0590996afba8338f02e7fa59d2cf1699a0857d688c6dd','Wrong own document launch')
        review=(Path(runtime)/'.local/independent-release496-review/review-bdeee5b2.json').read_bytes()
        need(sha(review)=='75ee12ca16162aba125b547153308d88a32d498fcb3841dd5e396bdfd5238e03' and json.loads(review)['candidateCommit']==SOURCE,'Wrong independent source review')
        need(a['cases']==report['requestedCases']==['writer-word-delete'],'Wrong Writer-only scope')
        need(a['passiveFocusContract']=='WRITER_PASSIVE_FOCUSED_LEAF_ENUMERATION_V2','No explicit V2 request')
        max_record=value('max-readiness-2050.json');attempts=max_record['attempts']
        need(len(attempts)==3 and max_record['newLaunchTimer'] is False,'Different Maximize preparation count')
        for attempt in attempts[:2]:
            s=attempt['nativeResult']['maxReadiness'];failure=s['axReadFailure']
            need(attempt['exitCode']==3 and attempt['verdict']=='UNKNOWN_AX_READ_NO_INPUT_NEW_PREPARATION_ONLY' and failure['attribute']=='AXRole' and failure['rawValue']==-25204 and failure['nodeIndex']==2 and failure['path']==[0,0] and failure['phase']=='maximize.pre.observe','Different actual typed premarker failure')
            need(s['actionNotReached'] is True and s['inputNotReached'] is True and s['axPressCalled'] is False and s['markerPresent'] is False,'Possible early action')
        last=attempts[2]['nativeResult']['maxReadiness']
        need(attempts[2]['exitCode']==0 and last['markerCreated'] and last['markerPresent'] and last['axPressCalled'] is True and last['axPressResult']==0,'Different one Maximize action')
        need(max_record['completedUTCSeconds']<=max_record['launchDeadlineUTCSeconds']==max_record['launchStartedUTCSeconds']+45,'Maximize original45s changed')
        stages=[value(n[len(p):]) for n in names if n.startswith(p+'guard-payloads/max-readiness-') and n.endswith('.json')];events=[v['event'] for v in stages]
        need(len(stages)==18 and events.count('marker-created')==events.count('about-to-call-AXPress')==events.count('AXPress-returned')==1,'Maximize exclusive action ledger differs')
        action_rows=[]
        for request_id,action,posted,code,mods,x1,x2 in [(23,'focus-body',3,None,None,441,277),(30,'document-end',4,125,[55],277,330),(34,'backspace',2,51,[],330,322),(38,'save',4,1,[55],322,322)]:
            req=value(f'requests/{request_id:03}.json');res=value(f'responses/{request_id:03}.json')
            need(req['action']==action and res['eventsPosted']==posted and res['status']=='input-sent-not-functional-proof','Actual input differs')
            need('passiveFocusContract' not in req and 'targetIndex' not in req['proof'] and 'rawLeafOrdinal' not in req['proof'],'Passive ordinal leaked to input')
            if code is not None:need(res['plan']=={'code':code,'kind':'key','modifiers':mods,'targetIndex':14},'Different physical key plan')
            caret=[]
            for label,x in [('before',x1),('after',x2)]:
                o=res[label];n=o['nodes'][o['focus']];need(o['pid']==o['frontmostPid']==2050 and o['treeComplete'] and n['role']=='AXTextArea' and n['description']=='Document input' and n['frame']['x']==x,'Actual own focus/caret differs');caret.append(n['frame'])
            need(not any(n.get('role') in ('AXDialog','AXSheet') or 'Dialog' in n.get('subrole','') or n.get('modal') is True or n.get('identifier') in ('open-panel','save-panel') for n in res['after']['nodes']),'Actual modal after input')
            for fence in res['preDownChecks']:need(fence['freshCompleteModalScan'] and fence['modalCount']==0 and fence['targetAndFocusRechecked'] and fence['finalOwnershipAndModifiersRechecked'],'Missing real per-down fence')
            action_rows.append({'request':request_id,'action':action,'plan':res['plan'],'eventsPosted':posted,'caretBefore':caret[0],'caretAfter':caret[1],'postingAloneIsNotReceiverProof':True})
        need([value(n[len(p):])['action'] for n in names if n.startswith(p+'requests/') and n.endswith('.json') and value(n[len(p):]).get('action')]==['focus-body','document-end','backspace','save'],'Unexpected later action')
        endpoint=value('requests/030.json')['writerEndpoint'];source_raw=subprocess.check_output(['git','show',APP+':docs/tests/ctrl-backspace-20261130/preflight.docx'],cwd=runtime)
        from xml.etree import ElementTree as ET
        def docx_text(raw):
            with zipfile.ZipFile(io.BytesIO(raw)) as archive:
                need(archive.testzip() is None and len(archive.namelist())==len(set(archive.namelist())),'Invalid OOXML')
                xml=archive.read('word/document.xml');root=ET.fromstring(xml)
            return ''.join(t.text or '' for t in root.iter('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t')),sha(xml)
        source_text,source_xml=docx_text(source_raw);saved=read('saved/writer-ordinary-delete.docx');saved_text,saved_xml=docx_text(saved);saved_oracle=value('saved/writer-ordinary-delete.oracle.json')
        need(sha(source_raw)==endpoint['fileSha256']==endpoint['sourceFixtureSha256']==launch['documentSha256'] and source_xml==endpoint['xmlSha256'],'Endpoint source/XML differs')
        need(endpoint['paragraphs']==1 and endpoint['tables']==0 and endpoint['characters']==14,'Fixture shape differs')
        need(source_text=='Een mooi woord' and saved_text==source_text[:-1]=='Een mooi woor','Independent ordinary save text differs')
        need(len(saved)==36619 and sha(saved)==saved_oracle['fileSha256']=='54eb0417c8fe8a8ee05efcbaa425ad9c8346c28877e54b69be6aff5d74a01764' and saved_xml==saved_oracle['xmlSha256']=='5fa0e9d061590498657f8795c1d3670f807b559859d1d9bd9121907f23553270','Saved bytes/oracle join differs')
        need(not any('/normal-quit-' in n or n.endswith('-case.json') or 'post-test-identity' in n for n in names),'Unexpected complete lifecycle/case')
        # Replay the frozen validators on retained authentic observations only.
        import sys
        for path in ['acquisition.py','focus_contract.py','input/policy.py']:need((Path(runtime)/'qa/mac-release496-native'/path).read_bytes()==git('qa/mac-release496-native/'+path),'Local validator not canonical')
        sys.path.insert(0,str(Path(runtime)/'qa/mac-release496-native'));from acquisition import binding,original_target,NoExactCandidate
        from focus_contract import comparison,V2
        receipts=[]
        own_request=value('requests/030.json')
        need(own_request['pid']==launch['pid']==2050 and own_request['birth']==launch['birth'] and own_request['executableSha256']==anchor['executableSha256'] and own_request['document']==launch['actualRecentPath'] and own_request['nonce']==a['nonce'],'Fixed native owner/launch/anchor join differs')
        expected_identity={'pid':launch['pid'],'birth':launch['birth'],'executable':own_request['executable'],'executableSha256':anchor['executableSha256'],
            'bundleIdentifier':anchor['identifier'],'version':anchor['version'],'documentName':'Mac496 Writer.docx'}
        def qualified(o):
            old=binding(o,expected_identity,'writer',True,o['at']);new,diag=comparison(o,old,V2,context='writer',input_focus=True)
            return old,new,diag
        for n in names:
            if n.startswith(p+'responses/') and n.endswith('.json'):
                o=value(n[len(p):])
                if 'nativeFocusReadReceipt' not in o:continue
                request_name=PurePosixPath(n).name;req=value('requests/'+request_name);need(req.get('passiveFocusContract')==V2 and req['pid']==2050,'Receipt not from explicit own V2 inspect')
                qualified(o);r=o['nativeFocusReadReceipt'];receipts.append({'response':request_name,'receipt':r,'at':o['at']})
        need(len(receipts)==13 and len({r['receipt']['helperPid'] for r in receipts})==13,'Different actual native final-focus receipts')
        before=value('responses/042.json');after=value('responses/044.json');b1,k1,d1=qualified(before);b2,k2,d2=qualified(after)
        need(b1!=b2 and k1==k2 and (d1['rawLeafOrdinal'],d2['rawLeafOrdinal'])==(15,14),'Actual ordinal-only V2 branch differs')
        onlydiff=json.loads(json.dumps(b2));onlydiff['focusChain'][0]['index']=15;need(onlydiff==b1,'More old binding fields differ')
        need(len(before['nodes'])==409 and len(after['nodes'])==402 and before['nodes'][14]['description']=='Notifications' and not any(n.get('description')=='Notifications' for n in after['nodes']),'Different notification/index observation')
        acquisitions=[value(f'acquisitions/{i:03}.json') for i in range(1,6)]
        for i,acq in enumerate(acquisitions,1):
            need(acq['noInputSent'] is True and acq['maximumCaptures']==3 and acq['maximumSeconds']==10 and acq['absoluteMonotonicDeadline']==acq['startedMonotonic']+10 and len(acq['attempts'])<=3,'Acquisition caps differ')
            need(('focusBindingContract' not in acq) if i==1 else acq['focusBindingContract']==V2,'Focus-only V1/focused V2 differs')
            for row in acq['attempts']:
                stem=PurePosixPath(row['imagePath']).name;need(sha(read('images/'+stem))==row['imageSha256'],'Original capture hash differs')
                need(row['capturedUTCSeconds']<row['captureCompletedUTCSeconds']<=row['ocrStartedUTCSeconds'],'Original capture time differs')
                if 'ocrCompletedUTCSeconds' in row:
                    ocrname=PurePosixPath(row['ocrPath']).name;need(sha(read('images/'+ocrname))==row['ocrSha256'],'Original OCR hash differs')
                    for d in row.get('nonActionDiagnostics',[]):
                        need(d['rawObservation']==value('images/'+ocrname)['observations'][d['rowIndex']] and d['originalImageSha256']==row['imageSha256'] and d['originalOcrSha256']==row['ocrSha256'] and d['actionAuthority'] is False and d['inputPointAuthority'] is False and d['coordinatesModified'] is False,'Non-action diagnostic differs')
            for n in names:
                if n.startswith(p+'commands/') and n.endswith('.json'):
                    c=value(n[len(p):]);args=c['argv']
                    if len(args)>1 and args[1] in ['perform','maximize-prepared-step']:need(not(c['startedUTCSeconds']<acq['completedUTCSeconds'] and c['completedUTCSeconds']>acq['startedUTCSeconds']),'Input overlapped passive acquisition')
        need(all(a['status']=='EXACT_ORIGINAL_BODY_TARGET' and a['elapsedSeconds']<10 for a in acquisitions[:4]),'Earlier body acquisition did not qualify')
        terminal=acquisitions[4];need(terminal['status']=='BLOCKED' and terminal['error']==report['error'] and len(terminal['attempts'])==3,'Different terminal boundary')
        need([r['status'] for r in terminal['attempts']]==['ZERO_EXACT_CANDIDATE_REJECTED','ZERO_EXACT_CANDIDATE_REJECTED','HARD_FAILURE'],'Different zero-exact/command failure sequence')
        need(terminal['attempts'][1]['beforeFocusOrdinalDiagnostic']['nativeFocusReadReceipt']==before['nativeFocusReadReceipt'] and terminal['attempts'][1]['afterFocusOrdinalDiagnostic']['nativeFocusReadReceipt']==after['nativeFocusReadReceipt'],'Ordinal receipt is not the actual acquisition pair')
        frames=[]
        for stem in ['021','025','028','032','036','040','043']:
            image=read('images/'+stem+'.png');ocr=value('images/'+stem+'.ocr.json')
            need(sha(image)==ocr['imageSha256'] and ocr['imageModified'] is False and ocr['editorInputSent'] is False,'Original frame mode differs')
            line=[o for o in ocr['observations'] if o['text'].startswith('Een ')];need(len(line)==1 and line[0]['confidence']==1,'Different original body OCR')
            frames.append({'file':stem+'.png','sha256':sha(image),'bodyOCR':line[0]})
        need([r['bodyOCR']['text'] for r in frames]==['Een mooi woord','Een mopi woord','Een mooi woord','Een mooi woord','Een mooi woor','Een mooi woorl','Een mooi woorl'],'Different observed body strings')
        need(read('images/040.png')==read('images/043.png'),'First two post-save native images not byte-identical')
        need(p+'images/046.ocr.json' not in names and p+'images/046.target.json' not in names,'Unexpected third OCR/target result')
        c75=value('commands/command-075.json');stderr=read('commands/command-075.stderr')
        need(c75['exitCode'] is None and c75['processGroupDrained'] is True and c75['ownGroupDescendantsStopped'] is True and c75['argv'][1].endswith('/images/046.png'),'Different OCR termination receipt')
        need(read('commands/command-075.stdout')==b'' and stderr==b'IOServiceMatchingfailed for: AppleM2ScalerParavirtDriver\n','Different actual OCR stderr')
        estimate=terminal['startedUTCSeconds']+10
        need(c75['startedUTCSeconds']<estimate<c75['completedUTCSeconds'] and 10<terminal['elapsedSeconds']<11 and 'ocrCompletedUTCSeconds' not in terminal['attempts'][2],'Different acquisition/drain boundary')
        cleanup=value('always-cleanup.json');need(cleanup['status']=='CLEANUP_PASS' and cleanup['errors']==[] and cleanup['forcedOwnAppStop'] is True and cleanup['normalLifecycle'] is False,'Different cleanup')
        cprows=[(n[len(p):],value(n[len(p):])) for n in names if '/cleanup-commands-' in n and n.endswith('.json')]
        need(any(json.loads(read(n[:-5]+'.stdout')).get('status')=='not-running' for n,c in cprows if len(c['argv'])>1 and c['argv'][1]=='identity-cleanup'),'No own termination observation')
        need(any(json.loads(read(n[:-5]+'.stdout')).get('apps')==[] for n,c in cprows if len(c['argv'])>1 and c['argv'][1]=='list-cleanup'),'No final empty own-app list')
        need(any(c['argv'][0]=='/usr/bin/hdiutil' and c['argv'][1]=='detach' and c['exitCode']==0 and b'ejected' in read(n[:-5]+'.stdout') for n,c in cprows),'No successful own DMG detach')
        return {'verdict':'FAIL_PRESERVED_AT_THIRD_OCR_COMMAND_AFTER_REAL_V2_FINAL_FOCUS_AND_ORDINARY_SAVE_PARTIAL_PASS',
          'recordedUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(),'run':47343498691,'job':145077289723,'attempt':1,
          'consumerCommit':SOURCE,'appCommit':APP,'approvalSha256':APPROVAL,'independentSourceReviewSha256':sha(review),'artifactId':15846647184,'originalZipSha256':ZIP,
          'zipBytes':len(raw),'members':len(names),'verifiedIndexRows':len(index),'canonicalRuntimeFilesVerified':len(manifest),
          'prelaunchSignatureAndIdentity':{'phases':phases,'mountedCopiedAnchorEqual':True,'executableSha256':anchor['executableSha256'],'infoSha256':anchor['infoSha256'],'inventorySha256':anchor['inventorySha256'],'postTrialIdentityChecks':'NOTRUN','limit':'Evidence joins, not independently rehashing an unavailable main executable payload'},
          'actualSwiftCompileAndCapabilities':caps,'actualLaunch':launch,'maxReadiness':{'preparations':3,'typedPremarkerReadFailures':[a['nativeResult']['maxReadiness']['axReadFailure'] for a in attempts[:2]],'axPressCalls':1,'axPressResult':0,'stages':len(stages),'sameOriginal45sDeadline':True,'threePreparationBoundaryReached':True,'postMarkerRetry':False},
          'nativeInputLedger':action_rows,'acquisitions':acquisitions,'originalFrames':frames,
          'actualV2Receipts':{'count':len(receipts),'fixedIdentityFromLaunchAnchorRequest':expected_identity,'observations':receipts,'sameProcessFinalReadSuccessAndTypeAndCFEqual':True,'deadlinesAndOwnerFocusBindingsReplayed':True,'continuousAtomicOrCrossProcessFocusClaim':False},
          'actualOrdinalComparison':{'beforeResponse':'042.json','afterResponse':'044.json','V1KeyWouldDiffer':True,'V2KeysEqual':True,'onlyOrdinalChange':[15,14],'nativeNodeCounts':[409,402],'allOtherComparedFieldsEqual':True,'beforeAndAfterNativeReadReceiptsReal':True,'beforeKey':k1,'afterKey':k2,'diagnosticAuthority':False,'OCRStillZeroExact':True},
          'boundedFunctionalObservation':{'scope':'This fixed Writer fixture/session: source-qualified MetaDown125+55, ordinary Backspace and one CmdS','status':'BOUNDED_PASS_FOR_ORDINARY_DELETE_AND_SAVE_ONLY','originalText':source_text,'savedText':saved_text,'savedFileBytes':len(saved),'savedFileSha256':sha(saved),'savedXmlSha256':saved_xml,'oneFinalCharacterRemoved':True,'fullOrdinaryPreflight':'NOT_COMPLETE','normalQuitNewPid':'NOTRUN'},
          'formalStop':{'command':75,'phase':'acquisition005 attempt3 OCR before postcapture AX/target/Undo','record':c75,'stderrLiteral':stderr.decode(),'thirdImageSha256':sha(read('images/046.png')),'thirdOCRResult':'ABSENT','thirdTarget':'ABSENT','acquisitionStatus':'HARD_FAILURE_NOT_EXHAUSTION_SUCCESS','acquisitionElapsedSeconds':terminal['elapsedSeconds'],'estimatedUtc10sBoundary':estimate,'estimatedRemainingSecondsAtCommandStart':estimate-c75['startedUTCSeconds'],'commandWallSeconds':c75['completedUTCSeconds']-c75['startedUTCSeconds'],'interpretation':'Command returncode unavailable and own POSIX group stopped/drained, then terminal failure. Source clips wait to remaining acquisition/work budget. Logger elapsed includes own drain after10s; no late frame/target or input accepted.','causeLimit':'Receipt does not store a timedOut flag or original wait return before drain. Null can result from wait timeout or forced own-group cleanup after wait. Exact trigger and meaning of driver stderr are NOT proven; no product/package/OCR cause claim.'},
          'visualReview':{'036':'Original visible Een mooi woor/unsaved before CmdS','040And043':'Visible saved line with white caret and saved notification; OCR reads Een mooi woorl. Identical original PNGs; not proof of an inserted l or a proven caret cause.','046':'Visible Een mooi woor without notification; human view only. OCR did not complete and no after-AX/target qualifies it.','savedXmlLimit':'Saved before failed Undo acquisition, not an independent aftercapture in-memory readback.'},
          'cleanup':cleanup,'cleanupInterpretation':'Only own PID2050 closed forcibly; not-running/apps[]/detach0 verified. This is cleanup, never normal CmdQ acceptance.',
          'notRun':['Undo/Redo','restored baseline save','OptionBackspace','normalCmdQ/newPIDreopen','full Writer case','third OCR classification/target and aftercapture AX','post-trial signing/identity','Presentation','Spreadsheet','original P5 save cause'],
          'authority':{'newRuntimeEdit':False,'newHost':False,'newAPIOrDownload':False,'newNative':False,'retry':False,'newRemediationProposal':False,'mainChanged':False}}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('zip');p.add_argument('approval');p.add_argument('runtime');p.add_argument('output');a=p.parse_args()
    result=audit(a.zip,a.approval,a.runtime)
    with Path(a.output).open('x',encoding='utf-8',newline='\n') as f:f.write(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
    print(json.dumps({k:result[k] for k in ['verdict','members','verifiedIndexRows','canonicalRuntimeFilesVerified']}))
