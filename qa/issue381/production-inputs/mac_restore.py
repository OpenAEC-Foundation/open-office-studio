"""Pre-restore clock/source gate + exact cache containment; no downloader/saver."""
import hashlib
import json
import os
import platform
import re
import stat
import subprocess
import sys
import time
from pathlib import Path

KEY = 'kantoorruntime-macOS-ARM64-b2de58664e856e4f8c1aaa5709e40d7fddeb3118f87e49a2563b1249193cd565'
ARCHIVE = 'LibreOffice_26.8.2_MacOS_aarch64.dmg'
SHA = '9f24fe83ab1ed5c95eb3df580119f32932f713e577feeac02bf619fb00749b55'
RESTORE_ACTION = '0057852bfaa89a56745cba8c7296529d2fc39830'
REGISTERED_WORKFLOW = '.github/workflows/issue381-exact-mac-provider.yml'
SOURCE_PATHS = (
    'qa/issue381/production-inputs/mac_restore.py',
    'qa/issue381/production-inputs/mac-restore.workflow.yml',
    'qa/issue381/production-inputs/README.md',
    'qa/issue381/platform-metadata/macos.py',
    'docs/tests/issue381-20261130/next-input-preparation/actions-cache/source-pins.json',
    REGISTERED_WORKFLOW,
)


def require(value, message):
    if not value:
        raise ValueError(message)


def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def validate_clock(request, phase, now):
    start = request['startEpoch']
    require(type(start) is int, 'Absolute start required')
    require(request['restoreDeadlineEpoch'] == start+300, 'Restore clock')
    require(request['metadataDeadlineEpoch'] == start+600 and request['finalDeadlineEpoch'] == start+900, 'Final clock')
    limit = {'prepare':60, 'lookup':90, 'verify':300, 'metadata':360, 'finish':900}[phase]
    require(start <= now <= start+limit, 'Phase deadline; never reset epochs after restore')


def inspect_cache(cache, filename=ARCHIVE, expected=SHA):
    require(not cache.is_symlink() and cache.is_dir(), 'Missing/symlink cache root')
    require(cache.absolute() == cache.resolve(), 'Cache parent containment')
    entries = []
    for p in sorted(cache.rglob('*')):
        mode = p.lstat().st_mode
        require(stat.S_ISREG(mode) and not p.is_symlink() and p.stat().st_nlink == 1, 'Nonregular/linked cache entry')
        require(p.resolve().is_relative_to(cache.resolve()), 'Escaped cache entry')
        entries.append({'path':p.relative_to(cache).as_posix(), 'bytes':p.stat().st_size,
                        'mode':oct(stat.S_IMODE(mode)), 'sha256':sha(p)})
    require(len(entries) == 1 and entries[0]['path'] == filename, 'Unknown/missing cache entry')
    require(entries[0]['sha256'] == expected, 'Complete original archive hash mismatch')
    return entries


def main():
    phase, request_arg = sys.argv[1:]
    request_path = Path(request_arg).resolve()
    request = json.loads(request_path.read_bytes())
    require(request.get('enabled') is True, 'DISABLED: no restore/host allocation')
    require(request['mode'] == 'exact-cache-restore-metadata-only' and request['target']=='darwin-arm64', 'Mode')
    require(request['allocationReference'], 'Allocation')
    require(platform.system()=='Darwin' and platform.machine()=='arm64', 'ARM64 Mac only')
    require(re.fullmatch(r'381-[a-zA-Z0-9-]{16,80}',request['nonce']), 'Nonce syntax')
    require(os.environ.get('OOS_381_METADATA_NONCE') == request['nonce'], 'Nonce')
    validate_clock(request,phase,int(time.time()))
    require(0 <= request['startEpoch']-request['criticalQueueReviewedAtEpoch'] <= 60, 'Fresh queue attestation')
    require(request['archivePath']=='.local/kantoorruntime-cache/'+ARCHIVE and request['archiveSha256']==SHA, 'Fixed archive')
    require(request['sourceWitness']['loCore']=='9dea406ab7695df6325b11b0e19fdca8db4b7276'
            and request['sourceWitness']['productPatch']=='b9233f3c61322cd1f2d27aca49138829c8b7bc9c','Source scope')
    require(re.fullmatch('[0-9a-f]{40}',request['frozenSourceCommit']), 'Frozen commit')
    repo = Path(subprocess.check_output(['git','rev-parse','--show-toplevel'],text=True).strip()).resolve()
    require(set(request['sourceSha256']) == set(SOURCE_PATHS), 'Complete adapter/harness source pins')
    for relative in SOURCE_PATHS:
        expected = request['sourceSha256'][relative]
        require(sha(repo/relative)==expected, 'Current source hash')
        blob = subprocess.check_output(['git','show',request['frozenSourceCommit']+':'+relative])
        require(hashlib.sha256(blob).hexdigest()==expected, 'Frozen Git source hash')
    workflow_sha = os.environ.get('GITHUB_WORKFLOW_SHA','')
    require(re.fullmatch('[0-9a-f]{40}',workflow_sha),'Actual workflow source witness')
    workflow_blob = subprocess.check_output(['git','show',workflow_sha+':'+REGISTERED_WORKFLOW])
    require(hashlib.sha256(workflow_blob).hexdigest()==request['sourceSha256'][REGISTERED_WORKFLOW],'Executed workflow differs from reviewed source')
    for entry in request['sourceWitness']['files']:
        source = (repo/entry['path']).resolve()
        allowed = repo/'docs/tests/issue381-20261130/primary-input-qualification'
        require(source.is_relative_to(allowed) and sha(source)==entry['sha256'],'Qualified LO source sample')
        blob = subprocess.check_output(['git','show',request['frozenSourceCommit']+':'+source.relative_to(repo).as_posix()])
        require(hashlib.sha256(blob).hexdigest()==entry['sha256'],'Frozen source sample')
    out = repo/'.local/issue381'/('restore-'+request['nonce'])
    require(out.parent.absolute()==out.parent.resolve() and out.parent.resolve().is_relative_to(repo),'Own proof containment')
    cache = repo/'.local/kantoorruntime-cache'
    if phase == 'prepare':
        require(not cache.exists() and not cache.is_symlink(), 'Fresh cache destination required; preserve existing cache')
        out.mkdir(parents=True,exist_ok=False)
        (out/'request.json').write_bytes(request_path.read_bytes())
        (out/'pre-restore.json').write_bytes((json.dumps({'startEpoch':request['startEpoch'],
            'checkedAtEpoch':int(time.time()),'requestSha256':sha(request_path),'restoreAction':RESTORE_ACTION,
            'key':KEY,'initialCacheAbsent':True,'sourceCommit':request['frozenSourceCommit']},indent=2)+'\n').encode())
        with open(os.environ['GITHUB_OUTPUT'],'a',encoding='utf-8') as output:
            output.write('enabled=true\n')
            output.write('proof_path='+out.relative_to(repo).as_posix()+'\n')
        return 0
    pre = json.loads((out/'pre-restore.json').read_bytes())
    require(pre['requestSha256']==sha(request_path) and pre['startEpoch']==request['startEpoch'], 'Pre-restore clock/request changed')
    if phase in {'lookup','verify'}:
        require(os.environ.get('CACHE_HIT')=='true', 'Exact cache miss; no fallback')
        require(os.environ.get('CACHE_PRIMARY_KEY')==KEY and os.environ.get('CACHE_MATCHED_KEY')==KEY, 'Case-sensitive exact cache key')
        if phase == 'lookup':
            require(not cache.exists() and not cache.is_symlink(),'Lookup unexpectedly wrote a cache')
            (out/'lookup.json').write_bytes((json.dumps({'requestSha256':sha(request_path),
                'checkedAtEpoch':int(time.time()),'matchedKey':KEY,'lookupOnly':True},indent=2)+'\n').encode())
            return 0
        lookup = json.loads((out/'lookup.json').read_bytes())
        require(lookup['requestSha256']==sha(request_path) and lookup['matchedKey']==KEY
                and lookup['checkedAtEpoch'] <= request['startEpoch']+90, 'Exact pre-download lookup missing')
        entries = inspect_cache(cache)
        (out/'cache-inventory.json').write_bytes((json.dumps(entries,indent=2)+'\n').encode())
        (out/'gate.json').write_bytes((json.dumps({'requestSha256':sha(request_path),
            'originalArchiveSha256':SHA,'key':KEY,'verifiedAtEpoch':int(time.time()),
            'cacheObjectIdentity':'API candidate11046609433; restored ID/version not exposed by action',
            'metadataOnly':True},indent=2)+'\n').encode())
        return 0
    if phase == 'metadata':
        gate = json.loads((out/'gate.json').read_bytes())
        require(gate['requestSha256']==sha(request_path) and gate['originalArchiveSha256']==SHA,'Verified cache gate')
        require(inspect_cache(cache)==json.loads((out/'cache-inventory.json').read_bytes()), 'Cache changed before metadata')
        # Intentional new startwindow policy: PREPARE<=+60, VERIFY<=+300,
        # METADATA<=+360 on the SAME start. Old gate.py is not called/reset.
        result = subprocess.run([sys.executable,str(repo/'qa/issue381/platform-metadata/macos.py'),
                                 str(request_path),str(out)],cwd=repo,
                                timeout=max(1,request['startEpoch']+750-int(time.time())))
        return result.returncode
    require(phase == 'finish','Unknown phase')
    archive = cache/ARCHIVE
    verified = (out/'gate.json').is_file()
    unchanged = False
    if verified:
        try:
            unchanged = inspect_cache(cache)==json.loads((out/'cache-inventory.json').read_bytes())
        except Exception:
            unchanged = False
    finish = {'finishedAtEpoch':int(time.time()),'startEpoch':pre['startEpoch'],
              'deadlineEpoch':request['finalDeadlineEpoch'],'clockReset':False,
              'archivePresent':archive.is_file(),'archiveSha256':SHA if unchanged else None,
              'verifiedArchiveAndInventoryUnchanged':unchanged if verified else None,
              'metadataReportExists':(out/'report.json').is_file(),
              'limitations':'No cache-ID/content/ABI/native pass inferred from restore outputs; inspect original report/cleanup.'}
    (out/'finish.json').write_bytes((json.dumps(finish,indent=2)+'\n').encode())
    return 2 if verified and not unchanged else 0


if __name__ == '__main__':
    sys.exit(main())
