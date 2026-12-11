"""Exactly two real W3C UI arms; read-only trace export, no model setters."""
import argparse, contextlib, hashlib, importlib.util, json, os, pathlib, shutil, signal, socket, subprocess, sys, tempfile, time, traceback
from xml.etree import ElementTree as ET
from zipfile import ZipFile
from frontend import qualify_frontend
from policy import validate_request, read_after_terminal, profile_snapshot
from driver_provenance import qualify_driver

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
def trace_rows(t):
    assert t and t['enabled'] and t['complete'] and t['lost']==0
    rows=t['rows'];assert [r['seq'] for r in rows]==list(range(1,len(rows)+1));return rows

def one(rows,stage):
    found=[r for r in rows if r['stage']==stage];assert len(found)==1,'missing/ambiguous '+stage;return found[0]

def sdk_invocation(rows,start,end,failed=False):
    inner=[r for r in rows if start['seq']<r['seq']<end['seq']]
    flushin=one(inner,'editor.flush.enter');flushout=one(inner,'editor.flush.exit');editorin=one(inner,'editor.save.enter');call=one(inner,'sdk.save.enter')
    facade=flushin['owner'];assert isinstance(facade,str) and facade
    assert flushout['owner']==editorin['owner']==facade,'foreign wrapped API span'
    assert flushin['seq']<flushout['seq']<editorin['seq']<call['seq']
    proxy=flushin['fields'].get('handle');assert isinstance(proxy,str) and proxy
    handle=call['owner'];ready=one([r for r in rows if r['stage']=='editor.ready' and r['fields'].get('handle')==handle],'editor.ready')
    assert ready['seq']<flushin['seq'],'ready must precede invocation'
    assert isinstance(ready['owner'],str) and ready['owner']
    assert call['fields'].get('disposed') is False
    assert all(isinstance(call['fields'].get(k),str) and call['fields'][k] for k in ('document','renderer'))
    assert not any(r['owner']==handle and r['stage'].startswith('sdk.dispose.') and r['seq']<end['seq'] for r in rows),'save after/between disposal'
    if failed:
        assert end['stage']=='sdk.save.error' and end['owner']==handle
        assert not any(r['stage'] in ('sdk.save.exit','editor.save.exit','storage.serialize.exit') for r in inner)
    else:
        leave=one(inner,'sdk.save.exit');editorout=one(inner,'editor.save.exit');post=one(inner,'editor.postprocess.exit')
        assert leave['owner']==handle and editorout['owner']==post['owner']==facade
        assert call['seq']<leave['seq']<editorout['seq']<post['seq']<end['seq']
        assert leave['fields']['bytes']>0 and editorout['fields']['bytes']==leave['fields']['bytes']
        assert post['fields']['bytes']==end['fields']['bytes']>0
    return {'nativeApi':ready['owner'],'nativeHandle':handle,'facadeApi':facade,'facadeHandle':proxy,'document':call['fields']['document'],'renderer':call['fields']['renderer'],'sdkSave':call['seq'],'mapping':'invocation-derived, not object-identity equality'}

def verify_trace(t,minimum=2):
    rows=trace_rows(t);assert not any(r['stage'].endswith('.error') for r in rows)
    begins=[r for r in rows if r['stage']=='shell.save.enter'];ends=[r for r in rows if r['stage']=='shell.save.exit'];assert len(begins)==len(ends)>=minimum
    joins=[];identities={};facades={}
    for begin,finish in zip(begins,ends):
        assert begin['seq']<finish['seq'] and begin['owner']==finish['owner'] and finish['fields']['status']=='afgerond'
        assert not any(r['stage'] in ('shell.save.enter','shell.save.exit') for r in rows if begin['seq']<r['seq']<finish['seq']),'overlapping shell spans'
        region=[r for r in rows if begin['seq']<r['seq']<finish['seq']];owner=begin['owner']
        request=one(region,'storage.request');prep=one(region,'storage.prepare.enter');prepared=one(region,'storage.prepare.exit');start=one(region,'storage.serialize.enter');end=one(region,'storage.serialize.exit');writein=one(region,'storage.write.enter');callback=one(region,'shell.write.callback');nativein=one(region,'native.write.enter');nativeout=one(region,'native.write.exit');writeout=one(region,'storage.write.exit');done=one(region,'storage.finish')
        assert all(r['owner']==owner for r in [request,prep,prepared,start,end,writein,callback,writeout,done]),'foreign storage span'
        assert request['seq']<prep['seq']<prepared['seq']<start['seq']<end['seq']<writein['seq']<callback['seq']<nativein['seq']<nativeout['seq']<writeout['seq']<done['seq']
        assert nativein['owner']==nativeout['owner'] and isinstance(nativein['owner'],str) and nativein['owner']
        assert nativeout['fields']['status']==writeout['fields']['status']=='opgeslagen'
        assert nativein['fields']['bytes']==callback['fields']['bytes']==end['fields']['bytes']>0
        join=sdk_invocation(rows,start,end);handle=join['nativeHandle'];identity=(join['nativeApi'],join['document'],join['renderer']);assert identities.setdefault(handle,identity)==identity,'unstable SDK lifetime identity'
        facade=(join['nativeHandle'],join['facadeHandle']);assert facades.setdefault(join['facadeApi'],facade)==facade,'ambiguous facade mapping'
        join.update(serialize=start['seq'],nativeWrite=nativein['seq'],storageOwner=owner);joins.append(join)
    assert len([r for r in rows if r['stage']=='sdk.save.enter'])==len(joins),'save outside qualified shell spans'
    for stage in ['storage.request','storage.prepare.enter','storage.prepare.exit','storage.serialize.enter','storage.serialize.exit','editor.flush.enter','editor.flush.exit','editor.save.enter','editor.save.exit','editor.postprocess.exit','sdk.save.exit','storage.write.enter','shell.write.callback','native.write.enter','native.write.exit','storage.write.exit','storage.finish']:
        assert sum(r['stage']==stage for r in rows)==len(joins),'orphan/foreign '+stage
    return {'complete':True,'saveEntries':len(joins),'readyHandles':sorted(identities),'joins':joins}
def qualified_error(t):
    if not t or not t.get('enabled') or not t.get('complete') or t.get('lost')!=0:return False
    try:rows=trace_rows(t)
    except (AssertionError,KeyError,TypeError):return False
    for r in rows:
        error=r.get('error',{});stack=error.get('stack');message=(error.get('message','')+'\n'+stack).lower() if isinstance(stack,str) else ''
        if r.get('stage')!='sdk.save.error' or not isinstance(stack,str) or not stack.strip() or 'unreachable' not in message or 'savebytes' not in message:continue
        starts=[p for p in rows if p.get('stage')=='storage.serialize.enter' and p['seq']<r['seq']]
        if not starts:continue
        try:
            current=sdk_invocation(rows,starts[-1],r,True)
            for prior in [p for p in rows if p['stage']=='sdk.save.enter' and p['owner']==current['nativeHandle'] and p['seq']<current['sdkSave']]:
                previous_starts=[p for p in rows if p['stage']=='storage.serialize.enter' and p['seq']<prior['seq']];assert previous_starts
                previous_end=next((p for p in rows if prior['seq']<p['seq']<starts[-1]['seq'] and p['stage']=='storage.serialize.exit' and p['owner']==previous_starts[-1]['owner']),None);assert previous_end
                previous=sdk_invocation(rows,previous_starts[-1],previous_end)
                assert all(current[k]==previous[k] for k in ('nativeApi','nativeHandle','facadeApi','facadeHandle','document','renderer')),'inconsistent failed SDK lifetime'
            return True
        except (AssertionError,KeyError,TypeError):continue
    return False
def validate_document(path,source,digest,text):
    assert sha(path.read_bytes())==digest
    def parts(p):
        with ZipFile(p) as z:
            assert z.testzip() is None and len(z.namelist())==len(set(z.namelist()))
            return {n:z.read(n) for n in z.namelist()}
    a,b=parts(path),parts(source);assert set(a)==set(b)
    for name in b:
        if name!='ppt/slides/slide1.xml':assert a[name]==b[name],'Non-target part changed: '+name
    expected=ET.fromstring(b['ppt/slides/slide1.xml']);shapes=expected.findall('.//{http://schemas.openxmlformats.org/presentationml/2006/main}sp');assert len(shapes)==2
    identity=shapes[0].find('./{*}nvSpPr/{*}cNvPr');assert identity.attrib['id']=='2' and identity.attrib['name']=='Title 1'
    runs=shapes[0].findall('.//{http://schemas.openxmlformats.org/drawingml/2006/main}t');assert len(runs)==1 and runs[0].text=='Een mooi woord';runs[0].text=text
    def tree(e):return (e.tag,tuple(sorted(e.attrib.items())),e.text or '',e.tail or '',tuple(tree(c) for c in e))
    assert tree(expected)==tree(ET.fromstring(a['ppt/slides/slide1.xml'])),'Target controls/style/text changed'
    return inspect(path)

def main(a):
    assert sys.platform=="linux" and os.getenv("GITHUB_RUN_ID"),"Linux owned CI only"
    assert os.access(pathlib.Path(__file__).with_name('launcher.py'),os.X_OK),'Unfrozen launcher mode'
    authority=validate_request(a.request,a.app_root,a.app,a.deb,a.elf_sha,a.entry,a.work_deadline_ms)
    out=a.output.resolve();out.mkdir(parents=True,exist_ok=False)
    app=a.app.resolve(strict=True); assert sha(app.read_bytes())==a.elf_sha
    fixture=a.app_root/"tests/fixtures/presentatie-403.pptx";assert sha(fixture.read_bytes())==SOURCE
    sys.path.insert(0,str(a.app_root/"scripts"));spec=importlib.util.spec_from_file_location("stock403",a.app_root/"scripts/proef-native-editorbatch.py");stock=importlib.util.module_from_spec(spec);spec.loader.exec_module(stock)
    report={"schema":"issue403-native-v1","passed":False,"verdict":"INCONCLUSIVE","arms":[],"processes":[],"normalExit":[],"errors":[]}
    owned=[];deadline=a.work_deadline_ms/1000
    for tool in ['tauri-driver','WebKitWebDriver']:
        actual=pathlib.Path(shutil.which(tool) or '').resolve(strict=True);assert actual.is_file() and sha(actual.read_bytes())==authority['host']['toolHashes'][tool]
    help_result=subprocess.run([shutil.which('tauri-driver'),'--help'],capture_output=True,timeout=min(5,max(0.1,deadline-time.time())))
    actual_driver=qualify_driver(a.app_root/'.local/issue403-ci',pathlib.Path(shutil.which('tauri-driver')).resolve(strict=True),authority['host']['toolHashes']['tauri-driver'],authority['host']['tauriDriverProvenance']['compiler'],(help_result.returncode,help_result.stdout,help_result.stderr))
    assert actual_driver==authority['host']['tauriDriverProvenance'],'Changed Cargo driver provenance before native input'
    dump(out/'driver-provenance.json',actual_driver)
    actual_webkit=subprocess.check_output(['dpkg-query','-W','libwebkit2gtk-4.1-0','webkit2gtk-driver'],text=True,timeout=min(5,max(0.1,deadline-time.time()))).strip();assert actual_webkit==authority['host']['webkitVersion']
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
        shared=pathlib.Path(temp)/'shared';shared.mkdir();receipts=out/'launcher-receipts';receipts.mkdir()
        env=dict(os.environ,XDG_CONFIG_HOME=str(shared/'config'),XDG_DATA_HOME=str(shared/'data'),XDG_CACHE_HOME=str(shared/'cache'),GDK_BACKEND='x11',LIBGL_ALWAYS_SOFTWARE='1',TAURI_WEBVIEW_AUTOMATION='true',WEBKIT_DISABLE_DMABUF_RENDERER='1',OOS_403_APP=str(app),OOS_403_ELF_SHA=a.elf_sha,OOS_403_RECEIPTS=str(receipts))
        prefs=shared/'config/org.openaec.office-studio.qa403';prefs.mkdir(parents=True);dump(prefs/'voorkeuren.json',{'taal':'en','updates':{'automatisch':False}})
        with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
        with subprocess.Popen(['tauri-driver','--port',str(port)],env=env,stdout=(out/'driver.stdout').open('wb'),stderr=(out/'driver.stderr').open('wb')) as drv, contextlib.ExitStack() as driver_cleanup:
          driver_cleanup.callback(stop_driver,drv)
          report['sharedContext']={'driverPID':drv.pid,'profile':str(shared),'freshAppPerSession':True,'original27LifetimePrefix':False}
          for armname,history in [("ordinary",False),("history",True)]:
            assert drv.poll() is None,'Shared driver exited'
            armout=out/armname;armout.mkdir();case=pathlib.Path(temp)/armname;case.mkdir();file=case/'source.pptx';shutil.copyfile(fixture,file);shutil.copyfile(file,armout/'original.pptx')
            dump(armout/'profile-before-arm.json',profile_snapshot(shared,all(not alive(p) for p in owned)))
            class RecordedWebKit(stock.WebKit):
                def vraag(self,method,path,data=None):
                    row={'method':method,'path':path,'data':data,'atMs':int(time.time()*1000)}
                    try:
                        from urllib.request import Request,urlopen
                        remaining=deadline-time.time();assert remaining>0,'Absolute work deadline before protocol'
                        req=Request(self.adres+path,method=method,headers={'Content-Type':'application/json'},data=None if data is None else json.dumps(data).encode())
                        with urlopen(req,timeout=min(30,remaining)) as response:result=json.load(response)['value']
                        row['ok']=True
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
                    fingerprint=d.js("return {platform:navigator.platform,ua:navigator.userAgent,tauri:'__TAURI_INTERNALS__' in window}");assert fingerprint['tauri'] and fingerprint['platform']==authority['host']['platform'] and fingerprint['ua']==authority['host']['ua'];arm['fingerprint']=fingerprint
                    matches=[]
                    for p in pathlib.Path('/proc').glob('[0-9]*'):
                        try:
                            if p.joinpath('exe').resolve()==app and os.fsencode(file) in p.joinpath('cmdline').read_bytes().split(b'\0'):matches.append(ident(int(p.name)))
                        except OSError:pass
                    assert len(matches)==1;item=matches[0];assert all(p['pid']!=item['pid'] for p in owned),'PID reuse';assert len(report['normalExit'])==len(owned),'Prior app must close normally'
                    actual_env=(pathlib.Path('/proc')/str(item['pid'])/'environ').read_bytes().split(b'\0')
                    for key in ['XDG_CONFIG_HOME','XDG_DATA_HOME','XDG_CACHE_HOME','OOS_SCOPE']:assert os.fsencode(key+'='+env[key]) in actual_env,'Different actual owned profile/scope'
                    arm.setdefault('processContext',[]).append({'pid':item['pid'],'driverPID':drv.pid,'profile':env['XDG_CONFIG_HOME'],'scope':env['OOS_SCOPE']});owned.append(item);report['processes'].append(item);dump(out/'live-owned.json',owned)
                    def launcher():
                        for receiptfile in receipts.glob('*.json'):
                            value=json.loads(receiptfile.read_bytes())
                            if value.get('pid')==item['pid']:return value
                        return None
                    initial=wait(lambda:launcher(),'owned launcher receipt');assert initial['state']=='running' and initial['command']==[str(app),str(file)]
                    t=wait(lambda:trace() if any(r['stage']=='editor.ready' for r in (trace() or {}).get('rows',[])) else None,'positive SDK/editor ready hook');assert t['enabled'] and t['complete'];qualify_frontend(d,armout,label,item,deadline,authority['package']['frontend']);yield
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
                minimum=1+len(arm['checkpoints'])
                def terminal():
                    t=trace();assert t and t['enabled'] and t['complete'] and t['lost']==0,'Incomplete trace'
                    if qualified_error(t) or any(r['stage']=='storage.error' for r in t['rows']):raise RuntimeError('First actual save error; stop without retry')
                    ends=[r for r in t['rows'] if r['stage']=='shell.save.exit'];assert len(ends)<=minimum,'Extra unexpected save'
                    if len(ends)<minimum:return False
                    if ends[-1]['fields']['status']!='afgerond':raise RuntimeError('Non-successful save terminal')
                    if not d.js("const t=document.querySelector('.office-tab[aria-selected=true]');return !!t&&!t.classList.contains('is-gewijzigd')&&![...document.querySelectorAll('[role=dialog]')].some(e=>e.getClientRects().length)"):return False
                    verify_trace(t,minimum);return t
                sealed=wait(terminal,'qualified saved terminal '+label)
                data,reading=read_after_terminal(file,True,digest);path=armout/(label+'.pptx');path.write_bytes(data);actual=validate_document(path,fixture,digest,text)
                arm['checkpoints'].append({'label':label,'sha256':digest,'independentXML':actual,'terminalLastSeq':sealed['rows'][-1]['seq'],'diskRead':reading})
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
            dump(armout/'profile-after-arm.json',profile_snapshot(shared,all(not alive(p) for p in owned)))
        assert len(report['processes'])==len(report['normalExit'])==4 and len({p['pid'] for p in report['processes']})==4
        report['passed']=True;report['verdict']='NOT_REPRODUCED_SHARED_CONTEXT_ONLY'
    except BaseException as e:
        report['primaryError']={'type':type(e).__name__,'message':str(e),'stack':traceback.format_exc()}
        report['errors'].append(str(e))
        traces=[]
        for p in out.glob('*/*failure-trace.json'):
            try:traces.append(json.loads(p.read_bytes()))
            except Exception:pass
        if any(qualified_error(t) for t in traces):report['verdict']='QUALIFIED_SERIALIZER_FAILURE'
    finally:
        cleanup_end=min(time.time()+60,authority['cleanupDeadlineMs']/1000)
        report['cleanupErrors']=[]
        for item in owned:
            try:
                if alive(item):
                    os.kill(item['pid'],signal.SIGTERM)
                    end=min(time.time()+3,cleanup_end)
                    while alive(item) and time.time()<end:time.sleep(.1)
                    if alive(item):os.kill(item['pid'],signal.SIGKILL)
            except BaseException as cleanup:report['cleanupErrors'].append({'pid':item['pid'],'error':str(cleanup)})
        report['ownProcessesClosed']=all(not alive(i) for i in owned);report['sourceUnchanged']=sha(fixture.read_bytes())==SOURCE;dump(out/'native-report.json',report)
    return 0 if report['passed'] and report['ownProcessesClosed'] and report['sourceUnchanged'] and not report['cleanupErrors'] else 1

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--request',type=pathlib.Path,required=True);p.add_argument('--deb',type=pathlib.Path,required=True);p.add_argument('--app-root',type=pathlib.Path,required=True);p.add_argument('--app',type=pathlib.Path,required=True);p.add_argument('--elf-sha',required=True);p.add_argument('--entry',required=True);p.add_argument('--output',type=pathlib.Path,required=True);p.add_argument('--work-deadline-ms',type=int,required=True);sys.exit(main(p.parse_args()))
