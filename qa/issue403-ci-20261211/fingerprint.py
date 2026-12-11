"""Exactly one separately owned read-only native launch, then normal close. Never a functional/init PASS."""
import importlib.util,json,os,pathlib,shutil,socket,subprocess,sys,time,traceback,tomllib
from urllib.request import Request,urlopen
from authority import load
from controller import ROOT,RESEARCH,OUT,file_hash,dump,source_gate,app_metadata
from processes import identity,same,running_elf
from driver_readiness import wait_ready,owner,inspect_driver
from driver_ownership import endpoint_check as bind_endpoints
sys.path.insert(0,str(RESEARCH))
from frontend import qualify_frontend
from policy import profile_snapshot
def load_stock():
    # Match the existing native consumer's exact trusted sibling-import environment.
    scripts=(ROOT/'scripts').resolve(strict=True);sys.path.insert(0,str(scripts))
    spec=importlib.util.spec_from_file_location('stock403',scripts/'proef-native-editorbatch.py');stock=importlib.util.module_from_spec(spec);spec.loader.exec_module(stock)
    closure={'proef-native-editorbatch.py':stock,'matrix_kenmerken.py':sys.modules['matrix_kenmerken'],'writer_glyphs.py':sys.modules['writer_glyphs'],'vergelijk_pakketten.py':sys.modules['matrix_kenmerken'].pakketten}
    witnesses={}
    for name,module in closure.items():
        actual=pathlib.Path(module.__file__).resolve(strict=True);assert actual==scripts/name,'Foreign stock helper module '+name
        witnesses['scripts/'+name]=file_hash(actual)
    return stock,witnesses

def main():
    p=load('qualify');source_gate(p);ledger=json.loads((OUT/'package-ledger.json').read_bytes())
    from index_contract import validate_package
    validate_package(ledger['frontend'],ledger,ROOT,p['request']['nonce'])
    tools=json.loads((OUT/'tools.json').read_bytes())
    for name in ['tauri-driver','WebKitWebDriver']:
        actual=pathlib.Path(shutil.which(name) or '').resolve(strict=True)
        assert str(actual)==tools[name]['path'] and file_hash(actual)['sha256']==tools[name]['sha256']
    out=OUT/'fingerprint';out.mkdir(exist_ok=False);app=pathlib.Path(ledger['installed']);assert file_hash(app)['sha256']==ledger['elfSha256']
    fixture=out/'input.pptx';shutil.copyfile(ROOT/'tests/fixtures/presentatie-403.pptx',fixture);source=file_hash(fixture)
    profile=pathlib.Path(os.environ['RUNNER_TEMP'])/('qa403-fingerprint-profile-'+p['request']['nonce']);profile.mkdir(exist_ok=False)
    receipts=out/'launcher-receipts';receipts.mkdir();prefs=profile/'config/org.openaec.office-studio.qa403';prefs.mkdir(parents=True)
    dump(prefs/'voorkeuren.json',{'taal':'en','updates':{'automatisch':False}})
    dump(out/'profile-before.json',profile_snapshot(profile,True))
    env={**os.environ,'XDG_CONFIG_HOME':str(profile/'config'),'XDG_DATA_HOME':str(profile/'data'),'XDG_CACHE_HOME':str(profile/'cache'),'OOS_403_APP':str(app),'OOS_403_ELF_SHA':ledger['elfSha256'],'OOS_403_RECEIPTS':str(receipts)}
    end=min(time.time()+170,p['qualifyEndMs']/1000);report=dict(functionalPass=False,tracePass=False,initPass=False,normalExit=False,driverClosed=False,frontendQualified=False,profile=str(profile))
    with socket.socket() as proxy,socket.socket() as backend:
        proxy.bind(('127.0.0.1',0));backend.bind(('127.0.0.1',0));port=proxy.getsockname()[1];native_port=backend.getsockname()[1]
    assert port!=native_port
    stock,report['importModules']=load_stock()
    class Driver(stock.WebKit):
        def vraag(self,method,path,data=None):
            remaining=end-time.time();assert remaining>0
            row=dict(method=method,path=path,data=data,atMs=int(time.time()*1000))
            try:
                req=Request(self.adres+path,method=method,headers={'Content-Type':'application/json'},data=None if data is None else json.dumps(data).encode())
                with urlopen(req,timeout=min(5,remaining)) as response:v=json.load(response)['value']
                row['ok']=True;return v
            except BaseException as e:row['error']=repr(e);raise
            finally:
                with (out/'protocol.jsonl').open('a') as f:f.write(json.dumps(row)+'\n')
    def wait(fn):
        while time.time()<end:
            x=fn()
            if x:return x
            time.sleep(.2)
        raise RuntimeError('Original fingerprint deadline')
    item=None;d=Driver(port,'');driver=None;driver_identity=None
    try:
        driver=subprocess.Popen([tools['tauri-driver']['path'],'--port',str(port),'--native-port',str(native_port),'--native-driver',tools['WebKitWebDriver']['path']],env=env,stdout=(out/'driver.stdout').open('xb'),stderr=(out/'driver.stderr').open('xb'))
        driver_identity=inspect_driver(driver.pid);assert driver_identity and driver_identity['uid']==os.getuid() and driver_identity['exe']==tools['tauri-driver']['path']
        report['driverIdentity']=driver_identity;report['driverPorts']=dict(proxy=port,native=native_port)
        report['runningDriverELF']=running_elf(driver_identity,pathlib.Path(tools['tauri-driver']['path']),tools['tauri-driver']['sha256'])
        endpoints=bind_endpoints(driver_identity,tools,p['request']['nonce'],port,native_port,end)
        def ready_record(row):
            with (out/'protocol.jsonl').open('a') as f:f.write(json.dumps(row)+'\n')
        report['readyStatus']=wait_ready(d.adres+'/status',driver,driver_identity,inspect_driver,end,lambda:bool(d.sessie),ready_record,endpoint_check=endpoints)
        created=d.vraag('POST','/session',{'capabilities':{'alwaysMatch':{'tauri:options':{'application':str(RESEARCH/'launcher.py'),'args':[str(fixture)]}}}});d.sessie='/session/'+created['sessionId']
        wait(lambda:d.js("return !!document.querySelector('[data-testid=pptx-slide-canvas]')"))
        actual=d.js("return {platform:navigator.platform,ua:navigator.userAgent,tauri:'__TAURI_INTERNALS__' in window}")
        assert actual['tauri'] and actual['platform']=='Linux x86_64' and 'AppleWebKit/' in actual['ua']
        milliseconds=min(5000,int((end-time.time())*1000)-500);assert milliseconds>0
        d.vraag('POST',d.sessie+'/timeouts',{'script':milliseconds})
        metadata=d.vraag('POST',d.sessie+'/execute/async',{'script':"const done=arguments[arguments.length-1];Promise.all(['plugin:app|identifier','plugin:app|version','plugin:app|tauri_version'].map(name=>window.__TAURI_INTERNALS__.invoke(name))).then(([identifier,version,tauriVersion])=>done({identifier,version,tauriVersion}),e=>done({error:String(e)}));",'args':[]})
        report['applicationMetadata']=metadata
        versions=[x['version'] for x in tomllib.loads((ROOT/'src-tauri/Cargo.lock').read_text())['package'] if x['name']=='tauri'];assert len(versions)==1
        app_metadata(metadata,versions[0])
        matches=[]
        for path in pathlib.Path('/proc').glob('[0-9]*'):
            try:
                if path.joinpath('exe').resolve()==app and os.fsencode(fixture) in path.joinpath('cmdline').read_bytes().split(b'\0'):matches.append(identity(path.name))
            except OSError:pass
        assert len(matches)==1 and matches[0];item=matches[0]
        actualenv=(pathlib.Path('/proc')/str(item['pid'])/'environ').read_bytes().split(b'\0')
        keys=['XDG_CONFIG_HOME','XDG_DATA_HOME','XDG_CACHE_HOME','OOS_SCOPE','GDK_BACKEND','LIBGL_ALWAYS_SOFTWARE','WEBKIT_DISABLE_DMABUF_RENDERER','TAURI_WEBVIEW_AUTOMATION','DISPLAY','XAUTHORITY','DBUS_SESSION_BUS_ADDRESS']
        for key in keys:assert os.fsencode(key+'='+env[key]) in actualenv
        report['actualEnvironment']={key:env[key] for key in keys}
        assert (pathlib.Path('/proc')/str(item['pid'])/'exe').resolve()==app and file_hash(app)['sha256']==ledger['elfSha256']
        report['runningELF']=running_elf(item,app,ledger['elfSha256'])
        def receipt():
            values=[json.loads(f.read_bytes()) for f in receipts.glob('*.json')];found=[v for v in values if v.get('pid')==item['pid']];assert len(found)<=1;return found[0] if found else None
        initial=wait(receipt);assert initial['state']=='running' and initial['command']==[str(app),str(fixture)]
        qualify_frontend(d,out,'readonly',item,end,ledger['frontend']);report['frontendQualified']=True
        report.update(actual,pid=item['pid'],identity=item,elfSha256=ledger['elfSha256'],launcherInitial=initial)
        # Only one close action, after actual source/ELF/UA/native bytes. No edit, key, Save or retry.
        close=d.js("const a=[...document.querySelectorAll('.office-vensterknop-sluiten')].filter(e=>e.isConnected&&e.getClientRects().length);if(a.length!==1)return null;const e=a[0],r=e.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2),h=document.elementFromPoint(x,y);if(!h||(h!==e&&!e.contains(h)))return null;return [x,y]")
        assert close and len(close)==2
        d.actie('pointer',[{'type':'pointerMove','x':close[0],'y':close[1]},{'type':'pointerDown','button':0},{'type':'pointerUp','button':0}])
        ended=wait(lambda:receipt() if receipt() and receipt().get('state')=='exited' else None)
        assert ended['exitCode']==0 and ended['normalExit'] and ended['forwardedSignals']==[] and ended['launcherPid']==initial['launcherPid']
        assert not same(identity(item['pid']),item);report.update(normalExit=True,launcherFinal=ended)
        assert file_hash(fixture)['sha256']==source['sha256']
    except BaseException as e:
        report['primaryError']=dict(message=str(e),stack=traceback.format_exc());dump(out/'report.json',report);raise
    finally:
        try:
            if d.sessie and not report['normalExit']:d.vraag('DELETE',d.sessie)
        except BaseException as e:report['sessionCleanupError']=repr(e)
        if driver:
            try:
                if driver.poll() is None:owner(driver,driver_identity,inspect_driver);driver.terminate()
                try:driver.wait(timeout=3)
                except subprocess.TimeoutExpired:owner(driver,driver_identity,inspect_driver);driver.kill();driver.wait(timeout=2)
                report['driverClosed']=driver.poll() is not None;report['driverExitCode']=driver.returncode
            except BaseException as e:report['driverCleanupError']=repr(e)
        if report['normalExit'] and report['driverClosed']:
            try:dump(out/'profile-after.json',profile_snapshot(profile,True))
            except BaseException as e:report['profileInventoryError']=repr(e)
        dump(out/'report.json',report)
    assert report['normalExit'] and report['driverClosed'] and not any(k in report for k in ['sessionCleanupError','driverCleanupError','profileInventoryError'])
if __name__=='__main__':main()
