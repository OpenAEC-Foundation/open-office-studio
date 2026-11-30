"""Fail-closed entry point for a separately allocated metadata-only host.

Disabled requests stop before output creation, cache inspection or subprocesses.
There is deliberately no workflow, downloader, compiler or application launcher.
"""
import hashlib
import importlib.util
import json
import os
import platform
import re
import subprocess
import sys
import time
from pathlib import Path

if not __debug__:
    raise RuntimeError('Optimized Python disables required request checks')

HERE = Path(__file__).resolve().parent
SOURCE_FILES = ('gate.py', 'windows.ps1', 'macos.py', 'pe_reader.py', 'README.md')
ARCHIVES = {
    'win32-x64': 'ff4b911403b67ee9e6249f820f9782c44bb32c94fdaa45b0da53a8e419e5307a',
    'darwin-arm64': '9f24fe83ab1ed5c95eb3df580119f32932f713e577feeac02bf619fb00749b55',
}


def sha(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def validate(request, now, system, machine, nonce):
    if request.get('enabled') is not True:
        raise ValueError('DISABLED: no host operation is allocated')
    assert request['schemaVersion'] == 1 and request['mode'] == 'metadata-only'
    target = request['target']
    assert target in ARCHIVES
    assert (system, machine.lower()) in ({('Windows', 'amd64'), ('Windows', 'x86_64')}
                                          if target == 'win32-x64' else {('Darwin', 'arm64')})
    assert re.fullmatch(r'381-[a-zA-Z0-9-]{16,80}', request['nonce'])
    assert nonce == request['nonce']
    assert request['allocationReference'] and request['criticalQueueReviewedAtEpoch']
    start = request['startEpoch']
    assert type(start) is int and start <= now <= start+120
    assert 0 <= start-request['criticalQueueReviewedAtEpoch'] <= 60
    assert request['metadataDeadlineEpoch'] == start+600
    assert request['finalDeadlineEpoch'] == start+900
    assert request['archiveSha256'] == ARCHIVES[target]
    assert re.fullmatch('[0-9a-f]{40}', request['frozenHarnessCommit'])
    assert set(request['sourceSha256']) == set(SOURCE_FILES)
    assert all(re.fullmatch('[0-9a-f]{64}', x) for x in request['sourceSha256'].values())
    assert request['sourceWitness']['loCore'] == '9dea406ab7695df6325b11b0e19fdca8db4b7276'
    assert request['sourceWitness']['productPatch'] == 'b9233f3c61322cd1f2d27aca49138829c8b7bc9c'


def main():
    request_path = Path(sys.argv[1]).resolve()
    request = json.loads(request_path.read_text(encoding='utf-8'))
    validate(request, int(time.time()), platform.system(), platform.machine(),
             os.environ.get('OOS_381_METADATA_NONCE'))
    # Frozen commit is the source snapshot before the separately marked request.
    repo = Path(subprocess.check_output(['git', 'rev-parse', '--show-toplevel'], text=True).strip())
    for name in SOURCE_FILES:
        path = HERE/name
        expected = request['sourceSha256'][name]
        assert sha(path) == expected
        blob = subprocess.check_output(['git', 'show', request['frozenHarnessCommit']+':'+path.relative_to(repo).as_posix()])
        assert hashlib.sha256(blob).hexdigest() == expected
    archive = Path(request['archivePath'])
    assert archive.is_file(), 'CACHE_MISS: stop before download/toolchain/mount/extraction'
    assert sha(archive) == request['archiveSha256'], 'Original complete archive hash mismatch'
    out = repo/'.local/issue381'/('metadata-'+request['nonce']+'-'+request['target'])
    out.mkdir(parents=True, exist_ok=False)
    (out/'request.json').write_bytes(request_path.read_bytes())
    gate = {'status': 'GATE_PASSED_METADATA_ONLY', 'requestSha256': sha(request_path),
            'originalArchiveSha256': sha(archive), 'frozenHarnessCommit': request['frozenHarnessCommit'],
            'host': [platform.system(), platform.machine()], 'startedAtEpoch': int(time.time()),
            'limits': 'No compile, link, signing, converter, app start or production acceptance.'}
    (out/'gate.json').write_text(json.dumps(gate, indent=2)+'\n', encoding='utf-8')
    command = (['pwsh', '-NoProfile', '-File', str(HERE/'windows.ps1')]
               if request['target'] == 'win32-x64' else [sys.executable, str(HERE/'macos.py')])
    command += [str(request_path), str(out)]
    try:
        # Child metadata stops at +540s, leaving room for bounded own-mount cleanup.
        remaining = request['finalDeadlineEpoch']-150-int(time.time())
        assert remaining > 0
        result = subprocess.run(command, timeout=remaining, check=False)
        if request['target'] == 'win32-x64':
            spec = importlib.util.spec_from_file_location('issue381_pe_reader', HERE/'pe_reader.py')
            reader = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(reader)
            candidates = sorted(out.glob('msi-*.dll/**/wps.dll')) + sorted(out.glob('msi-*.dll/**/revenge.dll'))
            if candidates or result.returncode == 0:
                assert len(candidates) == 2
                (out/'selected-pe.json').write_text(json.dumps([reader.pe_inventory(p) for p in candidates], indent=2)+'\n')
        status = 'METADATA_COLLECTED_NOT_ACCEPTANCE' if result.returncode == 0 else 'INPUT_OR_METADATA_FAILURE'
        code = result.returncode
    except Exception as error:
        status, code = 'METADATA_WRAPPER_FAILURE', 2
        (out/'wrapper-error.txt').write_text(f'{type(error).__name__}: {error}\n')
    finally:
        # Child owns mount cleanup. A timeout never authorizes detach by guessed disk ID.
        finish = {'status': locals().get('status', 'METADATA_LAUNCH_FAILURE'),
                  'finishedAtEpoch': int(time.time()), 'finalDeadlineEpoch': request['finalDeadlineEpoch'],
                  'originalArchiveUnchanged': sha(archive) == request['archiveSha256'],
                  'remainingUploadCleanupSeconds': request['finalDeadlineEpoch']-int(time.time())}
        (out/'finish.json').write_text(json.dumps(finish, indent=2)+'\n', encoding='utf-8')
    assert finish['originalArchiveUnchanged']
    return code


if __name__ == '__main__':
    sys.exit(main())
