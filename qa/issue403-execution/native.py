"""Exactly two real W3C UI arms; read-only trace export, no model setters."""
import argparse, contextlib, hashlib, importlib.util, json, os, pathlib, shutil, signal, socket, subprocess, sys, tempfile, time
from xml.etree import ElementTree as ET
from zipfile import ZipFile

SOURCE="d3177101ccf40e13a9a6ecbd8a3bf1a1b9e059b9fd4481d444e748933f435723"
BEFORE="3767aafa060420897ee6d2395e7e469ed382699dd4a84ac653f14144c4f971f4"
AFTER="6995def2651cac0c2dfdfe0f61f96629605bb54339e13c45129dec5a80d572ae"
def sha(b): return hashlib.sha256(b).hexdigest()
def dump(p,v): p.write_text(json.dumps(v,indent=2)+"\n")
def stop_driver(p):
    if p.poll() is None:
        p.terminate()
        try:p.wait(timeout=3)
        except subprocess.TimeoutExpired:p.kill();p.wait(timeout=2)
def inspect(p):
    with ZipFile(p) as z:
        assert z.testzip() is None
        root=ET.fromstring(z.read("ppt/slides/slide1.xml"))
        shapes=[(s.find("./{*}nvSpPr/{*}cNvPr").attrib,"".join(t.text or "" for t in s.findall(".//{*}t"))) for s in root.findall(".//{*}sp")]
        rels={n:sorted(tuple(sorted(e.attrib.items())) for e in ET.fromstring(z.read(n))) for n in z.namelist() if n.endswith(".rels")}
        return {"shapes":shapes,"rels":rels,"members":sorted(z.namelist())}
def verify_trace(t,minimum=2):
    assert t and t["enabled"] and t["complete"] and t["lost"]==0
    rows=t["rows"]; assert [r["seq"] for r in rows]==list(range(1,len(rows)+1))
    ready={r["fields"]["handle"] for r in rows if r["stage"]=="editor.ready"}
    saves=[r for r in rows if r["stage"]=="sdk.save.enter"]
    assert len(saves)>=minimum and all(r["owner"] in ready and not r["fields"]["disposed"] for r in saves)
    assert all(isinstance(r['fields'].get(k),str) and r['fields'][k] for r in saves for k in ('document','renderer'))
    assert not any(r["stage"].endswith(".error") for r in rows)
    for stage in ["sdk.save.exit","storage.prepare.exit","storage.serialize.exit","editor.flush.exit","shell.write.callback","native.write.enter","native.write.exit"]:
        assert sum(r["stage"]==stage for r in rows)>=minimum,stage
    joins=[]
    for start in [r for r in rows if r['stage']=='storage.serialize.enter']:
        end=next((r for r in rows if r['seq']>start['seq'] and r['stage']=='storage.serialize.exit' and r['owner']==start['owner']),None);assert end,'serialize exit missing'
        inner=[r for r in rows if start['seq']<r['seq']<end['seq']]
        enter=[r for r in inner if r['stage']=='sdk.save.enter'];leave=[r for r in inner if r['stage']=='sdk.save.exit'];assert len(enter)==len(leave)==1,'ambiguous SDK save calls'
        assert enter[0]['owner']==leave[0]['owner'] in ready and enter[0]['seq']<leave[0]['seq'] and leave[0]['fields']['bytes']>0
        flush=next(r for r in inner if r['stage']=='editor.flush.exit');assert flush['seq']<enter[0]['seq']
        write=next((r for r in rows if r['seq']>end['seq'] and r['stage']=='storage.write.exit' and r['owner']==start['owner']),None);assert write
        region=[r for r in rows if end['seq']<r['seq']<write['seq']]
        native_start=[r for r in region if r['stage']=='native.write.enter'];native_end=[r for r in region if r['stage']=='native.write.exit'];assert len(native_start)==len(native_end)==1
        assert native_start[0]['owner']==native_end[0]['owner'] and native_start[0]['seq']<native_end[0]['seq']
        assert any(r['stage']=='shell.write.callback' and r['owner']==start['owner'] and r['seq']<native_start[0]['seq'] for r in region)
        joins.append({'serialize':start['seq'],'sdkSave':enter[0]['seq'],'nativeWrite':native_start[0]['seq'],'storageOwner':start['owner'],'handle':enter[0]['owner']})
    assert len(joins)>=minimum
    return {"complete":True,"saveEntries":len(saves),"readyHandles":sorted(ready),'joins':joins}
def qualified_error(t):
    if not t or not t.get('enabled') or not t.get('complete') or t.get('lost')!=0:return False
    rows=t.get('rows',[]);ready={r.get('fields',{}).get('handle') for r in rows if r.get('stage')=='editor.ready'}
    if [r.get('seq') for r in rows]!=list(range(1,len(rows)+1)):return False
    for r in rows:
        error=r.get('error',{});stack=error.get('stack');message=(error.get('message','')+'\n'+stack).lower() if isinstance(stack,str) else ''
        if r.get('stage')!='sdk.save.error' or r.get('owner') not in ready or not isinstance(stack,str) or not stack.strip() or 'unreachable' not in message or 'savebytes' not in message:continue
        starts=[p for p in rows if p.get('stage')=='storage.serialize.enter' and p['seq']<r['seq']]
        if not starts:continue
        start=starts[-1];inner=[p for p in rows if start['seq']<p['seq']<r['seq']]
        calls=[p for p in inner if p.get('stage')=='sdk.save.enter']
        if len(calls)!=1 or calls[0].get('owner')!=r['owner'] or calls[0].get('fields',{}).get('disposed') is not False:continue
        if not all(isinstance(calls[0]['fields'].get(k),str) and calls[0]['fields'][k] for k in ('document','renderer')):continue
        if any(p.get('stage') in ('sdk.save.exit','storage.serialize.exit') for p in inner):continue
        if not any(p.get('stage')=='editor.flush.exit' and p['seq']<calls[0]['seq'] for p in inner):continue
        return True
    return False
def validate_document(path,source,digest,text):
    assert sha(path.read_bytes())==digest
    actual=inspect(path);expected=inspect(source);expected['shapes'][0]=(expected['shapes'][0][0],text);assert actual==expected;return actual

def main(a):
    assert sys.platform=="linux" and os.getenv("GITHUB_RUN_ID"),"Linux owned CI only"
    assert os.access(pathlib.Path(__file__).with_name('launcher.py'),os.X_OK),'Unfrozen launcher mode'
    out=a.output.resolve();out.mkdir(parents=True,exist_ok=False)
    app=a.app.resolve(strict=True); assert sha(app.read_bytes())==a.elf_sha
    fixture=a.app_root/"tests/fixtures/presentatie-403.pptx";assert sha(fixture.read_bytes())==SOURCE
    sys.path.insert(0,str(a.app_root/"scripts"));spec=importlib.util.spec_from_file_location("stock403",a.app_root/"scripts/proef-native-editorbatch.py");stock=importlib.util.module_from_spec(spec);spec.loader.exec_module(stock)
    report={"schema":"issue403-native-v1","passed":False,"verdict":"INCONCLUSIVE","arms":[],"processes":[],"normalExit":[],"errors":[]}
    owned=[];deadline=a.work_deadline_ms/1000
    signal.signal(signal.SIGTERM,lambda *_:(_ for _ in ()).throw(RuntimeError('work authority ended')))
    def wait(fn,label,seconds=45):
        end=min(time.time()+seconds,deadline)
        while time.time()<end:
            try:
                value=fn()
                if value:return value
            except (OSError,ValueError,ET.ParseError): pass
            time.sleep(.25)
        raise RuntimeError(label)
    def ident(pid):
        p=pathlib.Path('/proc')/str(pid)
        try:return {"pid":pid,"start":p.joinpath('stat').read_text().split(') ')[1].split()[19],"exe":str(p.joinpath('exe').resolve())}
        except OSError:return None
    def alive(item):return ident(item['pid'])==item
    try:
      with tempfile.TemporaryDirectory(prefix="qa403-native-"+os.environ['OOS_SCOPE']+"-") as temp:
        for armname,history in [("ordinary",False),("history",True)]:
          armout=out/armname;armout.mkdir();case=pathlib.Path(temp)/armname;case.mkdir();file=case/'source.pptx';shutil.copyfile(fixture,file);shutil.copyfile(file,armout/'original.pptx')
          receipts=armout/'launcher-receipts';receipts.mkdir()
          env=dict(os.environ,XDG_CONFIG_HOME=str(case/'config'),XDG_DATA_HOME=str(case/'data'),XDG_CACHE_HOME=str(case/'cache'),GDK_BACKEND='x11',LIBGL_ALWAYS_SOFTWARE='1',TAURI_WEBVIEW_AUTOMATION='true',WEBKIT_DISABLE_DMABUF_RENDERER='1',OOS_403_APP=str(app),OOS_403_ELF_SHA=a.elf_sha,OOS_403_RECEIPTS=str(receipts))
          prefs=case/'config/org.openaec.office-studio.qa403';prefs.mkdir(parents=True);dump(prefs/'voorkeuren.json',{'taal':'en','updates':{'automatisch':False}})
          with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
          with subprocess.Popen(['tauri-driver','--port',str(port)],env=env,stdout=(armout/'driver.stdout').open('wb'),stderr=(armout/'driver.stderr').open('wb')) as drv, contextlib.ExitStack() as driver_cleanup:
            driver_cleanup.callback(stop_driver,drv)
            class RecordedWebKit(stock.WebKit):
                def vraag(self,method,path,data=None):
                    row={'method':method,'path':path,'data':data,'atMs':int(time.time()*1000)}
                    try:
                        result=super().vraag(method,path,data);row['ok']=True
                        if not (isinstance(result,dict) and 'rows' in result):row['result']=result
                        return result
                    except Exception as e:row['ok']=False;row['error']=str(e);raise
                    finally:
                        with (armout/'protocol.jsonl').open('a') as f:f.write(json.dumps(row)+'\n')
            d=RecordedWebKit(port,'');wait(d.gereed,'driver readiness');arm={"name":armname,"history":history,"checkpoints":[]};report['arms'].append(arm)
            def trace():return d.js("return window.__OOS_QA_SAVE_TRACE__?.read() ?? null")
            def picture(name):d.screenshot(armout/(name+'.png'))
            def point(selector):return d.js("const e=[...document.querySelectorAll(arguments[0])].find(e=>e.getClientRects().length);if(!e)return null;const r=e.getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]",selector)
            def click(p,double=False):
                actions=[{'type':'pointerMove','x':p[0],'y':p[1]},{'type':'pointerDown','button':0},{'type':'pointerUp','button':0}]
                if double:actions += [{'type':'pause','duration':80},{'type':'pointerDown','button':0},{'type':'pointerUp','button':0}]
                d.actie('pointer',actions)
            @contextlib.contextmanager
            def session(label):
                caps={'tauri:options':{'application':str(pathlib.Path(__file__).with_name('launcher.py')),'args':[str(file)]}}
                created=d.vraag('POST','/session',{'capabilities':{'alwaysMatch':caps}});d.sessie='/session/'+created['sessionId'];item=None
                try:
                    wait(lambda:d.js("return !!document.querySelector('[data-testid=pptx-slide-canvas]')"),'canvas')
                    assert d.js("return [...document.scripts].some(s=>s.src.endsWith(arguments[0]))",a.entry),'Different native frontend'
                    assert d.js("return document.querySelector('.office-tab[aria-selected=true]')?.textContent.includes(arguments[0])",file.name)
                    fingerprint=d.js("return {platform:navigator.platform,ua:navigator.userAgent,tauri:'__TAURI_INTERNALS__' in window}");assert fingerprint['tauri'] and fingerprint['platform'].startswith('Linux') and 'AppleWebKit/' in fingerprint['ua'];arm['fingerprint']=fingerprint
                    matches=[]
                    for p in pathlib.Path('/proc').glob('[0-9]*'):
                        try:
                            if p.joinpath('exe').resolve()==app and os.fsencode(file) in p.joinpath('cmdline').read_bytes().split(b'\0'):matches.append(ident(int(p.name)))
                        except OSError:pass
                    assert len(matches)==1;item=matches[0];owned.append(item);report['processes'].append(item);dump(out/'live-owned.json',owned)
                    def launcher():
                        for receiptfile in receipts.glob('*.json'):
                            value=json.loads(receiptfile.read_bytes())
                            if value.get('pid')==item['pid']:return value
                        return None
                    initial=wait(lambda:launcher(),'owned launcher receipt');assert initial['state']=='running' and initial['command']==[str(app),str(file)]
                    t=wait(lambda:trace() if any(r['stage']=='editor.ready' for r in (trace() or {}).get('rows',[])) else None,'positive SDK/editor ready hook');assert t['enabled'] and t['complete'];yield
                    sealed=trace();assert sealed and sealed['enabled'] and sealed['complete'] and sealed['lost']==0
                    assert not any(row.get('error') for row in sealed['rows'])
                    if label=='edited':arm['sealedCoverage']=verify_trace(sealed,4 if history else 2)
                    dump(armout/(label+'-trace.json'),sealed);picture(label)
                    try:click(wait(lambda:point('.office-vensterknop-sluiten'),'close button'))
                    except Exception:
                        if alive(item):raise
                    wait(lambda:not alive(item),'normal PID exit',15)
                    ended=wait(lambda:launcher() if launcher() and launcher()['state']=='exited' else None,'actual child wait receipt',5);assert ended['exitCode']==0 and ended['normalExit'] and ended['forwardedSignals']==[] and ended['launcherPid']==initial['launcherPid'];report['normalExit'].append({'identity':item,'actualWait':ended})
                except BaseException:
                    try:dump(armout/(label+'-failure-trace.json'),trace());picture(label+'-failure')
                    except Exception as capture:report['errors'].append('capture: '+str(capture))
                    if file.exists():shutil.copyfile(file,armout/(label+'-failure-last-disk.pptx'))
                    raise
                finally:
                    try:d.vraag('DELETE',d.sessie)
                    except Exception:pass
                    d.sessie=''
            def saved(label,digest,text):
                def check():
                    t=trace();assert t and t['enabled'] and t['complete'] and t['lost']==0,'Incomplete trace'
                    if qualified_error(t) or any(r['stage']=='storage.error' for r in t['rows']):raise RuntimeError('First actual save error; stop without retry')
                    if sha(file.read_bytes())!=digest:return False
                    return d.js("const t=document.querySelector('.office-tab[aria-selected=true]');return !!t&&!t.classList.contains('is-gewijzigd')&&![...document.querySelectorAll('[role=dialog]')].some(e=>e.getClientRects().length)")
                wait(check,'actual saved checkpoint '+label);path=armout/(label+'.pptx');shutil.copyfile(file,path);actual=validate_document(path,fixture,digest,text);arm['checkpoints'].append({'label':label,'sha256':digest,'independentXML':actual})
            with session('edited'):
                geom=wait(lambda:d.js("const c=document.querySelector('[data-testid=pptx-slide-canvas]');if(!c)return null;const r=c.getBoundingClientRect();return [Math.round(r.x+r.width*.31125),Math.round(r.y+r.height*.417824)]"),'title geometry');click(geom,True)
                assert d.js("return document.activeElement?.getAttribute('role')")=='application'
                d.toetsen('\ue011');d.toetsen('\ue010');d.toetsen('s',ctrl=True);saved('before',BEFORE,'Een mooi woord')
                d.toetsen('\ue003',ctrl=True);d.toetsen('s',ctrl=True);saved('deleted',AFTER,'Een mooi ')
                if history:
                    for key,label,digest,text in [('z','undo',BEFORE,'Een mooi woord'),('y','redo',AFTER,'Een mooi ')]:d.toetsen(key,ctrl=True);d.toetsen('s',ctrl=True);saved(label,digest,text)
                arm['traceCoverage']=verify_trace(trace(),4 if history else 2)
            prior=report['processes'][-1]
            with session('reopened'):
                assert report['processes'][-1]['pid']!=prior['pid'];assert sha(file.read_bytes())==AFTER;assert inspect(file)['shapes'][0][1]=='Een mooi '
                visible=' '.join(stock.lees_scherm(d,armout/'fresh-visible.png').casefold().split());assert 'een mooi' in visible and 'een mooi woord' not in visible
                shutil.copyfile(file,armout/'fresh-reopen.pptx');arm['freshPID']=report['processes'][-1]
            drv.terminate();drv.wait(timeout=5)
        report['passed']=True;report['verdict']='NOT_REPRODUCED'
    except BaseException as e:
        report['errors'].append(str(e))
        traces=[]
        for p in out.glob('*/*failure-trace.json'):
            try:traces.append(json.loads(p.read_bytes()))
            except Exception:pass
        if any(qualified_error(t) for t in traces):report['verdict']='QUALIFIED_SERIALIZER_FAILURE'
    finally:
        for item in owned:
            if alive(item):
                os.kill(item['pid'],signal.SIGTERM)
                end=time.time()+3
                while alive(item) and time.time()<end:time.sleep(.1)
                if alive(item):os.kill(item['pid'],signal.SIGKILL)
        report['ownProcessesClosed']=all(not alive(i) for i in owned);report['sourceUnchanged']=sha(fixture.read_bytes())==SOURCE;dump(out/'native-report.json',report)
    return 0 if report['passed'] and report['ownProcessesClosed'] and report['sourceUnchanged'] else 1

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--app-root',type=pathlib.Path,required=True);p.add_argument('--app',type=pathlib.Path,required=True);p.add_argument('--elf-sha',required=True);p.add_argument('--entry',required=True);p.add_argument('--output',type=pathlib.Path,required=True);p.add_argument('--work-deadline-ms',type=int,required=True);sys.exit(main(p.parse_args()))
