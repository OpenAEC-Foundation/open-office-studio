"""Independent XML/ZIP checks and supporting pixel counts; no image edits or app control."""
import json
import hashlib
import sys
from pathlib import Path
import xml.etree.ElementTree as ET
import zipfile
from PIL import Image

root = Path(sys.argv[1]).resolve()
assert root.is_relative_to(Path('.local').resolve())
result = json.loads((root / 'results.json').read_text(encoding='utf-8'))
seed = json.loads(Path('docs/tests/writer-paste-performance-20261210/fixtures/manifest.json').read_text(encoding='utf-8'))['seed']
ns = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
audit = {'complete': result.get('complete') is True, 'cleanup': result.get('cleanup'), 'outputs': [], 'pixels': [],
         'limits': ['Pixel counts support manual image review; they are not OCR, content validation or a functional pass by themselves.',
                    'Timing is bounded by screenshot started/completed timestamps; old visible pages are excluded from new-final-page observations.']}
assert audit['complete'], 'Do not accept an incomplete run'
assert audit['cleanup'] == {'browserClosed': True, 'serverClosed': True}
for variant in result['variants']:
    assert variant['errors'] == [], variant['errors']
    outputs = [(variant['output'], 8)] + [(h, h['copies']) for h in variant.get('history', [])]
    for output, copies in outputs:
        assert copies in (4, 8)
        file = Path(output['path']).resolve()
        assert file.is_relative_to(root)
        digest = hashlib.sha256(file.read_bytes()).hexdigest()
        assert digest == output['sha256']
        with zipfile.ZipFile(file) as package:
            assert package.testzip() is None
            xml = ET.fromstring(package.read('word/document.xml'))
            text = ''.join(t.text or '' for t in xml.findall('.//w:body//w:t', ns))
            assert text == seed * copies, f'Unexpected XML text: {file}'
        audit['outputs'].append({'path': str(file), 'copies': copies, 'characters': len(text), 'sha256': digest, 'wellFormed': True, 'exact': True})
    last = variant['rounds'][2]
    settled_pages = last['samples'][-1]['pages']
    for sample in last['samples']:
        shot = sample.get('screenshot')
        if not shot:
            continue
        file = root / f"{variant['mode']}-round3-{shot['scheduled']}.png"
        with Image.open(file) as image:
            assert image.size == (1366, 900), 'Crop is qualified only for the fixed experiment viewport'
            pixels = list(image.convert('RGB').crop((405, 310, 978, 800)).getdata())
        dark = sum(r < 100 and g < 100 and b < 100 for r, g, b in pixels)
        red = sum(r > 150 and g < 130 and b < 130 and r > 1.5 * g for r, g, b in pixels)
        visible = [c['page'] for c in sample['canvases'] if c['visible']]
        audit['pixels'].append({'mode': variant['mode'], 'scheduledMs': shot['scheduled'],
                                'startedMsAfterPaste': shot['started'] - last['started'],
                                'completedMsAfterPaste': shot['completed'] - last['started'],
                                'publishedPages': sample['pages'], 'settledPages': settled_pages,
                                'visiblePages': visible, 'newFinalPageVisible': sample['pages'] == settled_pages and str(settled_pages - 1) in visible,
                                'darkPixels': dark, 'redPixels': red, 'imageSHA256': hashlib.sha256(file.read_bytes()).hexdigest()})
(root / 'independent-audit.json').write_bytes((json.dumps(audit, indent=2) + '\n').encode())
print(json.dumps({'outputsPASS': len(audit['outputs']), 'pixelObservations': len(audit['pixels']), 'audit': str(root / 'independent-audit.json')}))
