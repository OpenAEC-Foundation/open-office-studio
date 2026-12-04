"""Pure ZIP/XML and package-contract negatives. No app, dpkg, host or download."""
from pathlib import Path
import json,tarfile,tempfile,zipfile,importlib.util
from xml.etree import ElementTree as E
def module(name):
 spec=importlib.util.spec_from_file_location(name,Path(__file__).with_name(name+'.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
o=module('oracle');intake=module('intake');source=Path(__file__).resolve().parents[2]/'qa/sxc-chord-render/fixtures/calcshapes-converted.xlsx';base=o.parts(source);assert o.check(source,source,'source')['objectLinksUnchanged']
with tempfile.TemporaryDirectory()as d:
 def output(name,stage='edited',change=None):
  parts=dict(base);sheet=E.fromstring(parts['xl/worksheets/sheet1.xml']);data=sheet.find(o.S+'sheetData');row=data.find(o.S+'row')
  if row is None:row=E.SubElement(data,o.S+'row',{'r':'1'})
  else:
   row=next((r for r in data if r.get('r')=='1'),None)
   if row is None:row=E.SubElement(data,o.S+'row',{'r':'1'})
  if stage in('preflight','edited','reopened'):
   c=E.SubElement(row,o.S+'c',{'r':'H1','t':'inlineStr'});s=E.SubElement(c,o.S+'is');E.SubElement(s,o.S+'t').text='QA380_PREFLIGHT'if stage=='preflight'else'QA_CHORD_380'
  if stage in('undo','edited','reopened'):
   c=E.SubElement(row,o.S+'c',{'r':'I1'});E.SubElement(c,o.S+'f').text='40+2';E.SubElement(c,o.S+'v').text='42'
  parts['xl/worksheets/sheet1.xml']=E.tostring(sheet,encoding='utf-8')
  if change:change(parts)
  p=Path(d)/(name+'.xlsx')
  with zipfile.ZipFile(p,'w',zipfile.ZIP_DEFLATED)as z:
   for n,b in parts.items():z.writestr(n,b)
  return p
 for stage in['preflight','undo','edited','reopened']:assert o.check(source,output(stage,stage),stage)['objectsUnchanged']
 def modify_cell(parts,address,key,value):
  root=E.fromstring(parts['xl/worksheets/sheet1.xml']);c=next(c for c in root.iter(o.S+'c')if c.get('r')==address)
  if key in('v','f'):c.find(o.S+key).text=value
  else:c.set(key,value)
  parts['xl/worksheets/sheet1.xml']=E.tostring(root,encoding='utf-8')
 def disconnect(parts):
  root=E.fromstring(parts['xl/worksheets/sheet1.xml'])
  for e in list(root):
   if e.tag.split('}')[-1]=='drawing':root.remove(e)
  parts['xl/worksheets/sheet1.xml']=E.tostring(root,encoding='utf-8')
 mutations={'wrongFormula':lambda p:modify_cell(p,'I1','f','40+3'),'wrongCache':lambda p:modify_cell(p,'I1','v','43'),'originalCellStyle':lambda p:modify_cell(p,'C13','s','99'),'objectXML':lambda p:p.__setitem__('xl/drawings/drawing1.xml',p['xl/drawings/drawing1.xml'].replace(b'7798761',b'7798762')),'addedImage':lambda p:p.__setitem__('xl/media/replacement.png',b'fakeflattened'),'styleBytes':lambda p:p.__setitem__('xl/styles.xml',p['xl/styles.xml']+b' '),'disconnectedObject':disconnect}
 for name,change in mutations.items():
  try:o.check(source,output(name,change=change),'edited')
  except AssertionError:pass
  else:raise AssertionError(name+'accepted')
p=json.loads(Path(__file__).with_name('plan.json').read_bytes())['release'];a={'id':p['assetId'],'name':p['assetName'],'size':p['bytes'],'digest':'sha256:'+p['sha256'],'state':'uploaded','created_at':p['createdAt'],'updated_at':p['updatedAt']};intake.validate_asset(a,p)
for change in [{'id':1},{'size':1},{'name':'other.deb'},{'digest':'sha256:'+'0'*64},{'state':'new'},{'updated_at':'2099-01-01T00:00:00Z'}]:
 try:intake.validate_asset({**a,**change},p)
 except AssertionError:pass
 else:raise AssertionError('Asset mismatch accepted')
normal=tarfile.TarInfo('usr/bin/open-office-studio');intake.validate_tar([normal])
for name,type_,target,mode in [('../escape',tarfile.REGTYPE,'',0o644),('/absolute',tarfile.REGTYPE,'',0o644),('usr/x',tarfile.SYMTYPE,'/outside',0o777),('usr/x',tarfile.SYMTYPE,'../../outside',0o777),('usr/x',tarfile.CHRTYPE,'',0o644),('usr/x',tarfile.REGTYPE,'',0o4755)]:
 m=tarfile.TarInfo(name);m.type=type_;m.linkname=target;m.mode=mode
 try:intake.validate_tar([m])
 except AssertionError:pass
 else:raise AssertionError('Unsafe tar accepted')
print('PASS pure XLSX source+4stages/7mutants,6asset mismatches,6unsafe tar guards; no native execution')
