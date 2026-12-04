"""One exact official released DMG. Valid Apple signature only; no CI fallback."""
from pathlib import Path
import os,stat,time,hashlib,plistlib,json,re
from contract import *
from darwin_xattr import DarwinXattrReader
from signature import classify

def full_inventory(app, deadline):
    """Every root entry, directory mode, link target and regular-file byte hash."""
    app = app.resolve(strict=True)
    rows = []

    def visit(node):
        if time.monotonic() >= deadline:
            raise TimeoutError('App inventory absolute deadline exhausted')
        info = node.lstat()
        row = {'path': '.' if node == app else node.relative_to(app).as_posix(),
               'mode': stat.S_IMODE(info.st_mode)}
        if stat.S_ISLNK(info.st_mode):
            row.update(kind='symlink', target=os.readlink(node))
        elif stat.S_ISDIR(info.st_mode):
            row['kind'] = 'directory'
        elif stat.S_ISREG(info.st_mode):
            digest = hashlib.sha256()
            with node.open('rb') as source:
                for block in iter(lambda: source.read(1024 * 1024), b''):
                    if time.monotonic() >= deadline:
                        raise TimeoutError('App hashing absolute deadline exhausted')
                    digest.update(block)
            row.update(kind='file', bytes=info.st_size, sha256=digest.hexdigest())
        else:
            raise ValueError('Unsupported bundle entry: ' + row['path'])
        rows.append(row)
        if row['kind'] == 'directory':
            for child in sorted(node.iterdir(), key=lambda p: p.name):
                visit(child)

    visit(app)
    encoded = json.dumps(rows, sort_keys=True, separators=(',', ':'), ensure_ascii=True).encode()
    return {'schema': 'full-app-root-path-mode-link-file-sha256-v1',
            'sha256': sha(encoded), 'entries': rows}


def obtain(own,proof,commands,until):
    p=pins()['package'];metadata=live_metadata(os.environ['GH_TOKEN'])
    write_json(proof/'official-release-metadata.json',metadata)
    target=own/'released-office.dmg'
    # Private nonce root; claim this file exactly once before the fixed curl
    # command writes it. No user/shared file, generic URL or retry is accepted.
    require(own.stat().st_mode&0o077==0,'Private owner-only intake root required')
    with target.open('xb'):pass
    remaining=min(120,until-time.time());require(remaining>=10,'Insufficient intake budget')
    result,_,_=commands.run(['/usr/bin/curl','--fail','--silent','--show-error','--location','--proto','=https','--proto-redir','=https',
                  '--max-redirs','5','--connect-timeout','10','--max-time',str(remaining),'--max-filesize',str(p['bytes']),'--output',target,p['url']],timeout=remaining,check=False)
    regular=target.is_file() and not target.is_symlink();count=target.stat().st_size if regular else None
    observed=digest(target) if regular and count<=p['bytes'] else None
    write_json(proof/'intake-observation.json',{'assetId':p['assetId'],'expectedBytes':p['bytes'],'expectedSha256':p['sha256'],
      'actualBytes':count,'actualSha256':observed,'commandExitCode':result['exitCode'],'processGroupDrained':result['processGroupDrained'],'appStarted':False})
    require(type(result['exitCode']) is int and result['exitCode']==0 and regular and count==p['bytes'] and observed==p['sha256'],'Whole released DMG transfer/size/hash failed; no mount or app start')
    write_json(proof/'actual-dmg.json',{'releaseId':p['releaseId'],'assetId':p['assetId'],'url':p['url'],'bytes':p['bytes'],'sha256':p['sha256'],'fullyHashedBeforeMount':True,'parentArchiveDownloaded':False})
    return target


def quarantine(app):
    app=Path(app).resolve();paths=[app]+sorted(app.rglob('*'));reader=DarwinXattrReader();rows=[]
    for path in paths:
        require(not path.is_symlink() or path.resolve().is_relative_to(app),'Bundle link escapes own app')
        raw=reader.read_quarantine(path)
        if raw is not None:rows.append({'path':path.relative_to(app).as_posix(),'bytes':len(raw),'sha256':sha(raw)})
    state={'complete':True,'visitedPaths':len(paths),'values':rows}
    return {**state,'sha256':sha(json.dumps(state,sort_keys=True,separators=(',',':')).encode()),'readOnly':True,'attributesModified':False}


IDENTITY_FIELDS=['identifier','version','bundleVersion','infoSha256','executableSha256','inventorySha256','inventoryEntries','quarantineSha256','actualArchitecture',
 'signatureType','signatureVerificationPassed','notarized','hardenedRuntime','teamIdentifier','certificateAuthorities','certificateSha256','codeDirectoryHashFull','entitlementsStdoutSha256','entitlementsStdoutBytes','parsedEntitlements','entitlementsObservation',
 'leafDerSha256','leafSubjectCommonName','leafSubjectOrganizationalUnit','leafSubjectUserId','leafDerByteIdenticalToReference','signerReferenceSha256']
# Assessor display availability is recorded per phase. It is not a payload
# identity field; every present origin must still match the exact same DER CN.

def same_identity(before,after):
    require(all(before[k]==after[k] for k in IDENTITY_FIELDS),'Actual signed mounted/copied/post identity changed')

def certificate_command(prefix,app):
    # Optional codesign option values must be attached with '='. An argv entry
    # containing spaces is kept whole; no shell or default-CWD export is used.
    return ['/usr/bin/codesign','--display','--extract-certificates='+str(prefix),app]

def qualify(app,commands,phase):
    require(phase in ['mounted-before','installed-before','mounted-after','installed-after'],'Explicit identity phase required')
    app=Path(app);require(not app.is_symlink(),'Own app root must not be a symlink');app=app.resolve(strict=True)
    require(app.name=='Open Office Studio.app','Exact Office app required')
    info_path=under(app/'Contents/Info.plist',app);raw=info_path.read_bytes();require(len(raw)<=128*1024,'Bounded Info metadata required');info=plistlib.loads(raw)
    p=pins()['package']
    require(info.get('CFBundleIdentifier')==p['expectedIdentifier'] and info.get('CFBundleShortVersionString')==VERSION and info.get('CFBundleExecutable')==p['expectedExecutable'],'Wrong actual CF app identity/version/executable')
    exe=under(app/'Contents/MacOS'/p['expectedExecutable'],app);require(exe.is_file() and not exe.is_symlink(),'Actual regular main executable required')
    _,ao,ae=commands.run(['/usr/bin/lipo','-archs',exe]);require(ao.strip()==b'arm64' and not ae,'ARM64 only; no Rosetta fallback')
    inv=full_inventory(app,time.monotonic()+max(0,min(180,float(os.environ['OOS_WORK_UNTIL'])-time.time())))
    q=quarantine(app)
    verify,vo,ve=commands.run(['/usr/bin/codesign','--verify','--deep','--strict','--verbose=2',app],check=False,timeout=90)
    display,so,se=commands.run(['/usr/bin/codesign','--display','--verbose=4',app],check=False,timeout=30)
    assess,go,ge=commands.run(['/usr/sbin/spctl','--assess','--type','execute','--verbose=4',app],check=False,timeout=30)
    staple,no,ne=commands.run(['/usr/bin/xcrun','stapler','validate',app],check=False,timeout=30)
    ent,eo,ee=commands.run(['/usr/bin/codesign','--display','--entitlements','-',app],check=False,timeout=30)
    folder=commands.out.parent/'certificates'/phase;folder.mkdir(parents=True,exist_ok=False)
    prefix=folder/'certificate'
    cert,co,ce=commands.run(certificate_command(prefix,app),check=False,timeout=30)
    require(type(cert['exitCode']) is int and cert['exitCode']==0,'Actual public certificate extraction failed')
    files=list(folder.iterdir());require(1<=len(files)<=8 and {f.name for f in files}=={'certificate'+str(i) for i in range(len(files))},'Ambiguous actual certificate chain')
    certificates=[]
    for i in range(len(files)):
        path=folder/('certificate'+str(i));require(path.is_file() and not path.is_symlink() and 0<path.stat().st_size<=128*1024,'Actual bounded regular certificate DER required');certificates.append(digest(path))
    signing=classify(app,info['CFBundleIdentifier'],verify['exitCode'],display['exitCode'],(so+se).decode('utf-8',errors='strict'),assess['exitCode'],(go+ge).decode('utf-8',errors='strict'),staple['exitCode'],ent['exitCode'],eo,ee,certificates,(folder/'certificate0').read_bytes())
    after=full_inventory(app,time.monotonic()+max(0,min(180,float(os.environ['OOS_WORK_UNTIL'])-time.time())))
    require(inv==after,'App changed during read-only signature qualification')
    require(q==quarantine(app),'Quarantine changed during read-only signature qualification')
    state={'identifier':info['CFBundleIdentifier'],'version':info['CFBundleShortVersionString'],'bundleVersion':info.get('CFBundleVersion'),
      'infoSha256':sha(raw),'executableSha256':digest(exe),'inventorySha256':inv['sha256'],'inventoryEntries':len(inv['entries']),
      'quarantine':q,'quarantineSha256':q['sha256'],'actualArchitecture':'arm64',**signing}
    # Original complete path/mode/link/file table is retained for every phase.
    with (commands.out.parent/('Info-'+phase+'.plist')).open('xb') as f:f.write(raw)
    write_json(commands.out.parent/('inventory-'+phase+'.json'),inv)
    write_json(commands.out.parent/('identity-'+phase+'.json'),state)
    return state,exe
