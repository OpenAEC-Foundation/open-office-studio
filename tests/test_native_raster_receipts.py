"""Pure receipt regressions; no app, WebKit driver, browser, host or build."""
import ast
from contextlib import contextmanager, redirect_stdout
from copy import deepcopy
from hashlib import sha256
from io import StringIO
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import time
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
PATH = ROOT / 'scripts/proef-native-editorbatch.py'
spec = importlib.util.spec_from_file_location('native_batch_receipts', PATH)
M = importlib.util.module_from_spec(spec)
spec.loader.exec_module(M)
BASE = 'f7681531b1921820d84f06d5c2f50e32cb772f3f'


def ast_fingerprint(node):
    def stable(value):
        if isinstance(value, ast.AST):
            return {'type':type(value).__name__, 'fields':{k:stable(v) for k,v in ast.iter_fields(value)
                    if k != 'type_params' or v}}
        return [stable(v) for v in value] if isinstance(value, list) else value
    return sha256(json.dumps(stable(node), sort_keys=True).encode()).hexdigest()


class Driver:
    ingang = '/assets/exact.js'
    sessie = '/session/owned'

    def __init__(self):
        self.calls = []
        self.result = {'actual':'A1', 'receipt':{'selected':['A2'], 'nameBox':{'value':'A1'}, 'events':[]}}

    def js(self, script, *args):
        self.calls.append((script, args))
        return self.result


class Receipts(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory(prefix='native-raster-receipts-')
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)
        self.file = self.directory / 'Raster.xlsx'
        self.file.write_bytes(b'original synthetic bytes')
        self.driver = Driver()
        self.proof = M.RasterReceipts(self.driver, Path('/owned/app'), self.file, self.directory / 'proof')
        self.proof._owned = lambda: []

    def test_original_and_postfailure_bytes_and_primary_survive_cleanup_error(self):
        primary = RuntimeError('original A2 timeout')

        @contextmanager
        def cleanup_fails():
            try:
                yield
            finally:
                self.driver.sessie = ''
                raise ValueError('DELETE failed separately')

        with redirect_stdout(StringIO()), self.assertRaises(RuntimeError) as caught:
            with self.proof, cleanup_fails(), self.proof.capture_failure():
                self.proof.observe({'selected':['A1'], 'events':[]}, 'after-enter')
                self.file.write_bytes(b'actual postfailure bytes')
                raise primary
        self.assertIs(caught.exception, primary)
        data = json.loads((self.proof.directory / 'receipt.json').read_text())
        self.assertEqual((self.proof.directory / 'original.xlsx').read_bytes(), b'original synthetic bytes')
        self.assertEqual((self.proof.directory / 'postfailure.xlsx').read_bytes(), b'actual postfailure bytes')
        self.assertEqual(data['primaryError']['message'], 'original A2 timeout')
        self.assertEqual(data['contextExitError']['message'], 'DELETE failed separately')
        self.assertFalse(data['normalUiCloseSourcePathCompleted'])
        self.assertIsNone(data['waitStatus'])

    def test_diagnostic_io_failure_cannot_replace_primary(self):
        primary = RuntimeError('primary')
        with patch.object(self.proof, '_copy', side_effect=OSError('diagnostic disk failure')):
            with redirect_stdout(StringIO()), self.assertRaises(RuntimeError) as caught:
                with self.proof, self.proof.capture_failure():
                    raise primary
        self.assertIs(caught.exception, primary)
        self.assertTrue(self.proof.data['diagnosticErrors'])

    def test_bad_observation_does_not_change_returned_original_value(self):
        with self.proof:
            self.driver.result = {'actual':'A1', 'receipt':{'unserializable':object()}}
            self.assertEqual(self.proof.read('ORIGINAL_GETTER', 'after-enter'), 'A1')
        self.assertEqual(len(self.driver.calls), 1)
        script = self.driver.calls[0][0]
        self.assertLess(script.index('const actual = (ORIGINAL_GETTER)'), script.index('try{receipt='))
        self.assertTrue(self.proof.data['diagnosticErrors'])

    def test_original_getter_exception_is_not_swallowed(self):
        primary = RuntimeError('actual WebDriver getter failure')
        with patch.object(self.driver, 'js', side_effect=primary):
            with redirect_stdout(StringIO()), self.assertRaises(RuntimeError) as caught:
                with self.proof, self.proof.capture_failure():
                    self.proof.read('ORIGINAL_GETTER', 'after-enter')
        self.assertIs(caught.exception, primary)

    def test_first_changed_last_and_event_caps_are_explicit(self):
        with redirect_stdout(StringIO()), self.proof:
            for i in range(100):
                self.proof.observe({'selected':[str(i)], 'events':[{'key':'Enter'}] * 100}, 'after-enter')
            self.proof.observe({'probeCapped':True}, 'after-enter')
        self.assertEqual(len(self.proof.data['changed']), 8)
        self.assertGreater(self.proof.data['changedDropped'], 0)
        self.assertEqual(len(self.proof.data['events']), 64)
        self.assertTrue(self.proof.data['last']['probeCapped'])
        self.assertFalse(self.proof.data['diagnosticComplete'])
        self.assertLess((self.proof.directory / 'receipt.json').stat().st_size, M.RasterReceipts.MAX_JSON)

    def test_disk_cap_and_exclusive_output_never_mask_primary(self):
        self.proof.MAX_DISK = 2
        primary = RuntimeError('primary')
        with redirect_stdout(StringIO()), self.assertRaises(RuntimeError) as caught:
            with self.proof, self.proof.capture_failure():
                raise primary
        self.assertIs(caught.exception, primary)
        self.assertEqual(self.proof.data['copies'], [])
        self.assertTrue(self.proof.data['diagnosticErrors'])

    def test_disabled_receipts_keep_original_calls(self):
        p = M.RasterReceipts(self.driver, Path('/owned/app'), self.file, None)
        self.driver.result = 'A2'
        p.focus('ORIGINAL_FOCUS_AND_SELECT')
        self.assertEqual(p.read('ORIGINAL_GETTER', 'after-enter'), 'A2')
        self.assertEqual(self.driver.calls, [('ORIGINAL_FOCUS_AND_SELECT', ()), ('return ORIGINAL_GETTER', ())])

    def test_intended_enter_is_exact_existing_action_batch(self):
        driver = M.WebKit(0, None)
        driver.sessie = '/session/unit'; calls = []
        driver.vraag = lambda method, path, data=None: calls.append((method, path, data))
        driver.toetsen('\ue007')
        self.proof.enter(False); self.proof.enter(True)
        self.assertEqual(calls, [('POST', '/session/unit/actions', {'actions':[
            {'type':'key', 'id':'key', 'actions':self.proof.data['intendedEnter']['actions']}]}),
            ('DELETE', '/session/unit/actions', None)])
        self.assertFalse(self.proof.data['intendedEnter']['ctrl'])

    def test_full_controller_wait_and_other_flows_byte_unchanged(self):
        baseline = json.loads((ROOT / 'tests/native_raster_baseline.json').read_text(encoding='utf-8'))
        self.assertEqual(baseline['sourceCommit'], BASE)
        new = PATH.read_text(encoding='utf-8')
        after = ast.parse(new)
        new_nodes = {n.name:n for n in after.body if isinstance(n, (ast.FunctionDef, ast.ClassDef))}
        for name, digest in baseline['unchangedRawFunctions'].items():
            self.assertEqual(sha256(ast.get_source_segment(new, new_nodes[name]).encode()).hexdigest(), digest, name)
        def keys(node):
            return [n for n in ast.walk(node)
                    if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute)
                    and isinstance(n.func.value, ast.Name) and n.func.value.id == 'driver' and n.func.attr == 'toetsen']
        self.assertEqual(ast_fingerprint(keys(new_nodes['rekenblad'])), baseline['actionsAstSha256'])
        focus = [n for n in ast.walk(new_nodes['rekenblad']) if isinstance(n, ast.Call)
                 and isinstance(n.func, ast.Attribute) and n.func.attr == 'focus']
        self.assertEqual(len(focus), 1)
        self.assertEqual(ast_fingerprint(focus[0].args[0]), baseline['focusArgumentAstSha256'])
        changed_main = deepcopy(new_nodes['main'])
        for n in ast.walk(changed_main):
            if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id == 'rekenblad':
                n.keywords = [k for k in n.keywords if k.arg != 'proof_dir']
        self.assertEqual(ast_fingerprint(changed_main), baseline['mainAstSha256'])
        self.assertEqual(new_nodes['wacht'].args.defaults[0].value, baseline['waitDefaultSeconds'])
        a2 = [n for n in ast.walk(new_nodes['rekenblad']) if isinstance(n, ast.Compare) and
              any(isinstance(v, ast.Constant) and v.value == 'A2' for v in n.comparators)]
        self.assertEqual(len(a2), baseline['a2Comparisons'])
        self.assertIsInstance(a2[0].ops[0], ast.Eq)
        self.assertIn('"De invoer in A1 is nog niet vastgelegd."', new)

    def test_embedded_actual_js_caps_and_overhead_without_ui(self):
        self.proof.read("document.querySelector('.rekenblad-naamvak').value", 'unit')
        read = self.driver.calls[-1][0]
        self.proof.read("(()=>{throw Error('ORIGINAL_GETTER_FAILURE')})()", 'unit')
        throws = self.driver.calls[-1][0]
        self.proof.focus("throw Error('ORIGINAL_FOCUS_FAILURE')")
        focus = self.driver.calls[-1][0]
        result = subprocess.run(['node', str(ROOT / 'tests/native_raster_receipts.checks.cjs')],
            input=json.dumps({'source':M.RASTER_DIAGNOSTICS_JS, 'read':read, 'readThrows':throws,
                              'focusThrows':focus}), text=True, capture_output=True, timeout=10, check=True)
        proof = json.loads(result.stdout)
        self.assertTrue(proof['pass']); self.assertEqual(proof['directUiOrSdkActions'], 0)
        self.assertLess(proof['wallMs'], 1000, 'Pure 200-probe smoke envelope, not native timing')
        self.assertLess(proof['fullWrapperWallMs'], 1000, 'Pure full-wrapper compilation envelope, not native timing')
        if os.getenv('OOS_RASTER_RECEIPT_PROOF'):
            Path(os.environ['OOS_RASTER_RECEIPT_PROOF']).write_text(json.dumps(proof, indent=2) + '\n')

    def test_receipt_write_or_size_failure_does_not_replace_primary(self):
        self.proof.MAX_JSON = 16
        primary = RuntimeError('primary size-cap case')
        with redirect_stdout(StringIO()), self.assertRaises(RuntimeError) as caught:
            with self.proof, self.proof.capture_failure():
                raise primary
        self.assertIs(caught.exception, primary)
        self.assertFalse(self.proof.data['diagnosticComplete'])
        self.assertTrue(any(e['label'] == 'finish' for e in self.proof.data['diagnosticErrors']))
        self.assertFalse((self.proof.directory / 'receipt.json').exists())

    def test_processing_budget_keeps_original_value_and_prior_receipt(self):
        with redirect_stdout(StringIO()), self.proof:
            self.proof.observe({'selected':['A1'], 'events':[{'key':'Enter'}]}, 'after-enter')
            previous = self.proof.data['last']
            self.proof.data['observerMs'] = 100
            self.assertEqual(self.proof.read('ORIGINAL_GETTER', 'after-enter'), 'A1')
            self.assertIs(self.proof.data['last'], previous)
        self.assertTrue(self.proof.data['observerCapped'])
        self.assertEqual(self.proof.data['events'], [{'key':'Enter'}])
        self.assertFalse(self.proof.data['diagnosticComplete'])

    def test_pure_copy_and_observer_overhead_envelope(self):
        self.file.write_bytes(b'X' * (1024 * 1024))
        begin = time.perf_counter()
        primary = RuntimeError('measurement only')
        with redirect_stdout(StringIO()), self.assertRaises(RuntimeError):
            with self.proof, self.proof.capture_failure():
                for i in range(200):
                    self.proof.observe({'selected':['A1'], 'observedMs':i, 'events':[{'key':'Enter'}]}, 'after-enter')
                raise primary
        result = {'pureWallMs':(time.perf_counter()-begin)*1000,
                  'copyBytes':sum(c['bytes'] for c in self.proof.data['copies']),
                  'copyIoMs':self.proof.data['ioMs'], 'observerMs':self.proof.data['observerMs'],
                  'receiptBytes':(self.proof.directory / 'receipt.json').stat().st_size,
                  'nativeOverhead':'NOTRUN'}
        self.assertEqual(result['copyBytes'], 2 * 1024 * 1024)
        self.assertLess(result['receiptBytes'], M.RasterReceipts.MAX_JSON)
        self.assertLess(result['pureWallMs'], 1000, 'Pure smoke envelope only, no native timing claim')
        if os.getenv('OOS_RASTER_RECEIPT_PROOF'):
            Path(os.environ['OOS_RASTER_RECEIPT_PROOF']).with_name('python-overhead.json').write_text(
                json.dumps(result, indent=2) + '\n')

    def test_changed_session_and_ambiguous_context_cannot_be_complete(self):
        self.proof.data['openedSession'] = '/session/original'
        self.driver.result = {'actual':'A1', 'receipt':{
            'paneCount':2, 'modules':['/wrong.js'], 'activeTabText':'other.xlsx', 'events':[]}}
        with redirect_stdout(StringIO()), self.proof:
            self.assertEqual(self.proof.read('ORIGINAL_GETTER', 'after-enter'), 'A1')
        self.assertFalse(self.proof.data['diagnosticComplete'])
        messages = [row['error'] for row in self.proof.data['diagnosticErrors']]
        self.assertIn('Session changed', messages)
        self.assertIn('Frontend receipt mismatch', messages)

    def test_remaining_owned_process_is_not_normal_wait0_proof(self):
        self.proof._owned = lambda: [{'pid':123, 'startTicks':'456', 'state':'S'}]
        with redirect_stdout(StringIO()), self.proof:
            self.proof.observe({'selected':['A1'], 'events':[]}, 'after-enter')
        self.assertFalse(self.proof.data['diagnosticComplete'])
        self.assertIsNone(self.proof.data['waitStatus'])
        self.assertFalse(self.proof.data['noSignalReceipt'])

    def test_missing_late_enter_event_is_unknown_not_delivery_proof(self):
        with redirect_stdout(StringIO()), self.proof:
            self.proof.observe({'selected':['A1'], 'events':[]}, 'after-enter')
            self.proof.enter(False); self.proof.enter(True)
        self.assertFalse(self.proof.data['enterEventObserved'])
        self.assertFalse(self.proof.data['diagnosticComplete'])
        self.assertTrue(any('not proof of non-delivery' in e['error'] for e in self.proof.data['diagnosticErrors']))


if __name__ == '__main__':
    unittest.main()
