"""Independent, fixture-specific original rich-control DOCX audit. No app input."""
import hashlib, json, pathlib, zipfile
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).parent
W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
TEXT = 'CONTROL: BOLD ITALIC tail'

def enabled(element):
    return element is not None and element.get(W + 'val', '1').lower() not in ('0', 'false', 'off')

results = []
for platform in ('windows', 'linux', 'macos'):
    file = ROOT / platform / 'root-writer433/case/control.docx'
    raw = file.read_bytes()
    with zipfile.ZipFile(file) as package:
        assert package.testzip() is None
        assert len(set(package.namelist())) == len(package.namelist())
        body = ET.fromstring(package.read('word/document.xml')).find(W + 'body')
        styles = ET.fromstring(package.read('word/styles.xml'))
        defaults = styles.find(W + 'docDefaults')
        if defaults is not None:
            assert not any(enabled(e) for tag in ('b', 'i') for e in defaults.iter(W + tag))
        normal = [e for e in styles.findall(W + 'style') if e.get(W + 'styleId') == 'Normal']
        for style in normal:
            assert not any(enabled(e) for tag in ('b', 'i') for e in style.iter(W + tag))
        paragraphs = body.findall(W + 'p')
        assert len(paragraphs) == 1 and body.find(W + 'tbl') is None
        paragraph = paragraphs[0]
        assert paragraph.find('./' + W + 'pPr/' + W + 'pStyle') is None
        text, bold, italic = '', [], []
        for run in paragraph.findall(W + 'r'):
            props = run.find(W + 'rPr')
            assert props is None or props.find(W + 'rStyle') is None
            contribution = ''.join(e.text or '' for e in run.findall(W + 't'))
            assert not any(run.find(W + t) is not None for t in ('tab', 'br', 'drawing', 'instrText'))
            indices = list(range(len(text), len(text) + len(contribution)))
            if props is not None and enabled(props.find(W + 'b')): bold += indices
            if props is not None and enabled(props.find(W + 'i')): italic += indices
            text += contribution
        assert text == TEXT
        assert (bold, italic) != (list(range(9, 13)), list(range(14, 20)))
        results.append({'platform': platform, 'sha256': hashlib.sha256(raw).hexdigest(),
                        'text': text, 'bold': bold, 'italic': italic,
                        'expectedBold': list(range(9, 13)), 'expectedItalic': list(range(14, 20)),
                        'originalFunctionalStatus': 'FAIL_ORDINARY_CONTROL_BEFORE_FAST_PAIR',
                        'independentObservationAudit': 'PASS', 'cause': 'NOT_ESTABLISHED'})
report = {'scope': 'Original ordinary-control files only; no new run or issue433 fast-pair acceptance',
          'platforms': results}
(ROOT / 'independent-xml-audit.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
print(json.dumps(report))
