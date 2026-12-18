"""Only runs the unchanged extracted Raster call, on approved disposable Linux."""
import base64,contextlib,hashlib,json,os,socket,subprocess,sys,time,shutil
from pathlib import Path
from contract import APP,ELF_SHA,ENTRY,MODULE_SHA
from raster import WebKit,wacht,rekenblad
ROOT=Path(__file__).resolve().parents[2]
def run(out):
 assert sys.platform=="linux" and os.getenv("GITHUB_ACTIONS")=="true" and os.getenv("A2_EXECUTE")=="approved"
 program=Path("/usr/bin/open-office-studio").resolve(strict=True)
 assert hashlib.sha256(program.read_bytes()).hexdigest()==ELF_SHA
 receipt={"app":APP,"elfSha256":ELF_SHA,"status":"RUNNING","moduleIdentity":[],"frontendWitness":"Public own-app module fetch compared with retained BROWSER build receipt; not a native build receipt","originalError":None}
 class Qualified(WebKit):
  @contextlib.contextmanager
  def open(self,*args):
   assert hashlib.sha256(program.read_bytes()).hexdigest()==ELF_SHA
   with super().open(*args):
    script="""return (async()=>{const expected=arguments[0]; const all=[...document.scripts].filter(s=>s.type==='module'); if(all.length!==1)throw Error('module uniqueness'); const u=new URL(all[0].src); if(u.origin!==location.origin||u.protocol!==location.protocol||u.host!==location.host||u.username||u.password||u.pathname!==expected||u.search||u.hash)throw Error('module origin/path'); const r=await fetch(u.href,{redirect:'error',cache:'no-store'}); if(!r.ok||r.url!==u.href)throw Error('module response'); const reader=r.body.getReader(),chunks=[];let size=0;for(;;){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>8388608){await reader.cancel();throw Error('module too large');}chunks.push(part.value);}const b=new Uint8Array(size);let offset=0;for(const c of chunks){b.set(c,offset);offset+=c.length;} let s='';for(let i=0;i<b.length;i+=16384)s+=String.fromCharCode(...b.subarray(i,i+16384));return {url:u.href,bytes:b.length,base64:btoa(s)};})()"""
    identity=self.js(script,ENTRY);data=base64.b64decode(identity.pop("base64"),validate=True)
    assert len(data)==identity["bytes"] and hashlib.sha256(data).hexdigest()==MODULE_SHA
    asset=out/"public-module.js"
    if asset.exists():assert asset.read_bytes()==data
    else:
     with asset.open("xb") as f:f.write(data)
    pids=[]
    for proc in Path("/proc").glob("[0-9]*"):
     try:
      if (proc/"exe").readlink()==program and os.fsencode(args[1])in(proc/"cmdline").read_bytes().split(b"\0"):
       assert proc.stat().st_uid==os.getuid() and hashlib.sha256((proc/"exe").read_bytes()).hexdigest()==ELF_SHA
       pids.append({"pid":int(proc.name),"birth":(proc/"stat").read_text().rsplit(")",1)[1].split()[19],"actualFdElfSha256":ELF_SHA})
     except (FileNotFoundError,ProcessLookupError,PermissionError):continue
    assert len(pids)==1
    receipt["moduleIdentity"].append({**identity,"sha256":MODULE_SHA,"actualProcess":pids[0]})
    (out/"native.json").write_text(json.dumps(receipt,indent=2)+"\n")
    yield
 out.mkdir(parents=True,exist_ok=False)
 env={**os.environ,"XDG_CONFIG_HOME":str(out/"profile/config"),"XDG_DATA_HOME":str(out/"profile/data"),"XDG_CACHE_HOME":str(out/"profile/cache"),"GDK_BACKEND":"x11","LIBGL_ALWAYS_SOFTWARE":"1","TAURI_WEBVIEW_AUTOMATION":"true","WEBKIT_DISABLE_DMABUF_RENDERER":"1"}
 for k in list(env):
  if k.lower() in ["http_proxy","https_proxy","all_proxy","no_proxy"]:del env[k]
 pref=Path(env["XDG_CONFIG_HOME"])/"org.openaec.office-studio";pref.mkdir(parents=True)
 (pref/"voorkeuren.json").write_text(json.dumps({"taal":"en","updates":{"automatisch":False}}))
 driver_path=Path(shutil.which("WebKitWebDriver")).resolve(strict=True)
 receipt["runtime"]={"driverPath":str(driver_path),"driverSha256":hashlib.sha256(driver_path.read_bytes()).hexdigest(),"packages":subprocess.check_output(["dpkg-query","-W","-f=${Package} ${Version}\n","webkit2gtk-driver","libwebkit2gtk-4.1-0"],timeout=5).decode(),"python":sys.version}
 with socket.socket() as s:s.bind(("127.0.0.1",0));port=s.getsockname()[1]
 with (out/"driver.stdout").open("wb") as stdout,(out/"driver.stderr").open("wb") as stderr:
  driver=subprocess.Popen([str(driver_path),"-p",str(port)],env=env,stdout=stdout,stderr=stderr)
  try:
   api=Qualified(port,ENTRY);wacht(api.gereed,"WebKitWebDriver is niet gestart.")
   receipt["result"]=rekenblad(api,program,out/"Raster.xlsx",proof_dir=out/"raster-receipts")
   receipt["status"]="PASS_BOUNDED_RASTER"
  except BaseException as e:
   receipt["status"]="FAIL";receipt["originalError"]={"type":type(e).__name__,"message":str(e)}
   raise
  finally:
   try:
    driver.terminate();receipt["driverExit"]=driver.wait(timeout=10)
   except BaseException as e:
    receipt["cleanupError"]=str(e)
    if receipt["originalError"] is None:receipt["status"]="FAIL_CLEANUP"
    if receipt["originalError"] is None:raise
   finally:(out/"native.json").write_text(json.dumps(receipt,indent=2)+"\n")
if __name__=="__main__":run(Path(sys.argv[1]).resolve())
