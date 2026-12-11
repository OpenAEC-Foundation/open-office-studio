"""Read retained native output only; no application or SDK initialization."""
import sys
sys.dont_write_bytecode = True
import hashlib, importlib.util, json, pathlib, xml.etree.ElementTree as ET, zipfile

HERE=pathlib.Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('offline_package_reader',HERE.parent/'runtime-audit.py')
reader=importlib.util.module_from_spec(spec);spec.loader.exec_module(reader)
rows=[]
expected={
 '435-delayed-rich-control.docx':('CONTROL:BOLD ITALIC tail',list(range(8,12)),list(range(13,19))),
 '435-keep-text-native.docx':('BOLD ITALIC tail',[],[]),
 '435-input-driver-failed.docx':('CONTROL: CONTROL: ',[],[]),
}
for name,(text,bold,italic) in expected.items():
    raw=(HERE/'raw'/name).read_bytes();p=reader.package(raw,True)
    assert p['paragraphs']==[{'text':text,'bold':bold,'italic':italic}]
    z=zipfile.ZipFile(HERE/'raw'/name);doc=ET.fromstring(z.read('word/document.xml'));styles=ET.fromstring(z.read('word/styles.xml'))
    runs=[]
    for r in doc.findall('.//w:body/w:p//w:r',reader.NS):
        props=r.find('w:rPr',reader.NS);fonts=None if props is None else props.find('w:rFonts',reader.NS)
        size=None if props is None else props.find('w:sz',reader.NS)
        runs.append({'text':''.join(t.text or '' for t in r.findall('w:t',reader.NS)),
                     'explicitFonts':None if fonts is None else {k.split('}')[-1]:v for k,v in fonts.attrib.items()},
                     'explicitHalfPointSize':None if size is None else size.get(reader.W+'val')})
    default=styles.find('w:docDefaults/w:rPrDefault/w:rPr/w:sz',reader.NS)
    rows.append({'name':name,**p,'characters':len(text),'runs':runs,
                 'defaultHalfPointSize':None if default is None else default.get(reader.W+'val')})
result={'status':'PASS_BOUNDED_RETAINED_OUTPUTS_ONLY',
 'claimedAppSource':'55944b6442c90074f53e9c02659993582a575710','claimedAppTree':'daa88666552ce6194da294643d77d0e9c0b1616a',
 'independentExecutableIdentity':'PENDING_OWNER_EVIDENCE','cleanup':'PENDING_OWNER_EVIDENCE',
 'documents':rows,
 'classifications':{'435-delayed-rich-control.docx':'Delayed ordinary rich control; not immediate435 acceptance',
                    '435-keep-text-native.docx':'No-prefix native Keep Text Only output: exact text and absent effective b/i',
                    '435-input-driver-failed.docx':'Delivery-failed duplicated prefix, not a product cause or an accepted paste'},
 'imageReview':[
  {'name':'delayed-prefix-rich-control.jpg','observed':'Visible CONTROL:BOLD ITALIC tail without prefix space. Mouse highlight partly covers the prefix; saved XML is the precise character/style oracle.'},
  {'name':'no-prefix-rich-before-options.jpg','observed':'Visible no-prefix BOLD/ITALIC rich contribution and Paste Options; toolbar shows Times New Roman, size11.'},
  {'name':'no-prefix-after-keep-text.jpg','observed':'Same phrase visibly plain; toolbar shows Cambria, size11.'}],
 'fontSizeLimits':['Delayed rich output has explicit Times New Roman for pasted runs; retained Keep Text output has explicit Cambria.',
  'Both documents have default half-point size22 and no explicit run-size override. The images also show11, so no distinguishing size-reset test is proved.',
  'The no-prefix before-options state has a retained image but no paired saved DOCX in this intake. No clipboard HTML/font readback, pixel-font measurement or general source-format preservation is established.',
  'Pure conditional SDK after-insert evidence is not substituted for the actual native HTML clipboard route.'],
 'execution':'Offline ZIP/XML/image audit only. No GUI, clipboard, browser, SDK, CI, host, input or download by this reviewer.'}
(HERE/'audit.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'status':result['status'],'documents':[{k:r[k] for k in ['name','sha256','characters','paragraphs']} for r in rows]}))
