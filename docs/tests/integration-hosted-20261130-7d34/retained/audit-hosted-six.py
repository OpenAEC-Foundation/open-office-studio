import pathlib,json,hashlib,zipfile,xml.etree.ElementTree as ET,subprocess
root=pathlib.Path(__file__).resolve().parent.parent
source='7d34e682694dd5c9f4afaf525abd1627863e9883';tree='5a2a8a1008183a8c88ad7f7fcdbfba9fd211f064';sha=lambda b:hashlib.sha256(b).hexdigest();ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main','p':'http://schemas.openxmlformats.org/presentationml/2006/main','a':'http://schemas.openxmlformats.org/drawingml/2006/main'}
products={'office':'Open Office Studio','writer':'Open Writer Studio','spreadsheet':'Open Spreadsheet Studio','presentation':'Open Presentation Studio','email':'Open Email Studio','notition':'Open Notition Studio'}
rows=[];cases=[];totalPosts=0
for key,product in products.items():
 out=root/('.local/hosted-suite-proof-attempt2' if key=='office' else '.local/hosted-'+key+'-proof');file=out/'report.json';r=json.loads(file.read_bytes());p=r['packages'][0]
 assert r['source']==source and r['tree']==tree and r['version']=='2026.48.2' and p['key']==key and p['route']=='/office/' and p['passed']
 assert not r['errors'] and not r['blockedExternal'] and not r['liveFeedbackPost'] and not r['native'];assert len(r['mockRequests'])==1
 request=r['mockRequests'][0];body=request['body'];assert request['url']=='https://open-feedback-studio.pages.dev/api/private-feedback' and request['method']=='POST'
 assert set(body)=={'app','appVersion','category','message','website'} and body['app']=='open-office-studio' and body['appVersion']=='2026.48.2';assert body['message']=='Hosted private feedback\n\nSynthetic intercepted integration check only. No real inbox submission.\n\nProduct: '+product+'\nPlatform: Windows · browser';totalPosts+=1
 assert p['feedback']['buttonCount']==1 and p['feedback']['privateMockRequests']==1 and not p['feedback']['livePost'];assert p['feedback']['context']==product+' · 2026.48.2 · Windows · browser'
 receipt=root/('.local/hosted-'+key+'-7d34-20261130.build.json');data=receipt.read_bytes();b=json.loads(data);assert sha(data)==p['receiptSha256'] and b['source']==source and b['tree']==tree and b['route']=='/office/' and b['base']=='./' and len(b['files'])>0
 rows.append({'key':key,'product':product,'reportSha256':sha(file.read_bytes()),'receiptSha256':sha(data),'builtFiles':len(b['files']),'browserPids':p['browserPids'],'gracefulBrowserCloses':p['gracefulBrowserCloses'],'privateMockPosts':1})
 if key=='office':
  assert len(p['cases'])==17 and len(set(p['browserPids']))==3 and p['gracefulBrowserCloses']==3
  for case in p['cases']:
   path=pathlib.Path(case['file']);content=path.read_bytes();assert sha(content)==case['sha256'] and len(content)==case['bytes']
   with zipfile.ZipFile(path) as z:
    assert z.testzip() is None
    if case['kind']=='writer':
     t=ET.fromstring(z.read('word/document.xml'));actual=''.join(x.text or '' for x in t.findall('.//w:t',ns));assert not t.findall('.//w:tbl',ns)
    else:
     t=ET.fromstring(z.read('ppt/slides/slide1.xml'));shapes=t.findall('.//p:sp',ns);assert len(shapes)==2;actual=''.join(x.text or '' for x in shapes[0].findall('.//a:t',ns))
   assert actual==case['actual']==case['expected'];cases.append({'name':case['name'],'kind':case['kind'],'text':actual,'sha256':case['sha256']})
 else:assert len(p['cases'])==0 and len(p['browserPids'])==1 and p['gracefulBrowserCloses']==1
 assert r['cleanup']==['owned browser close completed','owned static server closed']
assert totalPosts==6
assert sha((root/'docs/tests/integration-product-20261130/reviews/397.json').read_bytes())=='e29a355e749dde7e778a45c43377d0666c463d991449689b1ca689c1db8c7f22'
result={'status':'PASS_LOCAL_WINDOWS_PRODUCTION_HOSTED_OFFICE_AND_FIVE_FRONTEND_CONTEXTS','source':source,'tree':tree,'version':'2026.48.2','route':'/office/','packages':rows,'savedCases':cases,'privateMockPosts':totalPosts,'liveBackendValidated':False,'actualNative':False,'database':'NOT_ALLOCATED_OPEN','initialDriverFailPreserved':sha((root/'.local/hosted-suite-proof-attempt1/report.json').read_bytes()),'limits':['local production relative-base route, not remotely deployed iframe/opaque sandbox','no live feedback POST/storage or native app full-quit acceptance','standalone frontend context only, not installer/package acceptance'],'sourceFunctionFilesChanged':False}
file=root/'.local/hosted-six-independent-audit.json';file.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'status':result['status'],'savedFiles':len(cases),'packages':len(rows),'sha256':sha(file.read_bytes())}))

