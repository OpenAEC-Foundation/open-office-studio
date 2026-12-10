import io
import json
from pathlib import Path
import unittest
from zipfile import ZipFile
import oracle


class OracleControls(unittest.TestCase):
    def test_committed_fixture(self):
        root = Path(__file__).parent
        data = (root / 'source.xlsx').read_bytes()
        self.assertEqual(oracle.sha256(data).hexdigest(), json.loads((root / 'fixture.json').read_text())['sha256'])
        self.assertEqual(oracle.snapshot(data), oracle.baseline())

    def test_all_enumerated_checkpoint_controls(self):
        for mode in ('values', 'formulas', 'formats', 'transpose', 'preflight'):
            stages = ['baseline', 'final'] + (['styles-only'] if mode == 'transpose' else [])
            for stage in stages:
                with self.subTest(mode=mode, stage=stage):
                    # These are oracle controls, never labelled product/UI passes.
                    self.assertTrue(oracle.check(oracle.workbook(oracle.expected(mode, stage)), mode, stage)['pass'])

    def reject(self, mode, modify):
        cells = oracle.expected(mode)
        modify(cells)
        with self.assertRaises((AssertionError, ValueError)):
            oracle.check(oracle.workbook(cells), mode)

    def test_values_must_remove_formula(self):
        self.reject('values', lambda c: c['G5'].update(formula='$A$1+F5'))

    def test_values_must_preserve_target_format(self):
        self.reject('values', lambda c: c['E5'].update(style=oracle.STYLES[1]))

    def test_formula_shift_exact(self):
        self.reject('formulas', lambda c: c['G5'].update(formula='$A$1+E5'))

    def test_absolute_reference_must_not_shift(self):
        self.reject('formulas', lambda c: c['G6'].update(formula='$E$5+E6'))

    def test_cached_formula_result(self):
        self.reject('formulas', lambda c: c['G6'].update(value='300'))

    def test_format_only_preserves_existing_formula(self):
        self.reject('formats', lambda c: c['G5'].update(formula=None))

    def test_format_only_preserves_values(self):
        self.reject('formats', lambda c: c['E5'].update(value='2'))

    def test_format_only_applies_distinct_source_styles(self):
        self.reject('formats', lambda c: c['F6'].update(style=oracle.STYLES[1]))

    def test_transpose_is_rectangular_not_square(self):
        self.reject('transpose', lambda c: c['E6'].update(value='7'))

    def test_transpose_references_and_recalculation(self):
        self.reject('transpose', lambda c: c['E7'].update(formula='$A$1+C7'))
        self.reject('transpose', lambda c: c['G5'].update(value='300'))

    def test_source_and_outside_sentinels(self):
        self.reject('values', lambda c: c['A1'].update(value='99'))
        self.reject('values', lambda c: c['K1'].update(value='changed'))

    def test_unexpected_populated_cell(self):
        self.reject('values', lambda c: c.update(Z9=oracle.cell(123)))

    def test_duplicate_zip_member(self):
        b = oracle.workbook(oracle.expected('values'))
        out = io.BytesIO(b)
        import warnings
        with warnings.catch_warnings():
            warnings.simplefilter('ignore')
            with ZipFile(out, 'a') as z:
                z.writestr('xl/workbook.xml', z.read('xl/workbook.xml'))
        with self.assertRaises(AssertionError):
            oracle.check(out.getvalue(), 'values')


if __name__ == '__main__':
    unittest.main()
