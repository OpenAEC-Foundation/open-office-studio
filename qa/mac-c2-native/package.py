"""Whole official C2 archives and actual native bundle identity, without app input."""
from pathlib import Path, PurePosixPath
import json, plistlib, shutil, stat, zipfile, time
from contract import *

def directory(z):
    rows=z.infolist();names=[r.filename for r in rows]
    require(0<len(rows)<=512 and len(names)==len(set(names)),'Ambiguous archive member list')
    for r in rows:
        p=PurePosixPath(r.filename)
        require(not p.is_absolute() and '..' not in p.parts and '\\' not in r.filename and p.as_posix()==r.filename.rstrip('/'),'Unsafe/noncanonical archive path')
        require(stat.S_IFMT(r.external_attr>>16)!=stat.S_IFLNK,'Archive symlink not emitted')
        require(0<=r.file_size<=1024**3,'Oversized archive member')
    require(sum(r.file_size for r in rows)<3*1024**3,'Archive expands beyond bounded Office scope')
    return [{'name':r.filename,'bytes':r.file_size,'compressedBytes':r.compress_size,'crc32':r.CRC} for r in rows]

def obtain(own,proof,commands,until):
    p=pins()['package'];token=os.environ['GH_TOKEN'];base='repos/'+REPO+'/actions/runs/'+str(p['runId'])
    run=api(base+'/attempts/1',token);jobs=api(base+'/attempts/1/jobs?per_page=100',token);artifacts=api(base+'/artifacts?per_page=100',token)
    require(jobs['total_count']<=100 and artifacts['total_count']<=100,'Ambiguous pagination')
    metadata=package_metadata(run,jobs['jobs'],artifacts['artifacts'],p)
    write_json(proof/'official-producer-metadata.json',metadata)
    parent=own/'office.zip';download(p['artifactId'],p['zipBytes'],p['zipSha256'],parent,token,until)
    dmg=own/'office.dmg'
    with zipfile.ZipFile(parent) as z:
        members=directory(z);write_json(proof/'actual-office-members.json',members)
        dmgs=[r for r in z.infolist() if r.filename.lower().endswith('.dmg')]
        require(len(dmgs)==1 and dmgs[0].filename==p['dmgMember'] and dmgs[0].file_size==p['dmgBytes'] and dmgs[0].CRC==p['dmgCRC32'],'Wrong unique C2 DMG member')
        count=0
        with z.open(dmgs[0]) as src,dmg.open('xb') as target:
            for block in iter(lambda:src.read(1024*1024),b''):
                require(time.time()<until,'Extraction work reserve exhausted');count+=len(block);require(count<=p['dmgBytes'],'DMG exceeds member size');target.write(block)
        require(count==p['dmgBytes'],'Incomplete DMG')
    actual=digest(dmg)
    if p.get('dmgSha256'):require(actual==p['dmgSha256'],'Frozen inner DMG differs')
    write_json(proof/'parent-to-dmg.json',{'parentSha256':p['zipSha256'],'parentBytes':p['zipBytes'],'exactMember':p['dmgMember'],'memberBytes':count,'actualDmgSha256':actual,'originalParentFullyVerifiedBeforeEmission':True})
    report=own/'package-report.zip';download(p['reportArtifactId'],p['reportZipBytes'],p['reportZipSha256'],report,token,until)
    reports={}
    with zipfile.ZipFile(report) as z:
        rows=directory(z);require(len(rows)<=8,'Unexpected report archive')
        for r in rows:
            require(r['name'].endswith('.json') and r['bytes']<=128*1024,'Bounded report JSON required')
            raw=z.read(r['name']);reports[r['name']]=json.loads(raw)
            target=proof/'original-package-reports'/r['name'];target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(raw)
    associations=[v for v in reports.values() if v.get('identifier')=='org.openaec.office-studio' and 'plistSha256' in v]
    launches=[v for v in reports.values() if 'stappen' in v]
    require(len(associations)==len(launches)==1,'Actual association and LaunchServices report required')
    require(associations[0]['plistSha256']==p['infoPlistSha256'],'Report Info hash differs')
    steps=launches[0]['stappen'];require(len(steps)==2 and launches[0].get('eigenAppAfgesloten') is True,'Producer native-open cleanup incomplete')
    require(all(s.get('viaLaunchServicesVerwerkt') and s.get('eenAppProces') and s.get('bronOngewijzigd') for s in steps),'Producer native-open report failed')
    return dmg,actual

def inventory(app):
    rows=[];app=Path(app).resolve()
    for f in sorted((app/'Contents').rglob('*')):
        name=f.relative_to(app).as_posix()
        if f.is_symlink():
            require(f.resolve().is_relative_to(app),'Bundle symlink escapes app');rows.append({'path':name,'symlink':os.readlink(f)})
        elif f.is_file():rows.append({'path':name,'bytes':f.stat().st_size,'sha256':digest(f)})
    return {'sha256':sha(json.dumps(rows,sort_keys=True,separators=(',',':')).encode()),'files':rows}

def signature_kind(verify_code,display_code,verification,detail):
    require(type(verify_code) is int and verify_code>=0 and type(display_code) is int and display_code>=0,'Signing tool timeout/crash is not an unsigned classification')
    if verify_code==display_code==0 and 'Signature=adhoc' in detail:return 'ad-hoc'
    if verify_code==display_code==0 and 'Authority=Developer ID Application:' in detail:return 'developer-id'
    unsigned='code object is not signed at all'
    if verify_code==display_code==1 and unsigned in verification and unsigned in detail:return 'unsigned'
    raise ValueError('Inconsistent/unknown actual signature; no launch or bypass')

def qualify(app,commands):
    app=Path(app).resolve();info=app/'Contents/Info.plist';value=plistlib.loads(info.read_bytes())
    require(value.get('CFBundleIdentifier')=='org.openaec.office-studio' and value.get('CFBundleShortVersionString')=='2026.48.2' and value.get('CFBundleExecutable')=='open-office-studio','Wrong C2 app identity')
    require(digest(info)==pins()['package']['infoPlistSha256'],'Bundle differs from original producer report')
    exe=under(app/'Contents/MacOS/open-office-studio',app)
    _,arch,_=commands.run(['lipo','-archs',exe]);require(arch.decode().strip().split()==['arm64'],'Actual C2 executable is not native ARM64; no Rosetta install/fallback')
    verify,_,err=commands.run(['codesign','--verify','--deep','--strict','--verbose=2',app],check=False)
    display,out,detail=commands.run(['codesign','--display','--verbose=4',app],check=False)
    text=(out+detail).decode(errors='replace');verification=err.decode(errors='replace')
    kind=signature_kind(verify['exitCode'],display['exitCode'],verification,text)
    gate,go,ge=commands.run(['spctl','--assess','--type','execute','--verbose=4',app],check=False)
    staple,so,se=commands.run(['xcrun','stapler','validate',app],check=False)
    ent,eo,ee=commands.run(['codesign','--display','--entitlements','-',app],check=False)
    require(all(type(r['exitCode']) is int and r['exitCode']>=0 for r in [gate,staple,ent]),'Incomplete native signature/assessment command; no input')
    parsed=plistlib.loads(eo) if eo.strip() else None
    if kind=='developer-id':
        team=pins()['package'].get('expectedDeveloperIDTeam')
        require(bool(team) and 'TeamIdentifier='+team in text and 'flags=0x10000(runtime)' in text,'Unqualified Developer ID signer/hardening')
        require(gate['exitCode']==staple['exitCode']==0 and 'source=Notarized Developer ID' in (go+ge).decode(errors='replace'),'Developer ID is not actually notarized/stapled')
        require(not parsed or parsed.get('com.apple.security.get-task-allow') is not True,'Debug grant is not release acceptance')
        kind='developer-id-notarized'
    inv=inventory(app)
    return {'identifier':value['CFBundleIdentifier'],'version':value['CFBundleShortVersionString'],'infoSha256':digest(info),'executableSha256':digest(exe),'inventorySha256':inv['sha256'],'inventory':inv['files'],'signatureType':kind,'codesignVerifyExit':verify['exitCode'],'gatekeeperExit':gate['exitCode'],'staplerExit':staple['exitCode'],'entitlementsExit':ent['exitCode'],'entitlementsStdoutSha256':sha(eo),'entitlementsStdoutBytes':len(eo),'parsedEntitlements':parsed,'signedReleaseAcceptance':False,'limits':['Unsigned/ad-hoc functional evidence is not a DeveloperID release pass.','No quarantine/signing/security/grant change is permitted. Normal OS launch must succeed as-is.','Empty entitlement output does not prove absence of any grant.']},exe
