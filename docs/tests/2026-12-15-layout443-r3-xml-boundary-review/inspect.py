import pathlib,zipfile,hashlib,json,xml.etree.ElementTree as E,difflib,subprocess
r=pathlib.Path.cwd();q=r/'.local/layout443-r3';q.mkdir(exist_ok=True);cache=pathlib.Path('C:/Users/alper/Desktop/Documents/ChatGPT/code slaafjes/.local/integration-20261215/layout443-allocation3');sha=lambda b:hashlib.sha256(b).hexdigest();ns={'p':'http://schemas.openxmlformats.org/presentationml/2006/main','a':'http://schemas.openxmlformats.org/drawingml/2006/main','r':'http://schemas.openxmlformats.org/package/2006/relationships'}
def tree(n):return [n.tag,sorted(n.attrib.items()),n.text or '',n.tail or '',[tree(c) for c in n]]
def parse(b):return E.fromstring(b,parser=E.XMLParser(target=E.TreeBuilder(insert_comments=True,insert_pis=True)))
def title(root):return [s for s in root.findall('.//p:sp',ns) if s.find('.//p:cNvPr',ns).get('id')=='999'][0]
rows=[]
for ident in [16866333481,16867845667]:
 folder=cache/'artifacts'/str(ident);raw=(folder/'original-proof.zip').read_bytes();meta=json.loads((folder/'artifact.json').read_bytes());assert sha(raw)==meta['digest'].removeprefix('sha256:') and len(raw)==meta['size_in_bytes']
 with zipfile.ZipFile(folder/'original-proof.zip') as outer:
  assert outer.testzip() is None;names=outer.namelist();assert len(names)==len(set(names));get=lambda s:next(n for n in names if n.endswith(s));parts={};outputs={}
  for kind in ['baseline','edited']:
   b=outer.read(get('/case/'+kind+'.pptx'));outputs[kind]=dict(bytes=len(b),sha256=sha(b));(q/(str(ident)+'-'+kind+'.pptx')).write_bytes(b)
   import io
   with zipfile.ZipFile(io.BytesIO(b)) as z:assert z.testzip() is None;parts[kind]={n:z.read(n) for n in z.namelist()}
  assert parts['baseline'].keys()==parts['edited'].keys();changed=[p for p in parts['baseline'] if parts['baseline'][p]!=parts['edited'][p]];semantic=[]
  for name in changed:
   a,b=parts['baseline'][name],parts['edited'][name];(q/(str(ident)+'-'+name.replace('/','_')+'.diff')).write_text('\n'.join(difflib.unified_diff(a.decode().replace('><','>\n<').splitlines(),b.decode().replace('><','>\n<').splitlines(),fromfile='baseline',tofile='edited')),encoding='utf-8');semantic.append(dict(part=name,beforeSHA256=sha(a),afterSHA256=sha(b),attributeOrderIndependentTreeEqual=tree(parse(a))==tree(parse(b))))
  slide='ppt/slides/slide1.xml';a,b=parse(parts['baseline'][slide]),parse(parts['edited'][slide]);ta,tb=title(a),title(b);row=dict(artifact=ident,zipBytes=len(raw),zipSHA256=sha(raw),outputs=outputs,partCount=len(parts['baseline']),changed=semantic,titleBefore=E.tostring(ta,encoding='unicode'),titleAfter=E.tostring(tb,encoding='unicode'),titleTextsBefore=[x.text for x in ta.findall('.//a:t',ns)],titleTextsAfter=[x.text for x in tb.findall('.//a:t',ns)])
  # Classification only: remove precisely the observed inserted node and replace precise text, then compare complete XML trees with sorted attribute sets.
  t=ta.find('.//a:t',ns);t.text='Q'+t.text;body=tb.find('.//a:bodyPr',ns);auto=body.find('a:normAutofit',ns);row['newAutofit']=None if auto is None else dict(auto.attrib)
  if auto is not None:body.remove(auto)
  row['entireSlideEquivalentAfterOnlyQAndObservedAutofit']=tree(a)==tree(b)
  row['report']=json.loads(outer.read(get('/case/report.json')));rows.append(row)
(q/'inspection.json').write_text(json.dumps(rows,indent=2)+'\n',encoding='utf-8');print(json.dumps([{k:v for k,v in x.items() if k not in ['titleBefore','titleAfter','report']} for x in rows],indent=2))
