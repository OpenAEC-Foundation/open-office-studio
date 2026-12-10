"""Offline current Mac producer evidence qualification; no app/network/input APIs."""
from pathlib import Path,PurePosixPath
import argparse,base64,datetime,hashlib,io,json,plistlib,re,stat,subprocess,zipfile

APP='ba7df995831e25f3cce9d7881062e13718dbddc3'
HEAD='7fa6bc1b634994b7d73bc1e05f9b7ce86f2d6c9d'
TREE='a7c901fc4462c70667e40012f157b606eccea3c0'
EVENT='b0bfd7b91c186469fc05b27a7c9db513f3b631dc'
ZIP='6c22a7ceb2365b160735a8a0691a1dbc11523b967b28a82740fa2aba94bb1606'
SOURCES=['AGENTS.md','.github/workflows/desktop.yml','scripts/registreer-macos-pakketidentiteit.py',
 'scripts/proef-macos-openen.py','scripts/controleer-macos-koppelingen.py','scripts/writer_glyphs.py',
 'scripts/writer-glyphs-macos.swift','src-tauri/tauri.conf.json','src-tauri/tauri.macos.conf.json',
 'public/templates/nieuw.docx','public/templates/nieuw.xlsx']

def sha(b):return hashlib.sha256(b).hexdigest()
def need(v,m):
    if not v:raise ValueError(m)
def utc(s):return datetime.datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()

def audit(evidence,repo):
    evidence=Path(evidence);repo=Path(repo).resolve()
    git=lambda *args:subprocess.check_output(['git','-c','safe.directory='+str(repo),'-C',str(repo),*args])
    source=lambda p:git('show',APP+':'+p)
    read=lambda p:json.loads((evidence/p).read_bytes())
    need(git('rev-parse',APP+'^{tree}').decode().strip()==git('rev-parse',HEAD+'^{tree}').decode().strip()==TREE,'App and PR source trees differ')
    source_hashes={p:sha(source(p)) for p in SOURCES}
    need(json.loads(source('package.json'))['version']=='2026.50.1','Wrong app version')
    run,jobs,arts,artifact,event=[read(n+'.json') for n in ['producer-run','producer-jobs','producer-artifacts','selected-artifact','event-commit']]
    need(run['id']==48366380668 and run['run_attempt']==1 and run['head_sha']==HEAD and run['event']=='pull_request' and run['conclusion']=='success' and run['status']=='completed','Wrong producer run')
    need(jobs['total_count']<=100 and arts['total_count']<=100,'Unqualified API pagination')
    matches=[j for j in jobs['jobs'] if j['id']==148526357223];need(len(matches)==1,'Ambiguous Mac job');job=matches[0]
    need(job['run_id']==run['id'] and job['run_attempt']==1 and job['head_sha']==HEAD and job['status']=='completed' and job['conclusion']=='success','Wrong completed Mac job')
    need(event['sha']==EVENT and event['tree']['sha']==TREE and HEAD in [p['sha'] for p in event['parents']],'Wrong PR event commit tree')
    own=[a for a in arts['artifacts'] if a['name']=='pakketcontrole-macOS'];need(len(own)==1 and own[0]==artifact,'Ambiguous small report artifact')
    need(artifact['id']==16317246685 and artifact['size_in_bytes']==1205281 and artifact['digest']=='sha256:'+ZIP and artifact['expired'] is False and artifact['workflow_run']['id']==run['id'] and artifact['workflow_run']['head_sha']==HEAD,'Wrong official artifact')
    steps={}
    names=['macOS-pakket bouwen','Werkelijke macOS-bundelidentiteit en handtekening vastleggen','Bestandskoppelingen in de gebouwde macOS-app controleren','Bestanden native via macOS openen bij starten en in de draaiende app','Pakketrapport bewaren']
    for name in names:
        s=[s for s in job['steps'] if s['name']==name];need(len(s)==1 and s[0]['conclusion']=='success','Missing own step: '+name);steps[name]=s[0]
    upload=steps[names[-1]]
    need(max(utc(steps[n]['completed_at']) for n in names[:-1])<=utc(upload['started_at'])<=utc(upload['completed_at'])<=utc(job['completed_at']),'Wrong own gate/upload time order')
    need(utc(upload['started_at'])<=utc(artifact['created_at'])<=utc(job['completed_at']),'Artifact outside own upload/job interval')
    raw=(evidence/'original-proof.zip').read_bytes();need(len(raw)==1205281 and sha(raw)==ZIP,'Wrong original complete ZIP')
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        members=z.namelist();need(len(members)==26 and len(members)==len(set(members)) and z.testzip() is None,'ZIP duplicate/CRC/count')
        for info in z.infolist():
            p=PurePosixPath(info.filename);need(not p.is_absolute() and '..' not in p.parts and '\\' not in info.filename and ':' not in info.filename and not stat.S_ISLNK(info.external_attr>>16),'Unsafe ZIP member')
        body=lambda p:z.read(p);value=lambda p:json.loads(body(p))
        sig,opened,assoc=[value(n) for n in ['pakketcontrole-macOS-signature.json','pakketcontrole-macOS-openen.json','pakketcontrole-macOS.json']]
        def stream(s):
            raw=base64.b64decode(s['base64'],validate=True)
            need(len(raw)==s['bytes'] and sha(raw)==s['sha256'] and raw.decode('utf-8',errors='replace')==s['utf8'],'Raw command stream differs');return raw
        for command in list(sig['commands'].values())+[sig['sourceHead'],sig['sourceTree']]:
            need(command['timedOut'] is False,'Incomplete native witness command');stream(command['stdout']);stream(command['stderr'])
        need(sig['collectionComplete'] is True and sig['errors']==[] and sig['bundleEntriesUnchanged'] is True and sig['identityMatchesExpected'] is True,'Incomplete producer witness')
        need(all(sig[k] is False for k in ['nativeFunctionalAcceptance','releaseSignatureAcceptance','appWriteOrLaunchRequested']),'Witness collection is not release/function acceptance')
        need(sig['sourceHead']['exitCode']==sig['sourceTree']['exitCode']==0 and stream(sig['sourceHead']['stdout']).decode().strip()==HEAD and stream(sig['sourceTree']['stdout']).decode().strip()==TREE,'Actual checked-out source differs')
        need(sig['producer']==dict(GITHUB_SHA=EVENT,GITHUB_RUN_ID='48366380668',GITHUB_RUN_ATTEMPT='1',GITHUB_JOB='desktop',RUNNER_OS='macOS',RUNNER_ARCH='ARM64'),'Wrong witness producer context')
        need(sig['scriptSha256']==source_hashes['scripts/registreer-macos-pakketidentiteit.py'] and sig['configSha256']==source_hashes['src-tauri/tauri.conf.json'],'Witness/config not current canonical source')
        plist=base64.b64decode(sig['infoPlist']['rawBase64'],validate=True);info=plistlib.loads(plist);plist_sha=sha(plist)
        need(len(plist)==sig['infoPlist']['bytes']==4333 and plist_sha==sig['infoPlist']['sha256']==assoc['plistSha256']=='97a8ade645c9c2fc0b2d25ba96cec6f8a2b70cb13e32ff7ffaafe1914ae4f8c4','Info raw bytes differ')
        need(info['CFBundleIdentifier']==assoc['identifier']=='org.openaec.office-studio' and info['CFBundleShortVersionString']==info['CFBundleVersion']=='2026.50.1' and info['CFBundleExecutable']=='open-office-studio','Wrong actual CF identity')
        inv=sig['inventory'];rows=inv['entries'];need(sha(json.dumps(rows,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode())==inv['sha256']==sig['inventoryAfterSha256']=='0d619966321ad769b18424084d79e76079716cee49374c5546742e99c3c9d3b4','Canonical inventory differs')
        need(len(rows)==7 and len({r['path'] for r in rows})==7 and sum(r['kind']=='file' for r in rows)==3,'Unexpected full app inventory')
        need(next(r for r in rows if r['path']=='Contents/Info.plist')['sha256']==plist_sha,'Inventory Info differs')
        main=next(r for r in rows if r['path']=='Contents/MacOS/open-office-studio');need(main['sha256']==sig['mainMachO']['sha256']=='400693294a2ba547f5b908172d1f239e3bb050102c263610303ba473b6997245' and main['bytes']==sig['mainMachO']['bytes']==80266304,'Main MachO witness differs')
        need(sig['mainMachO']['recognizedMachOMagic'] is True and sig['mainMachO']['magicHex']=='cffaedfe','Actual MachO magic differs')
        need(sig['commands']['lipo']['exitCode']==0 and stream(sig['commands']['lipo']['stdout'])==b'arm64\n','Not actual ARM64')
        verify=sig['commands']['codesignVerify'];display=sig['commands']['codesignDisplay'];detail=stream(display['stderr']).decode()
        need(verify['exitCode']==1 and b'code has no resources but signature indicates they must be present' in stream(verify['stderr']) and display['exitCode']==0,'Different signature phenotype')
        for marker in ['flags=0x20002(adhoc,linker-signed)','Signature=adhoc','Info.plist=not bound','TeamIdentifier=not set','Sealed Resources=none']:
            need(marker in detail,'Missing raw signing field: '+marker)
        full=re.findall(r'^CandidateCDHashFull sha256=([a-f0-9]{64})$',detail,re.M);need(full==['f9d9a86f8db6593f2845ece7ed683eb55afe64b4e753646fadeb4ebd8fb46803'],'Raw full code-directory hash differs')
        cfg=json.loads(source('src-tauri/tauri.macos.conf.json'));expected={ext:(k['name'],k['role'],k.get('rank','Default')) for k in cfg['bundle']['fileAssociations'] for ext in k['ext']};actual={}
        for doc in info['CFBundleDocumentTypes']:
            extensions=doc['CFBundleTypeExtensions'];utis=doc.get('LSItemContentTypes',[])
            need(not utis or (extensions==['rtf'] and utis==['public.rtf']),'Unexpected overriding UTI')
            for ext in extensions:
                need(ext not in actual,'Duplicate CF extension');actual[ext]=(doc['CFBundleTypeName'],doc['CFBundleTypeRole'],doc['LSHandlerRank'])
        need(actual==expected and sorted(actual)==assoc['extensies'] and assoc['aantal']==32,'Actual association mapping differs')
        opening=opened['stappen'];need(len(opening)==6 and opened['eigenAppAfgesloten'] is True,'Missing native open/cleanup report')
        for row,name,template in zip(opening[:2],['Rekenblad met spaties %.xlsx','Tweede document.docx'],['nieuw.xlsx','nieuw.docx']):
            need(row['naam']==name and row['sha256']==sha(source('public/templates/'+template)) and all(row[k] is True for k in ['viaLaunchServicesVerwerkt','eenAppProces','bronOngewijzigd']),'Actual start/running route evidence differs')
        renderer=[];pids=[]
        for row,form,phase,seconds in zip(opening[2:],['docx','docx','odt','odt'],['open','heropen','open','heropen'],[9.02,10.13,10.99,8.7]):
            need(row['formaat']==form and row['writer']==phase and row['eersteOpnameLeesbaar'] is False and row['secondenTotLeesbaar']==seconds,'Different renderer observation')
            stem='writer-'+form+'-'+phase;captures=row['opnamen'];first=row['eersteLint']
            need(sha(body(stem+'-eerste.png'))==captures[0]['sha256'] and sha(body(stem+'-lint.png'))==first['sha256'] and sha(body(stem+'.png'))==captures[-1]['sha256'],'Retained original window frames differ')
            for i,capture in enumerate(captures):need(sha(body(stem+'-scherm-'+str(i)+'.png'))==capture['scherm']['sha256'],'Retained original display-region frame differs')
            need(all(first[k] is True and first['scherm'][k] is True for k in ['lint','documenttekst']),'No reported rendered markers/ribbon')
            pids.append(row['pid']);renderer.append({'format':form,'phase':phase,'pid':row['pid'],'reportedReadableCaptureSeconds':seconds,'firstCaptureReadable':False,'previousCloseMethod':row['vorigProcesAfgeslotenVia'],'sourceSha256':row['bronSha256'],'windowFrameSha256':first['sha256'],'requestedAndMeasuredRegion':[row['gevraagdeVensterregio'],row['gemetenVensterregio']]})
        need(len(set(pids))==4 and [r['previousCloseMethod'] for r in renderer]==['NSRunningApplication.terminate']*3+['SIGTERM'],'Different reopen/close observations')
        inventory=[{'file':n,'bytes':len(body(n)),'sha256':sha(body(n))} for n in members]
    released=git('rev-parse','v2026.50.1^{}').decode().strip();need(released=='dc7a01e8838c31e2ca7e660945d2b81fc0df95fc' and git('rev-parse',released+'^{tree}').decode().strip()!=TREE,'Released tag must remain distinct')
    skipped=next(s for s in job['steps'] if s['name']=='Writer werkelijk offline bewerken, opslaan en heropenen');need(skipped['conclusion']=='skipped','Different own edit/save gate status')
    unread=next(a for a in arts['artifacts'] if a['name']=='open-office-studio-macOS')
    return {'verdict':'BOUNDED_CURRENT_SOURCE_PRODUCER_IDENTITY_AND_NATIVE_OPEN_READABILITY_QUALIFIED; SIGNATURE_VERIFY_FAIL; EDIT_SAVE_LIFECYCLE_NOTRUN',
      'recordedUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(),'source':{'frozenMain':APP,'actualCheckout':HEAD,'sameTree':TREE,'eventGithubSha':EVENT,'eventTreeAlsoEqual':True,'version':'2026.50.1','existingReleasedTagOtherSource':released,'note':'Three commit identities are distinguished; no claim that the PR build ran on the later main merge commit.'},
      'officialBinding':{'run':run['id'],'attempt':1,'job':job['id'],'actor':run['actor']['login'],'artifact':artifact,'stepAndTimeGates':steps,'wholeSmallZipBytes':len(raw),'wholeSmallZipSha256':ZIP,'crcUniqueSafeMembers':len(members),'expiresAt':artifact['expires_at']},
      'canonicalSourceHashes':source_hashes,'originalMembers':inventory,
      'unreadOfficeArtifact':{'metadata':unread,'wholeBytesRead':False,'innerDMGMemberOrHash':'NOT_QUALIFIED','mountedOrInstalledPayloadJoin':'NOT_RUN'},
      'identity':{'infoSha256':plist_sha,'mainMachOSha256':main['sha256'],'mainMachOBytes':main['bytes'],'inventorySha256':inv['sha256'],'inventoryEntries':len(rows),'files':3,'inventoryUnchangedDuringWitness':True,'architecture':'arm64','fileAssociations':32,'limit':'Info and stream bytes independently decoded/hashed; main executable and bundle payload hashes are producer witness joins, not an independent local rehash of unavailable large package bytes.'},
      'signing':{'strictDeepVerify':'FAIL','exitCode':1,'rawError':verify['stderr']['utf8'],'displaySignature':'adhoc/linker-signed stub; NOT a verified valid ad-hoc bundle','team':'not set','infoBound':False,'sealedResources':'none','rawCandidateCDHashFull':full[0],'spctlStaplerEntitlementsCertificateChecks':'NOT_RETAINED_NOT_PROVEN','developerIdNotarizedReleaseAcceptance':False,'noOldExceptionBorrowed':True},
      'nativeBoundedPass':{'startupAndSecondOpenCommands':opening[:2],'route':'open -a exact built app; own recent path, one process, input hashes unchanged under producer checks','samePidAcrossFirstTwoRoutes':'NOT_RECORDED; no intervening shutdown in source, but report records process count rather than the two PIDs','renderedMarkerCases':renderer,'visualReview':'Four original final window images inspected: expected three DOCX phrases and three ODT phrases visible in body, plus ribbon. ODT shows expected unsaved converted DOCX copy.','glyphCheckLimits':'Producer casefold/whitespace and phrase recognition is a readability test, not strict routable OCR/actual editable focus/keyboard preflight. Window geometry was set with AXSize/AXPosition, not legacy Maximize-once.'},
      'cleanup':{'producerReportedOwnAppClosed':True,'finalSourceMethod':'SIGTERM of own executable-matched app(s), then no matching process; preferences restore/unlink source path','normalCommandQAcceptance':False,'midRouteMethods':['NSRunningApplication.terminate','SIGTERM'],'limits':'No key/save-triggered normal quit, exit-code receipt, PID-birth ownership ledger, full profile cleanup, post-launch bundle/MachO inventory or extended-attribute readback retained.'},
      'missingCurrentControls':['Writer actual editable focus and platform keyboard preflight','Writer edit/delete/UndoRedo/CmdS and independent saved DOCX XML','Normal CommandQ/full stop/newPID reopen of saved edits','Spreadsheet visible cell/formula edit/save and independent XLSX readback','Presentation visible slide edit/save and independent PPTX readback','Per-down focus/modal/identity/geometry/native input fences on current source','DeveloperID/notary/valid signature acceptance','Whole Office ZIP/DMG member bytes and actual mounted/copied payload binding','Fresh no-Suite standalone-app acceptance or broad format/performance acceptance'],
      'ownEditSaveStepSkipped':skipped,
      'explicitNotRun':['Any new Mac host/GUI/input/build/dispatch','Any large Office archive/DMG download or extraction','New signing/quarantine/privacy changes','Port/reuse of4Dec helper authority or acceptance','Product or main/release changes'],
      'overallNativeEditSaveAcceptance':False,'releaseAcceptance':False,'newExecutionAuthority':False,'noProposalOrImplementationWritten':True}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('evidence');p.add_argument('repo');p.add_argument('output');a=p.parse_args()
    result=audit(a.evidence,a.repo)
    with Path(a.output).open('x',encoding='utf-8',newline='\n') as f:f.write(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({k:result[k] for k in ['verdict','source','identity','signing']}))
