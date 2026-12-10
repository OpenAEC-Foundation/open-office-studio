"""Independent XML/ZIP checks and supporting pixel counts; no image edits or app control."""
import json
import hashlib
import sys
from pathlib import Path
import xml.etree.ElementTree as ET
import zipfile
from urllib.parse import urljoin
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
assert not result.get('deadlineExceeded') and not result.get('failure') and not result.get('cleanupError')
assert audit['cleanup'] == {'browserClosed': True, 'serverClosed': True}
profile = result.get('comparisonProfile')
materialization = None
if profile:
    assert profile['role'] in ('A', 'B') and profile['modes'] == ['default']
    assert profile['engineProfile'] is False and profile['historyChecks'] is True
    assert profile['rootReceiptSHA256'] == '4b1fcf2264e19cb5f2e3a01eea557b93568383838f8f1e5c2ab8ab2beee21ff5'
    supervisor = json.loads(Path(f".local/writer-ab-{profile['label']}.supervisor.json").read_text(encoding='utf-8'))
    assert supervisor['status'] == 'PASS' and supervisor['ownedRootExitObserved'] is True
    assert not supervisor['timedOut'] and not supervisor['cancelled'] and not supervisor['outputLimit']
    assert supervisor['ownedChildPid'] == profile['childPid'] and supervisor['supervisorPid'] == profile['supervisorPid']
    assert supervisor['startedEpochMs'] == result['allocation']['startedEpochMs']
    assert supervisor['finishedEpochMs'] <= supervisor['deadlineEpochMs']
    assert supervisor['deadlineEpochMs'] - supervisor['startedEpochMs'] <= 150000
    receipt_bytes = Path(profile['materializationReceiptPath']).read_bytes()
    assert hashlib.sha256(receipt_bytes).hexdigest() == profile['materializationReceiptSHA256']
    materialization = json.loads(receipt_bytes)
    assert materialization['complete'] is True
    assert materialization['qualification']['receiptSHA256'] == profile['rootReceiptSHA256']
    post = result['postRunBuildVerification']
    assert post['complete'] is True and post['materializationReceiptSHA256'] == profile['materializationReceiptSHA256']
    assert post['baselineClosureSHA256'] == materialization['baseline']['closureSHA256']
    assert post['candidateClosureSHA256'] == materialization['candidate']['closureSHA256']
    audit['comparisonSupervisor'] = supervisor
for variant in result['variants']:
    assert variant['errors'] == [], variant['errors']
    if materialization:
        assert [(h['key'], h['copies']) for h in variant['history']] == [('Control+z', 4), ('Control+y', 8)]
        for field in ('loadedKernels', 'reopenedKernels'):
            proof = variant[field]
            assert not proof['errors'] and len(proof['loaded']) == 2
            for role in ('edit', 'layout'):
                pin = materialization['baseline']['kernels'][role] if profile['role'] == 'A' else materialization['qualification']['receipt']['kernels'][role]
                loaded = next(r for r in proof['loaded'] if r['role'] == role)
                assert loaded['sha256'] == pin['sha256'] and loaded['bytes'] == pin['bytes'] and loaded['status'] == 200
                assert loaded['url'] == urljoin(result['origin'], materialization['baseline']['kernels'][role]['name'])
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
