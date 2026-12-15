"""Independent actual-XLSX oracle. Standard library only, no Office/SDK calls."""
from decimal import Decimal
from hashlib import sha256
import json
from pathlib import Path
import posixpath
import sys
from xml.etree import ElementTree as E
from zipfile import ZipFile

S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'


def inspect(path, region, value, total):
    with ZipFile(path) as z:
        assert z.testzip() is None
        assert len(z.namelist()) == len(set(z.namelist()))
        for n in z.namelist():
            assert not n.startswith('/') and '..' not in n.split('/')
            if n.endswith(('.xml', '.rels')):
                E.fromstring(z.read(n))
        workbook = E.fromstring(z.read('xl/workbook.xml'))
        names = [n for n in workbook.findall('{*}definedNames/{*}definedName') if n.get('name') == '_OpenAEC_NumberLocale']
        assert len(names) == 1 and names[0].get('hidden') == '1' and names[0].text == json.dumps(region)
        sheets = workbook.findall('{*}sheets/{*}sheet')
        assert len(sheets) == 1
        rels = E.fromstring(z.read('xl/_rels/workbook.xml.rels'))
        target = next(r.get('Target') for r in rels if r.get('Id') == sheets[0].get('{' + R + '}id'))
        sheet_path = target.lstrip('/') if target.startswith('/') else posixpath.normpath('xl/' + target)
        sheet = E.fromstring(z.read(sheet_path))
        assert sheet.tag == '{' + S + '}worksheet'
        all_cells = sheet.findall('{*}sheetData/{*}row/{*}c')
        assert len(all_cells) == len({c.get('r') for c in all_cells})
        cells = {c.get('r'): c for c in all_cells if len(c)}
        assert set(cells) == {'A1', 'A2', 'B1', 'B2', 'C1'}
        actual = {}
        for address, expected in [('A1', value), ('A2', value), ('B1', total), ('B2', '0')]:
            c = cells[address]
            assert c.get('t', 'n') == 'n', (address, 'numeric XML type', c.attrib)
            text = c.findtext('{*}v')
            assert text is not None and Decimal(text) == Decimal(expected), (address, text, expected)
            actual[address] = {'value':text, 'formula':c.findtext('{*}f')}
        assert actual['A1']['formula'] is None and actual['A2']['formula'] is None
        assert actual['B1']['formula'] == 'SUM(A1:A2,0.5)'
        assert actual['B2']['formula'] == 'A1-A2'
        text_cell = cells['C1']
        if text_cell.get('t') == 's':
            strings = E.fromstring(z.read('xl/sharedStrings.xml'))
            sentinel = ''.join(t.text or '' for t in strings[int(text_cell.findtext('{*}v'))].findall('.//{*}t'))
        else:
            assert text_cell.get('t') == 'inlineStr'
            sentinel = ''.join(t.text or '' for t in text_cell.findall('.//{*}t'))
        assert sentinel == 'QA448_UNTOUCHED'
        return {'file':path.name, 'bytes':path.stat().st_size, 'sha256':sha256(path.read_bytes()).hexdigest(),
                'region':region, 'numericAndFormulaCells':actual, 'sentinel':sentinel, 'crcXmlPass':True}


def audit(directory):
    results = []
    for start, end, old, old_sum, new, new_sum in [
        ('en-US', 'nl-NL', '1.234', '2.968', '1234', '2468.5'),
        ('nl-NL', 'en-US', '1234', '2468.5', '1.234', '2.968'),
    ]:
        for stage, region, value, total in [
            ('initial', start, old, old_sum), ('locale-only', end, old, old_sum),
            ('changed', end, new, new_sum), ('undo', end, old, old_sum),
            ('redo', end, new, new_sum), ('reopened', end, new, new_sum),
        ]:
            results.append(inspect(Path(directory) / f'{start}--{end}__{stage}.xlsx', region, value, total))
    return {'status':'PASS_12_ACTUAL_SAVED_XLSX', 'outputs':results, 'limits':'Handler/WASM only; not UI/native acceptance'}


if __name__ == '__main__':
    print(json.dumps(audit(sys.argv[1]), indent=2))
