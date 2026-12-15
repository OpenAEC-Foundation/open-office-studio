"""Mutants of an actual saved output; no product execution."""
from io import BytesIO
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as E
from zipfile import ZipFile, ZIP_DEFLATED
from oracle import inspect

source = Path(sys.argv[1]) / 'en-US--nl-NL__changed.xlsx'
data = source.read_bytes()
with ZipFile(BytesIO(data)) as z:
    original = {n:z.read(n) for n in z.namelist()}


def mutant(kind):
    parts = original.copy()
    if kind == 'locale':
        parts['xl/workbook.xml'] = parts['xl/workbook.xml'].replace(b'nl-NL', b'en-US')
    else:
        root = E.fromstring(parts['xl/worksheets/sheet1.xml'])
        cells = {c.get('r'):c for c in root.findall('{*}sheetData/{*}row/{*}c')}
        if kind == 'numeric': cells['A1'].find('{*}v').text = '1.234'
        if kind == 'cache': cells['B1'].find('{*}v').text = '2.968'
        if kind == 'formula': cells['B1'].find('{*}f').text = 'SUM(A1:A2,0.6)'
        if kind == 'type': cells['A1'].set('t', 'str')
        parts['xl/worksheets/sheet1.xml'] = E.tostring(root)
    out = BytesIO()
    with ZipFile(out, 'w', ZIP_DEFLATED) as z:
        for n,b in parts.items(): z.writestr(n,b)
    return out.getvalue()


with TemporaryDirectory(prefix='oos448-oracle-') as directory:
    for kind in ['numeric', 'cache', 'formula', 'locale', 'type']:
        output = Path(directory) / (kind + '.xlsx')
        output.write_bytes(mutant(kind))
        assert output.read_bytes() != data
        try:
            inspect(output, 'nl-NL', '1234', '2468.5')
        except AssertionError:
            continue
        raise AssertionError('Mutant unexpectedly accepted: ' + kind)
print('PASS: five actual-file oracle mutants rejected (numeric/cache/formula/locale/type)')
