"""Whole official C2 archives and actual native bundle identity, without app input."""
from pathlib import Path, PurePosixPath
import json, plistlib, shutil, stat, zipfile, time
from contract import *
from ci_qualification import scope as ci_scope,failed_stub
from darwin_xattr import DarwinXattrReader
from producer_witness import decode as decode_witness,full_inventory,command as witness_command

def directory(z):
    rows=z.infolist();names=[r.filename for r in rows]
    require(0<len(rows)<=512 and len(names)==len(set(names)),'Ambiguous archive member list')
    for r in rows:
        p=PurePosixPath(r.filename)
        require(not p.is_absolute() and '..' not in p.parts and '\\' not in r.filename and p.as_posix()==r.filename.rstrip('/'),'Unsafe/noncanonical archive path')
        require(stat.S_IFMT(r.external_attr>>16)!=stat.S_IFLNK,'Archive symlink not emitted')
        require(0<=r.file_size<=1024**3,'Oversized archive member')
    require(sum(r.file_size for r in rows)<3*1024**3,'Archive expands beyond bounded Office scope')
    return [{'name':r.filename,'bytes':r.file_size,'compressedBytes':r.compress_size,'crc32':r.CRC,'method':r.compress_type,'offset':r.header_offset} for r in rows]

def obtain(own,proof,commands,until):
    p=pins()['package'];token=os.environ['GH_TOKEN'];base='repos/'+REPO+'/actions/runs/'+str(p['runId'])
    run=api(base+'/attempts/1',token);jobs=api(base+'/attempts/1/jobs?per_page=100',token);artifacts=api(base+'/artifacts?per_page=100',token)
    require(jobs['total_count']<=100 and artifacts['total_count']<=100,'Ambiguous pagination')
    metadata=package_metadata(run,jobs['jobs'],artifacts['artifacts'],p)
    write_json(proof/'official-producer-metadata.json',metadata)
    witness=None
    report=own/'package-report.zip';download(p['reportArtifactId'],p['reportZipBytes'],p['reportZipSha256'],report,token,until)
    reports={}
    with zipfile.ZipFile(report) as z:
        rows=directory(z);require(len(rows)==len(p['reportMembers'])==3,'Exactly three frozen C3 reports required')
        require(sorted((x['name'],x['bytes']) for x in rows)==sorted((x['name'],x['bytes']) for x in p['reportMembers']),'Wrong original C3 report member table')
        for r in rows:
            expected=next(x for x in p['reportMembers'] if x['name']==r['name'])
            require(r['name'].endswith('.json') and r['bytes']<=16*1024*1024,'Bounded exact C3 report JSON required')
            raw=z.read(r['name']);require(sha(raw)==expected['sha256'],'Changed original C3 report bytes');reports[r['name']]=json.loads(raw)
            if r['name']==p['producerWitness']['member']:witness=decode_witness(raw,p)
            target=proof/'original-package-reports'/r['name'];target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(raw)
    associations=[v for v in reports.values() if v.get('identifier')=='org.openaec.office-studio' and 'plistSha256' in v]
    launches=[v for v in reports.values() if 'stappen' in v]
    require(len(associations)==len(launches)==1,'Actual association and LaunchServices report required')
    require(associations[0]['plistSha256']==p['infoPlistSha256'],'Report Info hash differs')
    steps=launches[0]['stappen'];require(len(steps)==2 and launches[0].get('eigenAppAfgesloten') is True,'Producer native-open cleanup incomplete')
    require(all(s.get('viaLaunchServicesVerwerkt') and s.get('eenAppProces') and s.get('bronOngewijzigd') for s in steps),'Producer native-open report failed')
    require(isinstance(witness,dict),'Authenticated C3 identity witness required')
    sourceapp=witness['app'];sourceexe=sourceapp+'/Contents/MacOS/open-office-studio'
    ao,ae=witness_command(witness['commands']['lipo'],['/usr/bin/lipo','-archs',sourceexe],0)
    require(ao.strip()==b'arm64' and not ae,'C3 producer is not native ARM64')
    vo,ve=witness_command(witness['commands']['codesignVerify'],['/usr/bin/codesign','--verify','--deep','--strict','--verbose=2',sourceapp],1)
    so,se=witness_command(witness['commands']['codesignDisplay'],['/usr/bin/codesign','--display','--verbose=4',sourceapp],0)
    failed_stub(1,0,(vo+ve).decode(),(so+se).decode(),sourceapp,sourceexe)
    parent=own/'office.zip';download(p['artifactId'],p['zipBytes'],p['zipSha256'],parent,token,until)
    dmg=own/'office.dmg'
    with zipfile.ZipFile(parent) as z:
        members=directory(z);write_json(proof/'actual-office-members.json',members)
        frozen=HERE/'fixtures/c3-office-members.json'
        require(digest(frozen)==p['officeMembersSha256'] and members==json.loads(frozen.read_bytes()),'Full Office member table differs from frozen C3 parent')
        dmgs=[r for r in z.infolist() if r.filename.lower().endswith('.dmg')]
        require(len(dmgs)==1 and dmgs[0].filename==p['dmgMember'] and dmgs[0].file_size==p['dmgBytes'] and dmgs[0].CRC==p['dmgCRC32'],'Wrong unique C2 DMG member')
        count=0
        with z.open(dmgs[0]) as src,dmg.open('xb') as target:
            for block in iter(lambda:src.read(1024*1024),b''):
                require(time.time()<until,'Extraction work reserve exhausted');count+=len(block);require(count<=p['dmgBytes'],'DMG exceeds member size');target.write(block)
        require(count==p['dmgBytes'],'Incomplete DMG')
    actual=digest(dmg)
    if p.get('dmgSha256'):require(actual==p['dmgSha256'],'Frozen inner DMG differs')
    binding={'bindingMode':PACKAGE_MODE,'parentSha256':p['zipSha256'],'parentBytes':p['zipBytes'],
      'officeMembersSha256':p['officeMembersSha256'],'exactMember':p['dmgMember'],'memberBytes':count,
      'memberCRC32':p['dmgCRC32'],'actualDmgSha256':actual,'originalParentFullyVerifiedBeforeEmission':True,
      'completeFrozenMemberListVerified':True,'innerHashDerivedBeforeAttach':True}
    write_json(proof/'parent-to-dmg.json',binding)
    return dmg,actual,binding,witness



def inventory(app):
    rows=[];app=Path(app).resolve()
    for f in sorted(app.rglob('*')):
        name=f.relative_to(app).as_posix()
        if f.is_symlink():
            require(f.resolve().is_relative_to(app),'Bundle symlink escapes app');rows.append({'path':name,'symlink':os.readlink(f)})
        elif f.is_file():rows.append({'path':name,'bytes':f.stat().st_size,'sha256':digest(f)})
        elif f.is_dir():rows.append({'path':name,'directory':True})
        else:raise ValueError('Unsupported bundle entry type')
    return {'sha256':sha(json.dumps(rows,sort_keys=True,separators=(',',':')).encode()),'files':rows}

def signature_kind(verify_code,display_code,verification,detail):
    require(type(verify_code) is int and verify_code>=0 and type(display_code) is int and display_code>=0,'Signing tool timeout/crash is not an unsigned classification')
    if verify_code==display_code==0 and 'Signature=adhoc' in detail:return 'ad-hoc'
    if verify_code==display_code==0 and 'Authority=Developer ID Application:' in detail:return 'developer-id'
    unsigned='code object is not signed at all'
    if verify_code==display_code==1 and unsigned in verification and unsigned in detail:return 'unsigned'
    raise ValueError('Inconsistent/unknown actual signature; no launch or bypass')

def quarantine(app):
    rows=[];app=Path(app).resolve();paths=[app]+sorted(app.rglob('*'));reader=DarwinXattrReader()
    for path in paths:
        raw=reader.read_quarantine(path)
        if raw is not None:
            rows.append({'path':path.relative_to(app).as_posix(),'bytes':len(raw),'sha256':sha(raw)})
    state={'complete':True,'visitedPaths':len(paths),'values':rows}
    return {**state,'sha256':sha(json.dumps(state,sort_keys=True,separators=(',',':')).encode()),'readOnly':True,'attributesModified':False}

def qualify(app,commands,*,ci_request=None,dmg_sha=None,phase=None,parent_binding=None,witness=None):
    if ci_request is not None:
        ci_scope(ci_request,pins()['package'],dmg_sha,parent_binding)
        require(phase in ('mounted-before','installed-before','mounted-after','installed-after'),'Explicit own identity phase required')
    app=Path(app).resolve();info=app/'Contents/Info.plist';value=plistlib.loads(info.read_bytes())
    require(value.get('CFBundleIdentifier')=='org.openaec.office-studio' and value.get('CFBundleShortVersionString')=='2026.48.2' and value.get('CFBundleExecutable')=='open-office-studio','Wrong C2 app identity')
    require(digest(info)==pins()['package']['infoPlistSha256'],'Bundle differs from original producer report')
    exe=under(app/'Contents/MacOS/open-office-studio',app)
    _,arch,_=commands.run(['lipo','-archs',exe]);require(arch.decode().strip().split()==['arm64'],'Actual C2 executable is not native ARM64; no Rosetta install/fallback')
    inv=inventory(app);q=quarantine(app)
    producer_fields={}
    if ci_request is not None:
        require(isinstance(witness,dict),'Actual authenticated producer witness required')
        until=float(os.environ['OOS_WORK_UNTIL'])
        complete=full_inventory(app,time.monotonic()+max(0,min(300,until-time.time())))
        require(complete==witness['inventory'] and complete['sha256']==pins()['package']['producerWitness']['inventorySha256'],'Complete C3 producer app-root/mode/link/file inventory differs')
        require(digest(exe)==pins()['package']['producerWitness']['mainMachOSha256'],'Actual C3 whole MachO differs from producer')
        producer_fields={'producerInventorySha256':complete['sha256'],'producerInventoryEntries':len(complete['entries']),'completeProducerModeLinkFileJoin':True,'producerWitnessSha256':pins()['package']['producerWitness']['sha256']}
    core={**producer_fields,'identifier':value['CFBundleIdentifier'],'version':value['CFBundleShortVersionString'],'infoSha256':digest(info),'executableSha256':digest(exe),'inventorySha256':inv['sha256'],'inventory':inv['files'],'quarantine':q,'quarantineSha256':q['sha256'],'actualArchitecture':'arm64'}
    if ci_request is not None:write_json(commands.out.parent/('identity-before-classification-'+phase+'.json'),core)
    verify,vo,err=commands.run(['codesign','--verify','--deep','--strict','--verbose=2',app],check=False)
    display,out,detail=commands.run(['codesign','--display','--verbose=4',app],check=False)
    text=(out+detail).decode(errors='replace');verification=(vo+err).decode(errors='replace')
    if ci_request is not None:
        signing=failed_stub(verify['exitCode'],display['exitCode'],verification,text,app,exe);kind=signing['signatureType']
    else:
        kind=signature_kind(verify['exitCode'],display['exitCode'],verification,text)
        signing={'signatureType':kind,'signatureVerificationPassed':verify['exitCode']==0,'validAdhocBundle':kind=='ad-hoc','signatureValidation':'PASS' if verify['exitCode']==0 else 'UNSIGNED'}
    gate,go,ge=commands.run(['spctl','--assess','--type','execute','--verbose=4',app],check=False)
    staple,so,se=commands.run(['xcrun','stapler','validate',app],check=False)
    ent,eo,ee=commands.run(['codesign','--display','--entitlements','-',app],check=False)
    require(all(type(r['exitCode']) is int and r['exitCode']>=0 for r in [gate,staple,ent]),'Incomplete native signature/assessment command; no input')
    parsed=plistlib.loads(eo) if eo.strip() else None
    require(parsed is None or isinstance(parsed,dict),'Unknown entitlement output type')
    require(not parsed or parsed.get('com.apple.security.get-task-allow') is not True,'Debug grant is not permitted for CI as-is qualification')
    if kind=='developer-id':
        team=pins()['package'].get('expectedDeveloperIDTeam')
        require(bool(team) and 'TeamIdentifier='+team in text and 'flags=0x10000(runtime)' in text,'Unqualified Developer ID signer/hardening')
        require(gate['exitCode']==staple['exitCode']==0 and 'source=Notarized Developer ID' in (go+ge).decode(errors='replace'),'Developer ID is not actually notarized/stapled')
        require(not parsed or parsed.get('com.apple.security.get-task-allow') is not True,'Debug grant is not release acceptance')
        kind='developer-id-notarized'
    return {**core,**signing,'signatureType':kind,'codesignVerifyExit':verify['exitCode'],'codesignDisplayExit':display['exitCode'],'gatekeeperExit':gate['exitCode'],'staplerExit':staple['exitCode'],'entitlementsExit':ent['exitCode'],'entitlementsStdoutSha256':sha(eo),'entitlementsStdoutBytes':len(eo),'parsedEntitlements':parsed,'signedReleaseAcceptance':False,'limits':['CI unsealed signature FAIL remains FAIL, even if later as-is functional checks succeed.','No quarantine/signing/security/grant change is permitted. Normal OS launch must succeed as-is.','Empty entitlement output does not prove absence of any grant.']},exe
