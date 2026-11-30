"""Read-only validation of the exact C3 producer's raw identity witness.

This module never downloads, extracts, launches, signs or accepts a signature.
Actual raw member pins must be supplied by the independently sealed package.
"""
import base64,json,plistlib,re,os,stat,time,hashlib
from pathlib import Path,PurePosixPath
from contract import APP,TREE,require,sha


def stream(value):
    require(isinstance(value,dict),'Missing raw producer stream')
    try:raw=base64.b64decode(value['base64'],validate=True)
    except (ValueError,KeyError,TypeError) as error:raise ValueError('Malformed producer stream') from error
    require(type(value.get('bytes')) is int and len(raw)==value['bytes'] and sha(raw)==value.get('sha256'),'Producer stream byte/hash mismatch')
    require(raw.decode('utf-8',errors='replace')==value.get('utf8'),'Producer stream text differs from raw bytes')
    return raw


def command(value,argv,exit_code):
    require(isinstance(value,dict) and value.get('argv')==argv,'Wrong producer command identity')
    require(type(value.get('exitCode')) is int and value['exitCode']==exit_code and value.get('timedOut') is False and not value.get('error'),'Incomplete/unexpected producer command result')
    return stream(value.get('stdout')),stream(value.get('stderr'))


def inventory(value):
    require(isinstance(value,dict) and value.get('schema')=='full-app-root-path-mode-link-file-sha256-v1','Wrong full producer inventory schema')
    rows=value.get('entries');require(isinstance(rows,list) and 1<=len(rows)<=100000,'Bounded complete producer inventory required')
    seen=set()
    for i,row in enumerate(rows):
        name=row.get('path');require(isinstance(name,str),'Missing inventory path')
        path=PurePosixPath(name)
        require((i==0 and name=='.' and row.get('kind')=='directory') or (i>0 and name!='.' and not path.is_absolute() and '..' not in path.parts and '\\' not in name and path.as_posix()==name),'Unsafe or missing inventory root/path')
        require(name not in seen,'Duplicate producer inventory path');seen.add(name)
        require(type(row.get('mode')) is int and 0<=row['mode']<=0o7777,'Missing full inventory mode')
        kind=row.get('kind')
        if kind=='file':
            require(set(row)=={'path','mode','kind','bytes','sha256'} and type(row['bytes']) is int and row['bytes']>=0 and re.fullmatch('[a-f0-9]{64}',row['sha256']) is not None,'Malformed producer file row')
        elif kind=='directory':require(set(row)=={'path','mode','kind'},'Malformed producer directory row')
        elif kind=='symlink':require(set(row)=={'path','mode','kind','target'} and isinstance(row['target'],str) and '\x00' not in row['target'],'Malformed producer link row')
        else:raise ValueError('Unsupported producer inventory entry')
    canonical=json.dumps(rows,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()
    require(sha(canonical)==value.get('sha256'),'Producer full inventory hash mismatch')
    return rows


def decode(raw,package):
    pin=package.get('producerWitness')
    require(isinstance(pin,dict) and type(pin.get('bytes')) is int and pin['bytes']==len(raw) and pin.get('sha256')==sha(raw),'Original authenticated C3 witness member required')
    require(all(isinstance(pin.get(k),str) and re.fullmatch('[a-f0-9]{64}',pin[k]) for k in ['sha256','scriptSha256','configSha256','inventorySha256','mainMachOSha256']),'Complete frozen C3 witness hashes required')
    value=json.loads(raw)
    require(type(value.get('schemaVersion')) is int and value['schemaVersion']==1 and value.get('kind')=='MACOS_PRODUCER_BUNDLE_IDENTITY_WITNESS','Wrong producer witness type')
    require(value.get('collectionComplete') is True and value.get('errors')==[] and value.get('bundleEntriesUnchanged') is True and value.get('identityMatchesExpected') is True,'Incomplete or changed producer witness')
    require(all(value.get(k) is False for k in ['nativeFunctionalAcceptance','releaseSignatureAcceptance','appWriteOrLaunchRequested']),'Metadata must not claim launch/signature acceptance')
    require(value.get('signatureClassification')=='NOT_CLASSIFIED_RAW_COMMAND_RESULTS_ONLY','No producer signature acceptance')
    require(value.get('scriptSha256')==pin.get('scriptSha256') and value.get('configSha256')==pin.get('configSha256'),'Producer script/config source differs')
    require(value.get('producer')=={'GITHUB_SHA':APP,'GITHUB_RUN_ID':str(package['runId']),'GITHUB_RUN_ATTEMPT':'1','GITHUB_JOB':'desktop','RUNNER_OS':'macOS','RUNNER_ARCH':'ARM64'},'Wrong producer source/run/attempt/host')
    for name,argv,text in [('sourceHead',['/usr/bin/git','rev-parse','HEAD'],APP),('sourceTree',['/usr/bin/git','rev-parse','HEAD^{tree}'],TREE)]:
        out,err=command(value.get(name),argv,0);require(out==text.encode()+b'\n' and not err,'Wrong actual source/tree bytes')
    info=value.get('infoPlist',{});main=value.get('mainMachO',{})
    require(value.get('expected')=={'identifier':'org.openaec.office-studio','version':'2026.48.2','executable':'open-office-studio'},'Wrong configured app identity')
    require(all(info.get(k)==v for k,v in value['expected'].items()),'Wrong actual producer CF identity')
    try:info_raw=base64.b64decode(info['rawBase64'],validate=True)
    except (ValueError,KeyError,TypeError) as error:raise ValueError('Malformed original Info bytes') from error
    require(len(info_raw)==info.get('bytes') and sha(info_raw)==info.get('sha256')==package.get('infoPlistSha256'),'Original Info byte hash differs')
    actual_info=plistlib.loads(info_raw)
    require(actual_info.get('CFBundleIdentifier')==info['identifier'] and actual_info.get('CFBundleShortVersionString')==info['version'] and actual_info.get('CFBundleExecutable')==info['executable'],'Raw Info identity differs from report fields')
    rows=inventory(value.get('inventory'));require(value['inventory']['sha256']==value.get('inventoryAfterSha256')==pin.get('inventorySha256'),'Producer inventory before/after/frozen join differs')
    by_path={r['path']:r for r in rows}
    info_row=by_path.get('Contents/Info.plist',{})
    require(info_row.get('kind')=='file' and type(info.get('bytes')) is int and info_row.get('bytes')==info['bytes']==len(info_raw) and info_row.get('sha256')==info['sha256'],'Info bytes/hash are not in full producer inventory')
    require(main.get('path')=='Contents/MacOS/open-office-studio' and main.get('recognizedMachOMagic') is True and main.get('sha256')==pin.get('mainMachOSha256'),'Wrong producer whole MachO')
    require(by_path.get(main['path'],{}).get('sha256')==main['sha256'] and by_path[main['path']].get('bytes')==main.get('bytes'),'Whole MachO differs from full inventory')
    return value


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
