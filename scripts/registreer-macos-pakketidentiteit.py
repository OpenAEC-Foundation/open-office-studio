"""Record the existing macOS producer bundle; never sign, modify or launch it."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import platform
import plistlib
import re
import stat
import subprocess
import sys
import time

APP = Path('src-tauri/target/release/bundle/macos/Open Office Studio.app')
REPORT = Path('.local/pakketcontrole-macOS-signature.json')
LIMIT_SECONDS = 300


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def stream(raw):
    raw = raw or b''
    return {'bytes': len(raw), 'sha256': sha(raw),
            'base64': base64.b64encode(raw).decode('ascii'),
            'utf8': raw.decode('utf-8', errors='replace')}


def command(args, deadline, maximum, runner=subprocess.run):
    started = time.monotonic()
    remaining = deadline - started
    record = {'argv': [str(a) for a in args], 'exitCode': None, 'timedOut': False}
    if remaining <= 0:
        record.update(timedOut=True, error='Witness absolute deadline exhausted', stdout=stream(b''), stderr=stream(b''))
        return record
    try:
        result = runner(record['argv'], capture_output=True, timeout=min(maximum, remaining), check=False)
        record.update(exitCode=result.returncode, stdout=stream(result.stdout), stderr=stream(result.stderr))
    except subprocess.TimeoutExpired as error:
        record.update(timedOut=True, error=str(error), stdout=stream(error.output), stderr=stream(error.stderr))
    except OSError as error:
        record.update(error=str(error), stdout=stream(b''), stderr=stream(b''))
    record['durationSeconds'] = time.monotonic() - started
    return record


def inventory(app, deadline):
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


def fixed_app(workspace, requested):
    workspace = workspace.resolve(strict=True)
    expected = workspace / APP
    candidate = requested if requested.is_absolute() else workspace / requested
    if candidate != expected or candidate.is_symlink():
        raise ValueError('Only the explicit existing Desktop Suite app path is allowed')
    resolved = candidate.resolve(strict=True)
    if not resolved.is_relative_to(workspace):
        raise ValueError('Built app escapes the workspace')
    return resolved


def collect(app, expected, runner=subprocess.run, limit=LIMIT_SECONDS):
    deadline = time.monotonic() + min(limit, LIMIT_SECONDS)
    report = {'schemaVersion': 1, 'kind': 'MACOS_PRODUCER_BUNDLE_IDENTITY_WITNESS',
              'app': str(app), 'collectionComplete': False, 'errors': [],
              'nativeFunctionalAcceptance': False, 'releaseSignatureAcceptance': False,
              'signatureClassification': 'NOT_CLASSIFIED_RAW_COMMAND_RESULTS_ONLY',
              'appWriteOrLaunchRequested': False,
              'inventoryLimits': 'Paths, modes, symlink targets and all regular bytes; extended attributes not collected',
              'host': {'system': platform.system(), 'release': platform.release(), 'machine': platform.machine()},
              'expected': expected, 'commands': {}}
    try:
        before = inventory(app, deadline)
        report['inventory'] = before
        info_path = app / 'Contents/Info.plist'
        if not info_path.resolve(strict=True).is_relative_to(app):
            raise ValueError('Info.plist escapes app')
        raw = info_path.read_bytes()
        info = plistlib.loads(raw)
        report['infoPlist'] = {'bytes': len(raw), 'sha256': sha(raw), 'rawBase64': base64.b64encode(raw).decode('ascii'),
                               'identifier': info.get('CFBundleIdentifier'), 'version': info.get('CFBundleShortVersionString'),
                               'bundleVersion': info.get('CFBundleVersion'), 'executable': info.get('CFBundleExecutable')}
        executable_name = info.get('CFBundleExecutable')
        if not isinstance(executable_name, str) or not executable_name or Path(executable_name).name != executable_name or executable_name in ('.', '..'):
            raise ValueError('Unsafe/missing Info.plist executable basename')
        executable = app / 'Contents/MacOS' / executable_name
        if not executable.resolve(strict=True).is_relative_to(app) or not executable.is_file():
            raise ValueError('Main executable escapes or is absent')
        # Its regular bytes are already streamed/hash-bound by the complete inventory.
        main = next(row for row in before['entries'] if row['path'] == executable.relative_to(app).as_posix())
        if main['kind'] != 'file':
            raise ValueError('Main executable must be a regular bundle file')
        with executable.open('rb') as binary:
            magic = binary.read(4).hex()
        report['mainMachO'] = {'path': executable.relative_to(app).as_posix(), 'bytes': main['bytes'],
                               'sha256': main['sha256'], 'magicHex': magic,
                               'recognizedMachOMagic': magic in ('feedface', 'cefaedfe', 'feedfacf', 'cffaedfe', 'cafebabe', 'bebafeca', 'cafebabf', 'bfbafeca')}
        report['identityMatchesExpected'] = all(report['infoPlist'][key] == expected[key] for key in ('identifier', 'version', 'executable'))
        for name, args, timeout in [
            ('lipo', ['/usr/bin/lipo', '-archs', executable], 20),
            ('codesignVerify', ['/usr/bin/codesign', '--verify', '--deep', '--strict', '--verbose=2', app], 90),
            ('codesignDisplay', ['/usr/bin/codesign', '--display', '--verbose=4', app], 30),
        ]:
            report['commands'][name] = command(args, deadline, timeout, runner)
        display = report['commands']['codesignDisplay']
        detail = display['stdout']['utf8'] + '\n' + display['stderr']['utf8']
        report['displayFields'] = {'CDHash': re.findall(r'^CDHash=(.*)$', detail, re.MULTILINE),
                                    'CDHashFull': re.findall(r'^CDHashFull=(.*)$', detail, re.MULTILINE),
                                    'flags': re.findall(r'\bflags=(\S+)', detail),
                                    'Identifier': re.findall(r'^Identifier=(.*)$', detail, re.MULTILINE),
                                    'TeamIdentifier': re.findall(r'^TeamIdentifier=(.*)$', detail, re.MULTILINE)}
        after = inventory(app, deadline)
        report['inventoryAfterSha256'] = after['sha256']
        report['bundleEntriesUnchanged'] = before == after
        if before != after:
            report['inventoryAfter'] = after
            report['errors'].append('Bundle bytes/path/mode/link inventory changed during read-only witness')
        for name, result in report['commands'].items():
            if result['timedOut'] or result.get('error') or result['exitCode'] is None:
                report['errors'].append('Command collection incomplete: ' + name)
        # A nonzero codesign/lipo exit is factual DATA. It is not reclassified,
        # tolerated as a valid signature or used to authorize a native launch.
        report['collectionComplete'] = not report['errors']
    except Exception as error:
        report['errors'].append(type(error).__name__ + ': ' + str(error))
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--app', type=Path, required=True)
    parser.add_argument('--rapport', type=Path, required=True)
    args = parser.parse_args()
    # Only the separate producer report may be written, never the app bundle.
    if args.rapport != REPORT or args.rapport.parent.is_symlink() or args.rapport.is_symlink():
        parser.error('Report must be the separate .local/pakketcontrole-macOS-signature.json file')
    report = {'collectionComplete': False, 'errors': [], 'nativeFunctionalAcceptance': False,
              'releaseSignatureAcceptance': False, 'appWriteOrLaunchRequested': False}
    try:
        if sys.platform != 'darwin':
            raise RuntimeError('Read-only witness requires the macOS producer runner')
        workspace = Path.cwd().resolve(strict=True)
        app = fixed_app(workspace, args.app)
        cfg_bytes = (workspace / 'src-tauri/tauri.conf.json').read_bytes()
        cfg = json.loads(cfg_bytes)
        report = collect(app, {'identifier': cfg['identifier'], 'version': cfg['version'], 'executable': 'open-office-studio'})
        report['scriptSha256'] = sha(Path(__file__).read_bytes())
        report['configSha256'] = sha(cfg_bytes)
        report['producer'] = {key: os.environ.get(key) for key in ('GITHUB_SHA', 'GITHUB_RUN_ID', 'GITHUB_RUN_ATTEMPT', 'GITHUB_JOB', 'RUNNER_OS', 'RUNNER_ARCH')}
        deadline = time.monotonic() + 5
        report['sourceHead'] = command(['/usr/bin/git', 'rev-parse', 'HEAD'], deadline, 5)
        report['sourceTree'] = command(['/usr/bin/git', 'rev-parse', 'HEAD^{tree}'], deadline, 5)
        for name in ('sourceHead', 'sourceTree'):
            result = report[name]
            if result['exitCode'] != 0 or result['timedOut'] or result.get('error'):
                report['errors'].append('Source identity collection incomplete: ' + name)
        report['collectionComplete'] = report['collectionComplete'] and not report['errors']
    except Exception as error:
        report['errors'].append(type(error).__name__ + ': ' + str(error))
        report['collectionComplete'] = False
    args.rapport.parent.mkdir(parents=True, exist_ok=True)
    args.rapport.write_text(json.dumps(report, ensure_ascii=True, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({'report': str(args.rapport), 'collectionComplete': report['collectionComplete'],
                      'errors': report['errors'], 'codesignVerifyExit': report.get('commands', {}).get('codesignVerify', {}).get('exitCode'),
                      'signatureOrNativeAcceptance': False}))
    return 0 if report['collectionComplete'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
