"""Fixed no-build CI controller. Import/default CLI creates no runtime resources."""
import base64,hashlib,json,os,signal,stat,subprocess,sys,time,zipfile
from pathlib import Path,PurePosixPath
from contract import *
QA=Path(__file__).resolve().parents[2]
APP_ROOT=QA.parent/"app"
OUT=QA/".local/a2-proof"
def write(name,value):
 OUT.mkdir(parents=True,exist_ok=True);p=OUT/name
 p.write_text(json.dumps(value,indent=2)+"\n")
def plan():
 planraw=Path(os.environ["A2_PLAN"]).read_bytes();assert sha(planraw)==os.environ["A2_PLAN_SHA256"]
 p=json.loads(planraw);raw=base64.b64decode(os.environ["A2_REQUEST"],validate=True)
 expected=authorize(raw,os.environ,p["first"]);assert p==expected
 return p
def qualify(p):
 def git(root,*args):return subprocess.check_output(["git",*args],cwd=root,timeout=5).decode().strip()
 assert git(QA,"rev-parse","HEAD")==p["request"]["qaSource"] and git(QA,"rev-parse","HEAD^{tree}")==p["request"]["qaTree"]
 assert git(APP_ROOT,"rev-parse","HEAD")==APP and git(APP_ROOT,"rev-parse","HEAD^{tree}")==TREE
 manifest=(QA/"qa/linux-a2-20261218/manifest.json").read_bytes();assert sha(manifest)==p["request"]["manifestSha256"]
 for row in json.loads(manifest):assert sha((QA/row["path"]).read_bytes())==row["sha256"]
 expected=sha(subprocess.check_output(["git","show",APP+":public/templates/nieuw.xlsx"],cwd=APP_ROOT,timeout=5))
 assert sha((APP_ROOT/"public/templates/nieuw.xlsx").read_bytes())==expected
 browser=(QA/"qa/linux-a2-20261218/browser-receipt.json").read_bytes()
 assert sha(browser)=="9ab6bf883adb6a97c06c28a1c037a982012373abbe52ba2a0234b05d470d83af"
 witness=json.loads(browser);assert witness["source"]==APP and witness["tree"]==TREE and witness["route"]=="/" and witness["files"][ENTRY.lstrip("/")]==MODULE_SHA
 return p
def members(archive):
 names=archive.namelist();assert len(names)==len(set(names))
 for info in archive.infolist():
  path=PurePosixPath(info.filename);mode=info.external_attr>>16
  assert all("\\" not in raw and ":" not in raw and not PurePosixPath(raw).is_absolute() and ".." not in PurePosixPath(raw).parts for raw in [info.filename,info.orig_filename])
  assert not path.is_absolute() and ".." not in path.parts and "\\" not in info.filename
  assert not stat.S_ISLNK(mode)
 selected=[i for i in archive.infolist() if PurePosixPath(i.filename).name=="Open Office Studio_2026.50.2_amd64.deb"]
 assert len(selected)==1 and selected[0].file_size==74328412 and stat.S_IFMT(selected[0].external_attr>>16)in [0,stat.S_IFREG]
 return selected[0]
def scoped(token):
 rows=[]
 for proc in Path("/proc").glob("[0-9]*"):
  if int(proc.name)==os.getpid():continue
  try:
   data=(proc/"environ").read_bytes().split(b"\0")
   if ("A2_OWN_TOKEN="+token).encode() not in data:continue
   assert proc.stat().st_uid==os.getuid()
   fields=(proc/"stat").read_text().rsplit(")",1)[1].split()
   rows.append({"pid":int(proc.name),"birth":fields[19],"session":fields[3]})
  except (FileNotFoundError,ProcessLookupError,PermissionError):continue
 return rows
def unknown_session(sid,token):
 unknown=[];owned={r["pid"]for r in scoped(token)}
 for proc in Path("/proc").glob("[0-9]*"):
  if int(proc.name)==os.getpid():continue
  try:
   fields=(proc/"stat").read_text().rsplit(")",1)[1].split()
   if int(fields[3])==sid and int(proc.name)not in owned:unknown.append({"pid":int(proc.name),"birth":fields[19]})
  except (FileNotFoundError,ProcessLookupError,PermissionError):continue
 return unknown
def close_scope(token):
 events=[]
 assert hasattr(os,"pidfd_open") and hasattr(signal,"pidfd_send_signal")
 for sig in [signal.SIGTERM,signal.SIGKILL]:
  for row in scoped(token):
   fd=None;stage="pidfd-open"
   try:
    fd=os.pidfd_open(row["pid"])
    current=next((x for x in scoped(token)if x["pid"]==row["pid"]),None)
    assert current==row,"Identity changed before owned cleanup"
    stage="pidfd-signal"
    signal.pidfd_send_signal(fd,sig);events.append({**row,"signal":sig.name})
   except ProcessLookupError:
    events.append({**row,"signal":sig.name,"outcome":"already-exited","stage":stage})
   finally:
    if fd is not None:os.close(fd)
  time.sleep(.25)
 return {"signals":events,"remaining":scoped(token)}
def command(kind,args,p,cwd=APP_ROOT,output=None):
 check(p,time.time(),reserve=120)
 token=p["request"]["nonce"]
 env={**os.environ,"A2_OWN_TOKEN":token}
 if kind.startswith("phase-"):env["A2_ENTRY_PID"]=str(os.getpid())
 if not kind.startswith("api-") and kind not in ["whole-parent-download","phase-package"]:
  for key in ["GH_TOKEN","GITHUB_TOKEN","ACTIONS_RUNTIME_TOKEN"]:env.pop(key,None)
 log=OUT/(kind+".stdout");err=OUT/(kind+".stderr");OUT.mkdir(parents=True,exist_ok=True)
 report={"kind":kind,"token":token,"deadline":p["workEnd"],"started":time.time(),"argv":args,"status":"RUNNING"}
 with (output or log).open("xb") as stdout,err.open("xb") as stderr:
  child=subprocess.Popen(args,cwd=cwd,env=env,stdout=stdout,stderr=stderr,start_new_session=True)
  report["pid"]=child.pid
  try:
   child.wait(timeout=max(1,p["workEnd"]-time.time()-(30 if kind.startswith("phase-")else 60)));report["exitCode"]=child.returncode
   assert child.returncode==0,"Original command failed: "+kind
   report["status"]="PASS"
  except BaseException as e:
   report["status"]="FAIL";report["originalError"]=repr(e);raise
  finally:
   try:
    report["unknownSessionMembers"]=unknown_session(child.pid,token)
    assert not report["unknownSessionMembers"],"Unknown session member: no signal authority"
    report["cleanup"]=close_scope(token)
    assert not report["cleanup"]["remaining"]
    report["rootExit"]=child.wait(timeout=5)
   except BaseException as e:
    report["cleanupError"]=repr(e)
    if report["status"]=="PASS":report["status"]="FAIL";raise
   finally:report["finished"]=time.time();write(kind+".json",report)
def api(route,p):
 dest=OUT/(hashlib.sha256(route.encode()).hexdigest()+".api")
 command("api-"+dest.stem,["gh","api","repos/OpenAEC-Foundation/open-office-studio/"+route],p,QA,dest)
 return json.loads(dest.read_bytes())
def package(p):
 run=api("actions/runs/49522769341/attempts/1",p);assert run["head_sha"]==APP and run["run_attempt"]==1 and run["path"]==".github/workflows/desktop.yml" and run["conclusion"]=="failure"
 jobs=api("actions/runs/49522769341/attempts/1/jobs?per_page=100",p)["jobs"]
 job=next(j for j in jobs if j["id"]==152466369121);assert job["head_sha"]==APP and job["run_attempt"]==1
 steps={s["name"]:s["conclusion"]for s in job["steps"]}
 assert steps["Linux-pakket bouwen"]==steps["Linux-installers werkelijk uitpakken en controleren"]=="success"
 assert steps["Check native Presentation title saves and Writer first paint"]=="failure"
 art=api("actions/artifacts/16871262914",p)
 assert art["workflow_run"]["id"]==49522769341 and art["workflow_run"]["head_sha"]==APP and not art["expired"]
 assert art["size_in_bytes"]==225956251 and art["digest"]=="sha256:"+ZIP_SHA
 assert job["started_at"]<=art["created_at"]<=job["completed_at"]
 archive=QA/".local/a2-parent.zip"
 command("whole-parent-download",["gh","api","repos/OpenAEC-Foundation/open-office-studio/actions/artifacts/16871262914/zip"],p,QA,archive)
 assert archive.stat().st_size==225956251 and sha(archive.read_bytes())==ZIP_SHA
 deb=QA/".local/a2.deb"
 with zipfile.ZipFile(archive) as z:
  assert z.testzip() is None;selected=members(z)
  with z.open(selected)as src,deb.open("xb")as dst:
   while data:=src.read(1024*1024):dst.write(data)
 assert sha(deb.read_bytes())==DEB_SHA
 extract=QA/".local/a2-extracted"
 command("extract",["dpkg-deb","-x",str(deb),str(extract)],p,QA)
 payload=extract/"usr/bin/open-office-studio";assert sha(payload.read_bytes())==ELF_SHA
 command("install",["sudo","apt-get","install","-y","--no-install-recommends",str(deb)],p,QA)
 installed=Path("/usr/bin/open-office-studio");assert sha(installed.read_bytes())==ELF_SHA
 version=subprocess.check_output(["dpkg-query","-W","-f=${Version}","open-office-studio"],timeout=5).decode();assert version=="2026.50.2"
 write("package.json",{"app":APP,"archive":art,"debSha256":DEB_SHA,"payloadInstalledElfSha256":ELF_SHA,"originalProducerConclusion":"failure","originalFailureRetained":True,"notANativeFrontendBuildReceipt":True})
def main(kind):
 assert sys.platform=="linux" and os.getenv("A2_ENTRY_PID")==str(os.getppid()),"Reviewed outer entry required";p=qualify(plan());check(p,time.time())
 if kind=="setup":
  check(p,time.time(),reserve=27*60)
  command("apt",["sudo","timeout","--kill-after=5s","900","bash","-euc","apt-get update; apt-get install -y --no-install-recommends libwebkit2gtk-4.1-0 libgtk-3-0 libayatana-appindicator3-1 librsvg2-2 webkit2gtk-driver xvfb dbus-x11 fontconfig fonts-liberation fonts-dejavu-core"],p,QA)
  check(p,time.time(),reserve=20*60)
 elif kind=="package":
  check(p,time.time(),reserve=20*60);package(p);check(p,time.time(),reserve=12*60)
 elif kind=="trace":
  check(p,time.time(),reserve=12*60)
  assert json.loads((OUT/"package.json").read_bytes())["payloadInstalledElfSha256"]==ELF_SHA
  os.environ["A2_EXECUTE"]="approved"
  command("raster",["dbus-run-session","--","xvfb-run","-a","-s","-screen 0 1280x900x24","python3","-B",str(QA/"qa/linux-a2-20261218/native.py"),str(OUT/"trace")],p)
 else:raise AssertionError("Unknown fixed phase")
if __name__=="__main__":
 assert len(sys.argv)==2 and sys.argv[1]in ["setup","package","trace"]
 main(sys.argv[1])
