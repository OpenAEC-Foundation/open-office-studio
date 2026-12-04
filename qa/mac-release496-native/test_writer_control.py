"""Retained OCR and independent XML/synthetic call ledgers; no Mac input pass."""
import copy,hashlib,io,json,tempfile,unittest,zipfile
from pathlib import Path
from unittest.mock import patch
from acquisition import original_target,NoExactCandidate
from test_acquisition import TARGET,legacy,ocr,HERE
from oracles import writer_endpoint
from native import Session

def retained():return json.loads((HERE/'fixtures/body-038-47327040805.ocr.json').read_bytes())
def auxiliary():return copy.deepcopy(next(n for n in retained()['observations'] if n['normalizedBottomLeft']['y']<0))
def provenance():return dict(ocrSha256='a'*64,capturedUTCSeconds=1800000000.)
def select(raw,expected='Een mooi woord',**kwargs):
    return original_target(raw,kwargs.pop('snapshot',legacy()),1993,raw['imageSha256'],expected,TARGET,**kwargs)
def docx(body):
    stream=io.BytesIO()
    with zipfile.ZipFile(stream,'w') as z:z.writestr('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'</w:body></w:document>')
    return stream.getvalue()
PARAGRAPH='<w:p><w:r><w:t>Een mooi woord</w:t></w:r></w:p>'

class FixedWriterOCR(unittest.TestCase):
    def test_retained038_remains_wrong_body_not_a_repaired_pass(self):
        raw=retained();before=copy.deepcopy(raw);diags=[]
        with self.assertRaises(NoExactCandidate):select(raw,'Een mooi woor',diagnostics=diags,provenance=provenance())
        self.assertEqual(raw,before);self.assertEqual(len(diags),1)
        d=diags[0];self.assertEqual(d['rawObservation'],auxiliary());self.assertLess(d['rawObservation']['normalizedBottomLeft']['y'],0)
        self.assertFalse(d['actionAuthority']);self.assertFalse(d['inputPointAuthority']);self.assertFalse(d['coordinatesModified'])
        self.assertEqual(d['originalImageSha256'],raw['imageSha256']);self.assertEqual(d['originalOcrSha256'],'a'*64)
        self.assertTrue(any(n['text']=='Een moi woord' for n in raw['observations']))

    def test_good_body_plus_auxiliary_uses_only_original_body_target(self):
        raw=ocr('021');raw['observations'].append(auxiliary());before=copy.deepcopy(raw);diags=[]
        target=select(raw,diagnostics=diags,provenance=provenance())
        self.assertEqual(target['text'],'Een mooi woord');self.assertEqual(raw,before);self.assertEqual(len(diags),1)
        self.assertLess(target['point']['y'],673);self.assertGreater(diags[0]['bodyROIFromCurrentNativeWindow']['height'],0)

    def test_all_known_or_exact_candidates_classified_before_bounds_and_confidence(self):
        for text in ['Een mooi woord','Een mooi woor','Een mooi']:
            for confidence in [1,.1]:
                raw=ocr('021');bad=auxiliary();bad.update(text=text,confidence=confidence);raw['observations'].append(bad)
                with self.subTest(text=text,confidence=confidence),self.assertRaises(PermissionError):select(raw,diagnostics=[],provenance=provenance())

    def test_other_body_state_outside_body_is_hard_failure_not_zero_miss(self):
        raw=retained();row=next(n for n in raw['observations'] if n['text']=='Een moi woord');row['text']='Een mooi'
        with self.assertRaises(PermissionError) as caught:select(raw,'Een mooi woor',diagnostics=[],provenance=provenance())
        self.assertNotIsInstance(caught.exception,NoExactCandidate)

    def test_only_finite_positive_bounded_bottom_status_intersection(self):
        mutations=[dict(x=-.2,y=.5),dict(x=1.1),dict(y=-.2),dict(y=.98),dict(width=1.1),
                   dict(height=0),dict(width=-1),dict(x=float('inf')),dict(y=float('nan')),
                   dict(y=-.001,height=.1)]  # final box intersects body
        for values in mutations:
            raw=ocr('021');bad=auxiliary();bad['normalizedBottomLeft'].update(values);raw['observations'].append(bad)
            with self.subTest(values=values),self.assertRaises(PermissionError):select(raw,diagnostics=[],provenance=provenance())

    def test_bottom_status_region_requires_actual_window_intersection(self):
        raw=ocr('021');bad=auxiliary();bad['normalizedBottomLeft'].update(y=-.1,height=.01);raw['observations'].append(bad)
        with self.assertRaisesRegex(PermissionError,'region'):select(raw,diagnostics=[],provenance=provenance())

    def test_diagnostic_provenance_and_collector_are_mandatory(self):
        for d,p in [(None,provenance()),([],None),([],{**provenance(),'ocrSha256':'bad'}),([],{**provenance(),'capturedUTCSeconds':float('nan')})]:
            raw=ocr('021');raw['observations'].append(auxiliary())
            with self.assertRaisesRegex(PermissionError,'Unbound'):select(raw,diagnostics=d,provenance=p)

    def test_current_native_window_drives_roi_not_old038_absolute_coordinates(self):
        raw=ocr('021');raw['observations'].append(auxiliary());s=legacy();s['mainDisplay']['bounds'].update(Width=1400,Height=1000)
        s['ownedScreenWindows'][0]['bounds'].update(X=100,Y=100);diags=[]
        select(raw,snapshot=s,diagnostics=diags,provenance=provenance())
        self.assertEqual(diags[0]['bodyROIFromCurrentNativeWindow'],dict(x=100,y=335,width=1024,height=407))

    def test_word_channel_cannot_replace_or_authorize_fixed_phrase_interaction(self):
        raw=ocr('024');raw['wordObservations']=[copy.deepcopy(next(n for n in ocr('021')['observations'] if n['text']=='Een mooi woord'))]
        with self.assertRaises(NoExactCandidate):select(raw)
        with self.assertRaisesRegex(PermissionError,'mode'):select(raw,'woord')

    def test_corrupt_hash_and_mode_never_become_diagnostics(self):
        for field,value in [('imageModified',True),('editorInputSent',True),('confidence',float('inf'))]:
            raw=ocr('021');bad=auxiliary();raw['observations'].append(bad)
            if field=='confidence':bad[field]=value
            else:raw[field]=value
            with self.assertRaises(PermissionError):select(raw,diagnostics=[],provenance=provenance())

class WriterEndpoint(unittest.TestCase):
    def test_one_paragraph_shape_is_independent_xml_not_cursor_ack(self):
        raw=docx(PARAGRAPH);r=writer_endpoint(raw);self.assertEqual((r['characters'],r['paragraphs'],r['tables']),(14,1,0))
        self.assertEqual(r['fileSha256'],hashlib.sha256(raw).hexdigest())
    def test_extra_paragraph_table_or_controls_and_changed_text_refused(self):
        for body in [PARAGRAPH+'<w:p/>',PARAGRAPH+'<w:tbl/>',PARAGRAPH+'<w:altChunk/>',PARAGRAPH.replace('</w:r>','<w:tab/></w:r>'),
                     PARAGRAPH.replace('</w:r>','<w:br/></w:r>'),PARAGRAPH.replace('</w:r>','<w:cr/></w:r>'),
                     PARAGRAPH.replace('mooi','moi')]:
            with self.subTest(body=body),self.assertRaises(ValueError):writer_endpoint(docx(body))
    def test_duplicate_xml_part_refused(self):
        data=io.BytesIO(docx(PARAGRAPH))
        import warnings
        with warnings.catch_warnings():
            warnings.simplefilter('ignore')
            with zipfile.ZipFile(data,'a') as z:z.writestr('word/document.xml','ignored')
        with self.assertRaisesRegex(ValueError,'Duplicate'):writer_endpoint(data.getvalue())
    def test_exact_frozen_source_fixture(self):
        raw=(HERE/'fixtures/writer-preflight-460c.docx').read_bytes();r=writer_endpoint(raw)
        self.assertEqual(r['fileSha256'],r['sourceFixtureSha256'])
        self.assertEqual(r['xmlSha256'],'263c2bfa0c6faa3238b48cace18961d603c1085faf65337cc3db005059d0e7ab')

class DriverOrder(unittest.TestCase):
    def run_case(self,fail=None):
        temp=tempfile.TemporaryDirectory();self.addCleanup(temp.cleanup);p=Path(temp.name)/'Mac496 Writer.docx';p.write_bytes(docx(PARAGRAPH))
        s=Session.__new__(Session);s.proof=Path(temp.name);s.events=[];s.current=0
        def launch(document,kind):s.current+=1;s.events.append(('launch',s.current));return s.current
        def act(action,expected):s.events.append(('act',action,expected))
        def save(expected,stage):
            s.events.append(('save',stage,expected))
            if stage==fail:raise ValueError('Synthetic independent oracle refusal')
            p.write_bytes(docx(PARAGRAPH.replace('Een mooi woord',expected)))
            return dict(fileSha256=hashlib.sha256(p.read_bytes()).hexdigest())
        s.launch=launch;s.act=act;s.save=save;s.quit=lambda text:s.events.append(('quit',text));s.body=lambda text:s.events.append(('body',text))
        try:s.document_case(p,'writer')
        except ValueError:
            if not fail:raise
        return s.events
    def test_ordinary_save_history_normal_quit_newpid_before_option(self):
        events=self.run_case();option=events.index(('act','option-backspace','Een mooi woord'))
        prior=events[:option]
        self.assertEqual([e[1] for e in prior if e[0]=='save'],['ordinary-delete','preflight-undo','preflight-redo','preflight-final-undo'])
        self.assertIn(('quit','Een mooi woord'),prior);self.assertIn(('launch',2),prior)
        self.assertEqual([e[1] for e in events if e[0]=='act' and e[1] in ['line-end','document-end']],['document-end','document-end'])
    def test_each_failed_ordinary_checkpoint_blocks_option(self):
        for stage in ['ordinary-delete','preflight-undo','preflight-redo','preflight-final-undo']:
            events=self.run_case(stage)
            with self.subTest(stage=stage):self.assertNotIn(('act','option-backspace','Een mooi woord'),events)
    def test_swift_key_allowlist_and_document_hash_fences(self):
        source=(HERE/'input/NativeInput.swift').read_text(encoding='utf-8')
        self.assertIn('(125, [55])',source);self.assertNotIn('(124, [55])',source)
        self.assertIn('try writerEndpointUnchanged(request,document:doc)',source)
        self.assertIn('try writerEndpointUnchanged(request)\n',source)
        self.assertIn('check["action"] = request["context"] as? String == "feedback" ? "type-feedback" : "backspace"',source)

if __name__=='__main__':unittest.main()
