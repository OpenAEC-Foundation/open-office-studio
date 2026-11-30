"""Read cached LO DMG / selected Mach-O metadata only. Called by gate.py."""
import hashlib
import json
import os
import plistlib
import re
import shutil
import stat
import subprocess
import sys
import time
from pathlib import Path

if not __debug__:
    raise RuntimeError('Optimized Python disables required metadata/ownership checks')


def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def owned_mount(images, mount, archive):
    owned = [image for image in images if any(entity.get('mount-point') == str(mount)
             for entity in image.get('system-entities', []))]
    if owned:
        assert len(owned) == 1, 'ambiguous mount ownership'
        assert Path(owned[0]['image-path']).resolve() == archive.resolve(), 'mount ownership mismatch'
    return bool(owned)


def main():
    request_path, out = map(Path, sys.argv[1:])
    request = json.loads(request_path.read_text())
    assert request['enabled'] is True and request['target'] == 'darwin-arm64'
    assert os.environ.get('OOS_381_METADATA_NONCE') == request['nonce']
    assert json.loads((out/'gate.json').read_text())['requestSha256'] == sha(request_path)
    archive = Path(request['archivePath'])
    assert archive.is_file() and sha(archive) == request['archiveSha256']
    report = {'scope': 'READ_ONLY_METADATA_NOT_ABI_OR_NATIVE_ACCEPTANCE', 'commands': [],
              'components': [], 'sourceFiles': [], 'gaps': [], 'cleanup': {}}
    mount = out/'mount'
    assert not mount.exists()
    mount.mkdir()
    attach_attempted = False

    def command(label, args, cleanup=False, allowed=(0,)):
        deadline = request['finalDeadlineEpoch']-180 if cleanup else request['metadataDeadlineEpoch']-60
        timeout = min(60, deadline-int(time.time()))
        assert timeout > 0, 'metadata/cleanup deadline'
        result = subprocess.run(args, capture_output=True, timeout=timeout, check=False)
        (out/(label+'.stdout')).write_bytes(result.stdout)
        (out/(label+'.stderr')).write_bytes(result.stderr)
        report['commands'].append({'label': label, 'argv': args, 'returncode': result.returncode,
                                   'stdoutSha256': hashlib.sha256(result.stdout).hexdigest(),
                                   'stderrSha256': hashlib.sha256(result.stderr).hexdigest()})
        assert result.returncode in allowed, f'{label}: metadata command failed'
        return result.stdout

    def record(path):
        return {'path': str(path), 'resolvedPath': str(path.resolve()),
                'bytes': path.stat().st_size, 'mode': oct(stat.S_IMODE(path.lstat().st_mode)),
                'sha256': sha(path), 'symlink': os.readlink(path) if path.is_symlink() else None}

    try:
        # No cache miss can reach xcrun, hdiutil, downloader or software installer.
        command('xcode-select', ['/usr/bin/xcode-select', '-p'])
        command('xcode-version', ['/usr/bin/xcodebuild', '-version'])
        for tool in ['clang++', 'ld', 'otool', 'nm', 'lipo']:
            path = Path(command('find-'+tool.replace('+', 'p'), ['/usr/bin/xcrun', '--find', tool]).decode().strip())
            assert path.is_file()
            report.setdefault('toolchainFiles', []).append(record(path))
        sdk = Path(command('sdk-path', ['/usr/bin/xcrun', '--show-sdk-path']).decode().strip())
        command('sdk-version', ['/usr/bin/xcrun', '--show-sdk-version'])
        command('clang-version', ['/usr/bin/xcrun', 'clang++', '--version'])
        settings = sdk/'SDKSettings.json'
        if settings.is_file():
            report['sdkSettings'] = record(settings)
            shutil.copyfile(settings, out/'SDKSettings.json')
        else:
            report['gaps'].append('SDKSettings.json absent; SDK identity incomplete')
        for entry in request['sourceWitness']['files']:
            path = Path(entry['path'])
            assert path.is_file() and sha(path) == entry['sha256']
            assert path.stat().st_size <= 2*1024**2 and len(report['sourceFiles']) < 8
            sample = out/f'source-{len(report["sourceFiles"])}.bin'
            shutil.copyfile(path, sample)
            assert sha(sample) == entry['sha256']
            report['sourceFiles'].append({**record(path), 'upstreamPath': entry['upstreamPath'],
                                          'retainedSample': sample.name})
        if not request['sourceWitness']['files']:
            report['gaps'].append('Pinned LO Mac wrapper/install-name source bytes not supplied')
        attach_attempted = True
        data = command('attach', ['/usr/bin/hdiutil', 'attach', '-readonly', '-nobrowse', '-noautoopen',
                                  '-mountpoint', str(mount), '-plist', str(archive)])
        entities = plistlib.loads(data)['system-entities']
        assert any(e.get('mount-point') == str(mount) for e in entities)
        app = mount/'LibreOffice.app'
        assert app.is_dir() and app.resolve().is_relative_to(mount.resolve())
        command('app-signature', ['/usr/bin/codesign', '--display', '--verbose=4', str(app)])
        candidates = sorted(p for p in app.rglob('*') if re.fullmatch(r'lib(?:wps|revenge)[^/]*\.dylib', p.name))
        assert candidates and any(p.name.startswith('libwps') for p in candidates)
        assert any(p.name.startswith('librevenge') for p in candidates)
        assert sum(p.stat().st_size for p in candidates) <= 64*1024**2, 'selected sample size exceeded'
        for n, path in enumerate(candidates):
            assert path.resolve().is_relative_to(app.resolve()), 'component symlink escaped original app'
            assert path.is_file() and path.stat().st_size <= 32*1024**2
            entry = record(path)
            entry['appRelativePath'] = path.relative_to(app).as_posix()
            report['components'].append(entry)
            selected = out/'selected'/path.relative_to(app)
            selected.parent.mkdir(parents=True, exist_ok=True)
            # Materialized copies are expressly metadata samples, never runtime inputs.
            shutil.copyfile(path, selected)
            assert sha(selected) == entry['sha256']
            for label, args in [('archs', ['/usr/bin/lipo', '-archs', str(path)]),
                                ('dependencies', ['/usr/bin/otool', '-L', str(path)]),
                                ('install-name', ['/usr/bin/otool', '-D', str(path)]),
                                ('load-commands', ['/usr/bin/otool', '-l', str(path)]),
                                ('exports', ['/usr/bin/nm', '-gU', str(path)]),
                                ('signature', ['/usr/bin/codesign', '--display', '--verbose=4', str(path)])]:
                # A dylib without a signature is an explicit observation, not an app pass.
                command(f'component-{n}-{label}', args, allowed=(0, 1) if label == 'signature' else (0,))
        report['status'] = 'METADATA_WITH_GAPS' if report['gaps'] else 'METADATA_COLLECTED'
    except Exception as error:
        report['status'] = 'INPUT_OR_METADATA_FAILURE'
        report['error'] = f'{type(error).__name__}: {error}'
    finally:
        if attach_attempted:
            try:
                # Detach only our unique mountpoint. Never force or guess a disk ID.
                before = plistlib.loads(command('mounts-before-cleanup', ['/usr/bin/hdiutil', 'info', '-plist'], cleanup=True))
                if owned_mount(before.get('images', []), mount, archive):
                    command('detach', ['/usr/bin/hdiutil', 'detach', str(mount)], cleanup=True)
                after = plistlib.loads(command('mounts-after-cleanup', ['/usr/bin/hdiutil', 'info', '-plist'], cleanup=True))
                report['cleanup']['ownedMountAbsent'] = not any(entity.get('mount-point') == str(mount)
                    for image in after.get('images', []) for entity in image.get('system-entities', []))
                assert report['cleanup']['ownedMountAbsent']
            except Exception as error:
                report['cleanup']['error'] = f'{type(error).__name__}: {error}'
                report['status'] = 'CLEANUP_UNCONFIRMED'
        else:
            report['cleanup']['attachNeverAttempted'] = True
        report['originalArchiveUnchanged'] = archive.is_file() and sha(archive) == request['archiveSha256']
        if not report['originalArchiveUnchanged']:
            report['status'] = 'ORIGINAL_ARCHIVE_CHANGED'
        (out/'report.json').write_text(json.dumps(report, indent=2)+'\n')
    return 0 if report['status'] == 'METADATA_COLLECTED' else 2


if __name__ == '__main__':
    sys.exit(main())
