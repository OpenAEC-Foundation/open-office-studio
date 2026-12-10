"""Synthetic fixture and independent OOXML oracle; no Office/SDK calls."""
from copy import deepcopy
from decimal import Decimal
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import sys
from xml.etree import ElementTree as E
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
BASE_STYLE = {'font': 'Calibri', 'size': '11', 'bold': False, 'italic': False,
              'color': '000000', 'fill': 'FFFFFF', 'align': 'right', 'number': '0'}
STYLES = [dict(BASE_STYLE, italic=True, fill='DDEEFF')]
for i, color in enumerate(['FFCCCC', 'CCFFCC', 'CCCCFF', 'FFFFCC', 'FFCCFF', 'CCFFFF']):
    STYLES.append(dict(BASE_STYLE, bold=(i % 2 == 0), italic=(i % 2 == 1),
                       fill=color, align='center' if i % 2 == 0 else 'left'))


def cell(value, style=0, formula=None):
    return {'value': str(value), 'kind': 'text' if isinstance(value, str) else 'number',
            'formula': formula, 'style': deepcopy(STYLES[style])}


def baseline():
    return {'A1': cell(2, 1), 'B1': cell(3, 2), 'C1': cell(5, 3, '$A$1+B1'),
            'A2': cell(7, 4), 'B2': cell('source-label', 5), 'C2': cell(9, 6, '$A$1+A2'),
            'E5': cell(100), 'F5': cell(200), 'G5': cell(300, 0, 'E5+F5'),
            'E6': cell(400), 'F6': cell(500), 'G6': cell(600),
            'E7': cell(700), 'F7': cell(1400, 0, 'E7*2'),
            'D7': cell(11), 'K1': cell('untouched'), 'L1': cell(9, 0, 'SUM(A1,A2)')}


def expected(mode, stage='final'):
    """Hand-enumerated expectations, not the product's paste/formula implementation."""
    assert mode in ('values', 'formulas', 'formats', 'transpose', 'preflight')
    assert stage in ('baseline', 'final', 'styles-only')
    out = baseline()
    if stage == 'baseline':
        return out
    if mode == 'preflight':
        out['N1'] = cell('PASTE_PREFLIGHT')
        return out
    source = ['A1', 'B1', 'C1', 'A2', 'B2', 'C2']
    target = ['E5', 'F5', 'G5', 'E6', 'F6', 'G6'] if mode != 'transpose' else [
        'E5', 'E6', 'E7', 'F5', 'F6', 'F7']
    for src, dst in zip(source, target):
        if mode in ('formats', 'transpose'):
            out[dst]['style'] = deepcopy(out[src]['style'])
        if mode != 'formats' and stage != 'styles-only':
            out[dst].update({k: deepcopy(out[src][k]) for k in ('kind', 'value')})
            out[dst]['formula'] = None
    if stage == 'styles-only':
        assert mode == 'transpose'
        return out
    if mode == 'formulas':
        out['G5']['formula'], out['G6']['formula'] = '$A$1+F5', '$A$1+E6'
    elif mode == 'transpose':
        out['E7']['formula'] = out['F7']['formula'] = '$A$1+D7'
        out['E7']['value'] = out['F7']['value'] = '13'
        out['G5']['value'] = '9'  # Existing outside-target formula recalculates.
    return out


def workbook(cells):
    """Deterministic minimal OOXML, with explicit independent cached source values."""
    def tag(name):
        return '{' + NS + '}' + name
    styles = E.Element(tag('styleSheet'))
    fonts = E.SubElement(styles, tag('fonts'), count=str(len(STYLES)))
    for s in STYLES:
        f = E.SubElement(fonts, tag('font'))
        E.SubElement(f, tag('name'), val=s['font']); E.SubElement(f, tag('sz'), val=s['size'])
        if s['bold']: E.SubElement(f, tag('b'))
        if s['italic']: E.SubElement(f, tag('i'))
        E.SubElement(f, tag('color'), rgb='FF' + s['color'])
    fills = E.SubElement(styles, tag('fills'), count=str(len(STYLES) + 2))
    for kind in ('none', 'gray125'):
        E.SubElement(E.SubElement(fills, tag('fill')), tag('patternFill'), patternType=kind)
    for s in STYLES:
        p = E.SubElement(E.SubElement(fills, tag('fill')), tag('patternFill'), patternType='solid')
        E.SubElement(p, tag('fgColor'), rgb='FF' + s['fill'])
    borders = E.SubElement(styles, tag('borders'), count='1')
    E.SubElement(borders, tag('border'))
    sx = E.SubElement(styles, tag('cellStyleXfs'), count='1')
    E.SubElement(sx, tag('xf'), numFmtId='0', fontId='0', fillId='0', borderId='0')
    xfs = E.SubElement(styles, tag('cellXfs'), count=str(len(STYLES)))
    for i, s in enumerate(STYLES):
        xf = E.SubElement(xfs, tag('xf'), numFmtId='1', fontId=str(i), fillId=str(i+2),
                          borderId='0', xfId='0', applyFont='1', applyFill='1', applyAlignment='1')
        E.SubElement(xf, tag('alignment'), horizontal=s['align'])
    cs = E.SubElement(styles, tag('cellStyles'), count='1')
    E.SubElement(cs, tag('cellStyle'), name='Normal', xfId='0', builtinId='0')
    sheet = E.Element(tag('worksheet')); data = E.SubElement(sheet, tag('sheetData'))
    rows = {}
    def coord(a):
        col = ''.join(c for c in a if c.isalpha()); n = 0
        for c in col: n = n*26 + ord(c)-64
        return int(''.join(c for c in a if c.isdigit())), n
    for address in sorted(cells, key=coord):
        row, _ = coord(address)
        if row not in rows: rows[row] = E.SubElement(data, tag('row'), r=str(row))
        c = cells[address]; s = STYLES.index(c['style'])
        el = E.SubElement(rows[row], tag('c'), r=address, s=str(s))
        if c['formula'] is not None: E.SubElement(el, tag('f')).text = c['formula']
        if c['kind'] == 'text':
            el.set('t', 'inlineStr'); E.SubElement(E.SubElement(el, tag('is')), tag('t')).text = c['value']
        else: E.SubElement(el, tag('v')).text = c['value']
    types = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'
    relns = 'http://schemas.openxmlformats.org/package/2006/relationships'
    parts = {'[Content_Types].xml': types, '_rels/.rels': f'<Relationships xmlns="{relns}"><Relationship Id="rId1" Type="{R}/officeDocument" Target="xl/workbook.xml"/></Relationships>',
             'xl/workbook.xml': f'<workbook xmlns="{NS}" xmlns:r="{R}"><sheets><sheet name="PasteQA" sheetId="1" r:id="rId1"/></sheets><calcPr calcMode="auto"/></workbook>',
             'xl/_rels/workbook.xml.rels': f'<Relationships xmlns="{relns}"><Relationship Id="rId1" Type="{R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="{R}/styles" Target="styles.xml"/></Relationships>',
             'xl/styles.xml': E.tostring(styles), 'xl/worksheets/sheet1.xml': E.tostring(sheet)}
    out = BytesIO()
    with ZipFile(out, 'w') as z:
        for name, value in parts.items():
            info = ZipInfo(name, (2026, 12, 10, 0, 0, 0)); info.compress_type = ZIP_DEFLATED
            z.writestr(info, value.encode() if isinstance(value, str) else value)
    return out.getvalue()


def snapshot(bytes_):
    with ZipFile(BytesIO(bytes_)) as z:
        assert z.testzip() is None
        assert len(z.namelist()) == len(set(z.namelist()))
        for p in z.namelist():
            assert not p.startswith('/') and '..' not in p.split('/')
            if p.endswith(('.xml', '.rels')): E.fromstring(z.read(p))
        wb = E.fromstring(z.read('xl/workbook.xml'))
        sheets = wb.findall('{*}sheets/{*}sheet')
        assert len(sheets) == 1 and sheets[0].get('name') == 'PasteQA'
        rel = E.fromstring(z.read('xl/_rels/workbook.xml.rels'))
        paths = {r.get('Id'): r.get('Target') for r in rel}
        target = paths[sheets[0].get('{' + R + '}id')]
        import posixpath
        path = target.lstrip('/') if target.startswith('/') else posixpath.normpath('xl/' + target)
        assert path.startswith('xl/') and '..' not in path.split('/')
        sheet = E.fromstring(z.read(path)); styles = E.fromstring(z.read('xl/styles.xml'))
        strings = []
        if 'xl/sharedStrings.xml' in z.namelist():
            strings = [''.join(t.text or '' for t in s.findall('.//{*}t'))
                       for s in E.fromstring(z.read('xl/sharedStrings.xml'))]
        fonts = list(styles.find('{*}fonts')); fills = list(styles.find('{*}fills'))
        xfs = list(styles.find('{*}cellXfs'))
        fmts = {x.get('numFmtId'): x.get('formatCode') for x in styles.findall('{*}numFmts/{*}numFmt')}
        def style(index):
            xf = xfs[index]; f = fonts[int(xf.get('fontId', '0'))]
            fill = fills[int(xf.get('fillId', '0'))].find('{*}patternFill')
            fg = fill.find('{*}fgColor') if fill is not None else None
            align = xf.find('{*}alignment')
            def attr(name, key, default=None):
                el = f.find('{*}' + name)
                return el.get(key, default) if el is not None else default
            def flag(name):
                el = f.find('{*}' + name)
                return el is not None and el.get('val', '1') not in ('0', 'false')
            assert fg is not None and fg.get('rgb') is not None, 'Explicit fixture fill required'
            color = attr('color', 'rgb'); assert color is not None
            fmt = xf.get('numFmtId', '0')
            return {'font': attr('name', 'val'), 'size': str(Decimal(attr('sz', 'val')).normalize()),
                    'bold': flag('b'), 'italic': flag('i'), 'color': color[-6:].upper(),
                    'fill': fg.get('rgb')[-6:].upper(), 'align': align.get('horizontal') if align is not None else None,
                    'number': fmts.get(fmt, {'0': 'General', '1': '0'}.get(fmt, 'UNKNOWN:' + fmt))}
        cells = {}
        for el in sheet.findall('{*}sheetData/{*}row/{*}c'):
            f = el.find('{*}f'); v = el.findtext('{*}v')
            if f is None and v is None and el.find('{*}is') is None: continue
            kind = el.get('t', 'n')
            assert kind in ('n', 's', 'inlineStr', 'str'), kind
            value = (strings[int(v)] if kind == 's' else ''.join(t.text or '' for t in el.findall('.//{*}t'))
                     if kind == 'inlineStr' else v)
            assert value is not None
            textual = kind in ('s', 'inlineStr', 'str')
            if not textual: value = format(Decimal(value).normalize(), 'f')
            cells[el.get('r')] = {'kind': 'text' if textual else 'number', 'value': value,
                                  'formula': None if f is None else (f.text or ''),
                                  'style': style(int(el.get('s', '0')))}
        return cells


def check(data, mode, stage='final'):
    actual, wanted = snapshot(data), expected(mode, stage)
    assert actual == wanted, json.dumps({'actual': actual, 'expected': wanted}, sort_keys=True)
    return {'pass': True, 'mode': mode, 'stage': stage, 'sha256': sha256(data).hexdigest(),
            'cells': len(actual), 'snapshot': actual}


if __name__ == '__main__':
    if sys.argv[1] == 'fixture':
        p = Path(sys.argv[2]); p.write_bytes(workbook(baseline()))
        print(sha256(p.read_bytes()).hexdigest())
    else:
        _, _, file, mode, stage = sys.argv
        print(json.dumps(check(Path(file).read_bytes(), mode, stage), sort_keys=True))
