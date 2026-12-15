"""Read retained evidence only; no engine, network or product execution."""
import hashlib
import json
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

root = Path(__file__).resolve().parent
result = json.loads((root / 'result.json').read_text(encoding='utf-8'))
ns = {'c': 'http://schemas.openxmlformats.org/drawingml/2006/chart',
      's': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
parts = {}
for name, expected in result['archives'].items():
    raw = (root / name).read_bytes()
    assert len(raw) == expected['bytes']
    assert hashlib.sha256(raw).hexdigest() == expected['sha256']
    with ZipFile(root / name) as z:
        assert z.testzip() is None
        assert len(z.namelist()) == len(set(z.namelist()))
        p = {n: z.read(n) for n in z.namelist()}
    assert set(p) == set(expected['parts'])
    for path, data in p.items():
        assert len(data) == expected['parts'][path]['bytes']
        assert hashlib.sha256(data).hexdigest() == expected['parts'][path]['sha256']
    chart = ET.fromstring(p['xl/charts/chart1.xml'])
    assert len(chart.findall('.//c:valAx', ns)) == 2
    assert len(chart.findall('.//c:trendline', ns)) == 1
    assert chart.find('.//c:trendlineType', ns).attrib['val'] == 'linear'
    assert chart.find('.//{urn:chart66:preserve}keep').attrib == {'token': 'do-not-drop'}
    parts[name] = p
for name in ['saved.xlsx', 'fresh-resaved.xlsx']:
    for path in ['xl/charts/chart1.xml', 'xl/drawings/drawing1.xml']:
        assert parts[name][path] == parts['source.xlsx'][path]
    p = parts[name]
    cell = ET.fromstring(p['xl/worksheets/sheet1.xml']).find('.//s:c[@r="Z31"]', ns)
    assert cell is not None
    if cell.attrib['t'] == 'inlineStr':
        value = ''.join(cell.find('s:is', ns).itertext())
    else:
        assert cell.attrib['t'] == 's'
        strings = [''.join(si.itertext()) for si in ET.fromstring(p['xl/sharedStrings.xml']).findall('s:si', ns)]
        value = strings[int(cell.find('s:v', ns).text)]
    assert value == 'Buiten grafiekbereik'
print('PASS: 3 whole ZIPs and all members; chart/drawing byte preservation; secondary axis/trendline/extension; saved and fresh Z31')
