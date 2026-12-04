"""Bounded same-native-origin reads, before any UI edit; no fetched code execution."""
import base64,hashlib,json,pathlib,time
from urllib.parse import urlsplit
from urllib.request import Request,urlopen
HERE=pathlib.Path(__file__).resolve().parent
INDEX_SHA='217021abf9dcebbd90e84031fa95c67fe2dcb668bf1f35cf8305d8cf83dc8230'
LITERAL='/assets/index-CYeeBMap.js'
sha=lambda b:hashlib.sha256(b).hexdigest()

def native_url(value):
    u=urlsplit(value);assert u.scheme=='tauri' and u.hostname=='localhost' and not u.port and not u.username and not u.password and not u.query and not u.fragment;return u

def validate(value,index,module,expected_module):
    assert value['ok'] and value['tauri'] and value['platform'].startswith('Linux') and 'AppleWebKit/' in value['ua']
    assert native_url(value['windowHref']).path in ('','/','/index.html')
    for key in ['indexURL','loadedURL','moduleURL']:native_url(value[key])
    assert value['indexURL']=='tauri://localhost/index.html'
    assert value['loadedLiteral']==value['indexLiteral']==LITERAL
    assert value['loadedURL']==value['moduleURL']=='tauri://localhost'+LITERAL
    assert len(index)==439 and sha(index)==INDEX_SHA;index.decode('utf-8',errors='strict')
    assert 0<len(module)<=8*1024*1024 and sha(module)==expected_module;module.decode('utf-8',errors='strict')

def qualify_frontend(driver,armout,label,identity,deadline):
    expected=(HERE/'expected-index.html').read_bytes();assert len(expected)==439 and sha(expected)==INDEX_SHA
    manifest=json.loads((HERE/'producer-frontend.json').read_bytes());expected_module=manifest[LITERAL[1:]]
    milliseconds=min(20000,int((deadline-time.time())*1000)-1500);assert milliseconds>1000,'frontend authority expired'
    script=(HERE/'frontend.js').read_text(encoding='utf-8');contract={'indexBase64':base64.b64encode(expected).decode(),'moduleLiteral':LITERAL}
    def request(method,path,data):
        remaining=deadline-time.time();assert remaining>1
        raw=json.dumps(data).encode();req=Request(driver.adres+path,method=method,headers={'Content-Type':'application/json'},data=raw)
        with urlopen(req,timeout=min(25,remaining)) as response:return json.load(response)['value']
    request('POST',driver.sessie+'/timeouts',{'script':milliseconds+500})
    value=request('POST',driver.sessie+'/execute/async',{'script':script,'args':[contract,milliseconds]})
    receipt={k:v for k,v in value.items() if k not in ['indexBase64','moduleBase64']};receipt.update(windowPID=identity,deadline=deadline,readAt=time.time(),prebundleIndexSha256=manifest['index.html'])
    index=base64.b64decode(value.get('indexBase64',''),validate=True);module=base64.b64decode(value.get('moduleBase64',''),validate=True)
    for name,data in [('index',index),('module',module)]:
        if data:(armout/(label+'-actual-'+name+('.html' if name=='index' else '.js'))).write_bytes(data)
        receipt[name+'Sha256']=sha(data);receipt[name+'Bytes']=len(data)
    (armout/(label+'-frontend.json')).write_text(json.dumps(receipt,indent=2)+'\n')
    validate(value,index,module,expected_module);assert time.time()<deadline
