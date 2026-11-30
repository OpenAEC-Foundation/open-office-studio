"""Portable gates/ownership regressions only; never run an OS metadata witness."""
import copy
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

import gate
import macos


def request():
    value = json.loads((gate.HERE/'request-macos.disabled.json').read_text())
    value.update(enabled=True, allocationReference='TEST-ONLY-NOT-ACTUAL-ALLOCATION',
                 criticalQueueReviewedAtEpoch=990, nonce='381-test-only-0123456789abcdef',
                 startEpoch=1000, metadataDeadlineEpoch=1600, finalDeadlineEpoch=1900,
                 frozenHarnessCommit='a'*40,
                 sourceSha256={name: 'b'*64 for name in gate.SOURCE_FILES})
    return value


class Policy(unittest.TestCase):
    def validate(self, value):
        gate.validate(value, 1010, 'Darwin', 'arm64', value['nonce'])

    def test_disabled_requests_stop_before_subprocess_or_output(self):
        for filename in ['request-windows.disabled.json', 'request-macos.disabled.json']:
            with self.subTest(filename=filename), patch.object(sys, 'argv', ['gate.py', str(gate.HERE/filename)]), \
                    patch.object(gate.subprocess, 'check_output', side_effect=AssertionError('subprocess reached')), \
                    patch.object(gate.subprocess, 'run', side_effect=AssertionError('process reached')), \
                    patch.object(Path, 'mkdir', side_effect=AssertionError('output reached')):
                with self.assertRaisesRegex(ValueError, 'DISABLED'):
                    gate.main()

    def test_valid_metadata_policy(self):
        self.validate(request())

    def test_bad_request_fields_are_rejected(self):
        changes = [('nonce', 'wrong'), ('startEpoch', 1100), ('metadataDeadlineEpoch', 1601),
                   ('finalDeadlineEpoch', 2000), ('criticalQueueReviewedAtEpoch', 800),
                   ('archiveSha256', 'c'*64), ('frozenHarnessCommit', 'main'),
                   ('sourceSha256', {})]
        for key, value in changes:
            with self.subTest(key=key):
                data = request(); data[key] = value
                with self.assertRaises(AssertionError):
                    self.validate(data)

    def test_nonce_architecture_and_expired_start_fail(self):
        data = request()
        for now, system, machine, nonce in [(1010,'Darwin','x86_64',data['nonce']),
                                           (1010,'Linux','arm64',data['nonce']),
                                           (1121,'Darwin','arm64',data['nonce']),
                                           (1010,'Darwin','arm64','other')]:
            with self.subTest(args=(now, system, machine, nonce)):
                with self.assertRaises(AssertionError):
                    gate.validate(data, now, system, machine, nonce)

    def test_no_mount_has_no_detach_authority(self):
        self.assertFalse(macos.owned_mount([], Path('/owned/mount'), Path('/cache/file.dmg')))
        self.assertFalse(macos.owned_mount([{'image-path':'/cache/file.dmg', 'system-entities':[
            {'mount-point':'/someone-else/mount'}]}], Path('/owned/mount'), Path('/cache/file.dmg')))

    def test_only_exact_owned_mount_and_original_image_qualify(self):
        mount, archive = Path('/owned/mount'), Path('/cache/file.dmg')
        data = [{'image-path':str(archive), 'system-entities':[{'mount-point':str(mount)}]}]
        self.assertTrue(macos.owned_mount(data, mount, archive))
        wrong = copy.deepcopy(data); wrong[0]['image-path']='/cache/foreign.dmg'
        with self.assertRaises(AssertionError):
            macos.owned_mount(wrong, mount, archive)
        with self.assertRaises(AssertionError):
            macos.owned_mount(data+data, mount, archive)


if __name__ == '__main__':
    unittest.main()
