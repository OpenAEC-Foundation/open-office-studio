"""Synthetic bundles only: no Apple tools, signing or application execution."""
import base64
import importlib.util
from pathlib import Path
import plistlib
import subprocess
import tempfile
import time
import unittest

SPEC = importlib.util.spec_from_file_location(
    'mac_witness', Path(__file__).resolve().parents[1] / 'scripts/registreer-macos-pakketidentiteit.py')
W = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(W)
EXPECTED = {'identifier': 'org.openaec.office-studio', 'version': '2026.48.2', 'executable': 'open-office-studio'}


class WitnessTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.workspace = Path(self.temp.name).resolve()
        self.app = self.workspace / W.APP
        (self.app / 'Contents/MacOS').mkdir(parents=True)
        self.binary = self.app / 'Contents/MacOS/open-office-studio'
        # A fake magic and bytes, deliberately not an executable program.
        self.binary.write_bytes(bytes.fromhex('cffaedfe') + b'synthetic-only')
        self.plist = self.app / 'Contents/Info.plist'
        self.plist.write_bytes(plistlib.dumps({
            'CFBundleIdentifier': EXPECTED['identifier'],
            'CFBundleShortVersionString': EXPECTED['version'],
            'CFBundleVersion': '482', 'CFBundleExecutable': EXPECTED['executable'],
            'UnprojectedField': ['retained', b'raw'],
        }))
        (self.app / 'outside-Contents').write_bytes(b'full-root-inventory')
        self.calls = []

    def runner(self, args, **kwargs):
        self.calls.append((args, kwargs))
        if args[0].endswith('lipo'):
            return subprocess.CompletedProcess(args, 0, b'arm64\n', b'')
        if '--verify' in args:
            return subprocess.CompletedProcess(args, 1, b'', b'code object is not signed at all\n\xff')
        return subprocess.CompletedProcess(args, 0, b'',
            b'Identifier=synthetic\nCodeDirectory v=20400 flags=0x2(adhoc) hashes=3\nCDHash=abc123\nCDHashFull=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef\nTeamIdentifier=not-set\n')

    def test_signature_failure_is_lossless_data_not_signature_acceptance(self):
        before = W.inventory(self.app, time.monotonic() + 10)
        report = W.collect(self.app, EXPECTED, self.runner)
        self.assertTrue(report['collectionComplete'])
        self.assertFalse(report['nativeFunctionalAcceptance'])
        self.assertFalse(report['releaseSignatureAcceptance'])
        self.assertEqual(report['signatureClassification'], 'NOT_CLASSIFIED_RAW_COMMAND_RESULTS_ONLY')
        verify = report['commands']['codesignVerify']
        self.assertEqual(verify['exitCode'], 1)
        raw = base64.b64decode(verify['stderr']['base64'])
        self.assertEqual(raw, b'code object is not signed at all\n\xff')
        self.assertEqual(verify['stderr']['sha256'], W.sha(raw))
        self.assertEqual(report['displayFields']['flags'], ['0x2(adhoc)'])
        self.assertEqual(report['displayFields']['CDHash'], ['abc123'])
        self.assertEqual(report['displayFields']['CDHashFull'], ['0123456789abcdef' * 4])
        self.assertEqual(report['inventory'], before)
        self.assertTrue(report['bundleEntriesUnchanged'])
        self.assertEqual(W.inventory(self.app, time.monotonic() + 10), before)
        self.assertEqual([row['path'] for row in before['entries']].count('outside-Contents'), 1)
        self.assertEqual(report['mainMachO']['sha256'], W.sha(self.binary.read_bytes()))
        self.assertEqual(base64.b64decode(report['infoPlist']['rawBase64']), self.plist.read_bytes())
        self.assertTrue(report['identityMatchesExpected'])

    def test_only_three_read_only_commands_and_bounded_timeouts(self):
        W.collect(self.app, EXPECTED, self.runner, limit=5)
        self.assertEqual(len(self.calls), 3)
        self.assertEqual(self.calls[0][0][:2], ['/usr/bin/lipo', '-archs'])
        self.assertEqual(self.calls[1][0], ['/usr/bin/codesign', '--verify', '--deep', '--strict', '--verbose=2', str(self.app)])
        self.assertEqual(self.calls[2][0], ['/usr/bin/codesign', '--display', '--verbose=4', str(self.app)])
        for _, kwargs in self.calls:
            self.assertGreater(kwargs['timeout'], 0)
            self.assertLessEqual(kwargs['timeout'], 5)
            self.assertEqual(kwargs, {'capture_output': True, 'timeout': kwargs['timeout'], 'check': False})

    def test_unsigned_display_failure_is_not_relabelled_as_adhoc(self):
        def unsigned(args, **kwargs):
            return subprocess.CompletedProcess(args, 1, b'', b'code object is not signed at all\n')
        report = W.collect(self.app, EXPECTED, unsigned)
        self.assertTrue(report['collectionComplete'])
        self.assertEqual(report['commands']['codesignDisplay']['exitCode'], 1)
        self.assertEqual(report['commands']['codesignVerify']['exitCode'], 1)
        self.assertEqual(report['displayFields']['CDHash'], [])
        self.assertEqual(report['displayFields']['flags'], [])
        self.assertFalse(report['releaseSignatureAcceptance'])

    def test_timeout_keeps_partial_bytes_and_is_incomplete(self):
        def timeout(args, **kwargs):
            raise subprocess.TimeoutExpired(args, kwargs['timeout'], output=b'partial\xff', stderr=b'why\n')
        report = W.collect(self.app, EXPECTED, timeout)
        self.assertFalse(report['collectionComplete'])
        result = report['commands']['codesignVerify']
        self.assertTrue(result['timedOut'])
        self.assertIsNone(result['exitCode'])
        self.assertEqual(base64.b64decode(result['stdout']['base64']), b'partial\xff')
        self.assertEqual(base64.b64decode(result['stderr']['base64']), b'why\n')

    def test_missing_tool_is_error_not_signature_status(self):
        def missing(args, **kwargs):
            raise FileNotFoundError('synthetic missing tool')
        report = W.collect(self.app, EXPECTED, missing)
        self.assertFalse(report['collectionComplete'])
        self.assertIn('synthetic missing tool', report['commands']['codesignVerify']['error'])

    def test_expired_budget_does_not_run_command(self):
        result = W.command(['never-run'], time.monotonic() - 1, 10, self.runner)
        self.assertTrue(result['timedOut'])
        self.assertEqual(self.calls, [])
        report = W.collect(self.app, EXPECTED, self.runner, limit=-1)
        self.assertFalse(report['collectionComplete'])
        self.assertEqual(self.calls, [])

    def test_external_bundle_mutation_is_recorded_as_failure(self):
        def mutation(args, **kwargs):
            (self.app / 'outside-Contents').write_bytes(b'changed-by-synthetic-test-not-witness')
            return self.runner(args, **kwargs)
        report = W.collect(self.app, EXPECTED, mutation)
        self.assertFalse(report['collectionComplete'])
        self.assertFalse(report['bundleEntriesUnchanged'])
        self.assertNotEqual(report['inventory']['sha256'], report['inventoryAfter']['sha256'])

    def test_executable_traversal_rejected_before_commands(self):
        info = plistlib.loads(self.plist.read_bytes())
        info['CFBundleExecutable'] = '../outside'
        self.plist.write_bytes(plistlib.dumps(info))
        report = W.collect(self.app, EXPECTED, self.runner)
        self.assertFalse(report['collectionComplete'])
        self.assertEqual(self.calls, [])

    def test_identity_difference_is_explicit_not_authorized(self):
        expected = dict(EXPECTED, version='other')
        report = W.collect(self.app, expected, self.runner)
        self.assertFalse(report['identityMatchesExpected'])
        self.assertFalse(report['nativeFunctionalAcceptance'])

    def test_exact_app_path_only(self):
        self.assertEqual(W.fixed_app(self.workspace, W.APP), self.app)
        self.assertEqual(W.fixed_app(self.workspace, self.app), self.app)
        for bad in (Path('other.app'), Path('src-tauri/target/release/bundle/macos/*.app')):
            with self.assertRaises(ValueError):
                W.fixed_app(self.workspace, bad)

    def test_links_are_not_followed(self):
        link = self.app / 'link'
        try:
            link.symlink_to('outside-Contents')
        except OSError as error:
            self.skipTest('Host does not permit synthetic symlink creation: ' + str(error))
        rows = W.inventory(self.app, time.monotonic() + 10)['entries']
        self.assertEqual(next(row for row in rows if row['path'] == 'link'),
                         {'path': 'link', 'mode': link.lstat().st_mode & 0o7777, 'kind': 'symlink', 'target': 'outside-Contents'})


if __name__ == '__main__':
    unittest.main(verbosity=2)
