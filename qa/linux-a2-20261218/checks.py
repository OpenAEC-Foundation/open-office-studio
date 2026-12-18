"""Pure authority, archive-metadata and extraction controls; no Linux/backend calls."""
import unittest,json,copy,time,stat,zipfile,ast
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import controller,subprocess
from contract import *
from controller import members
from enum import IntEnum
class ModelSignal(IntEnum):
 SIGKILL=9
class Checks(unittest.TestCase):
 def setup_request(self):
  now=utc("2026-12-18T10:00:00Z")
  r={"schema":"linux-a2-trace-20261218-v1","executionApproved":True,"qaSource":"a"*40,"qaTree":"b"*40,"nonce":"c"*32,"issuedAt":"2026-12-18T09:59:59Z","startNotAfter":"2026-12-18T10:04:59Z","stopAt":"2026-12-18T11:00:00Z","manifestSha256":"d"*64}
  env={"GITHUB_ACTIONS":"true","GITHUB_EVENT_NAME":"workflow_dispatch","GITHUB_ACTOR":"jungle-diff","GITHUB_TRIGGERING_ACTOR":"jungle-diff","GITHUB_RUN_ATTEMPT":"1","GITHUB_JOB":"a2","GITHUB_RUN_ID":"123","GITHUB_REPOSITORY":"OpenAEC-Foundation/open-office-studio","RUNNER_OS":"Linux","GITHUB_REF":REF,"GITHUB_SHA":r["qaSource"],"GITHUB_WORKFLOW_SHA":r["qaSource"],"GITHUB_WORKFLOW_REF":"OpenAEC-Foundation/open-office-studio/.github/workflows/native-linux-353.yml@"+REF}
  return r,env,now
 def auth(self,r,e,n):
  raw=json.dumps(r).encode();return authorize(raw,{**e,"A2_REQUEST_SHA256":sha(raw)},n)
 def test_valid(self):
  r,e,n=self.setup_request();p=self.auth(r,e,n);self.assertEqual(p["uploadEnd"]-p["first"],38*60)
 def test_all_authority_keys(self):
  r,e,n=self.setup_request()
  for k in e:
   with self.subTest(k=k),self.assertRaises(AssertionError):self.auth(r,{**e,k:"wrong"},n)
 def test_request_mutants(self):
  r,e,n=self.setup_request()
  for k,v in {"executionApproved":False,"qaSource":None,"qaTree":None,"nonce":"bad","manifestSha256":None,"schema":"other","startNotAfter":"2026-12-18T11:00:00Z","stopAt":"2026-12-18T10:30:00Z"}.items():
   with self.subTest(k=k),self.assertRaises((AssertionError,TypeError)):self.auth({**r,k:v},e,n)
 def test_duplicate_and_extra_fields(self):
  r,e,n=self.setup_request();raw=json.dumps(r).encode();duplicate=raw[:-1]+b',"executionApproved":true}'
  with self.assertRaises(AssertionError):authorize(duplicate,{**e,"A2_REQUEST_SHA256":sha(duplicate)},n)
  with self.assertRaises(AssertionError):self.auth({**r,"extra":"not allowed"},e,n)
 def test_deadlines(self):
  r,e,n=self.setup_request();p=self.auth(r,e,n)
  for phase,key in [("work","workEnd"),("cleanup","cleanupEnd"),("upload","uploadEnd")]:
   with self.assertRaises(AssertionError):check(p,p[key],phase)
  with self.assertRaises(AssertionError):self.auth(r,e,utc("2026-12-19T10:00:00Z"))
  with self.assertRaises(AssertionError):check({**p,"workEnd":p["workEnd"]+1},n)
 def test_archive_metadata(self):
  class Archive:
   def __init__(self,items):self.items=items
   def infolist(self):return self.items
   def namelist(self):return [x.filename for x in self.items]
  good=zipfile.ZipInfo("Open Office Studio_2026.50.2_amd64.deb");good.file_size=74328412
  self.assertEqual(members(Archive([good])),good)
  for filename,mode in [("../evil",0),("/evil",0),("x\\evil",0),("evil",stat.S_IFLNK<<16)]:
   bad=zipfile.ZipInfo(filename);bad.external_attr=mode
   with self.assertRaises(AssertionError):members(Archive([good,bad]))
  with self.assertRaises(AssertionError):members(Archive([good,good]))
 def test_no_other_scenarios(self):
  t=ast.parse(Path(__file__).with_name("raster.py").read_text(encoding="utf-8"))
  self.assertEqual({n.name for n in t.body if isinstance(n,(ast.ClassDef,ast.FunctionDef))},{"RasterReceipts","wacht","WebKit","rekenblad"})
  source=Path(__file__).with_name("raster.py").read_text(encoding="utf-8");pins=json.loads(Path(__file__).with_name("raster-source.json").read_bytes())
  for n in t.body:
   if isinstance(n,(ast.ClassDef,ast.FunctionDef)):self.assertEqual(sha(ast.get_source_segment(source,n).encode()),pins["functions"][n.name])

 def test_first_failure_survives_cleanup(self):
  class Child:
   pid=12345
   def wait(self,timeout):raise RuntimeError("original-functional-error")
  r,e,n=self.setup_request();p=self.auth(r,e,n)
  with TemporaryDirectory(prefix="a2-pure-")as tmp,patch.object(controller,"OUT",Path(tmp)),patch.object(controller.time,"time",return_value=n),patch.object(controller.subprocess,"Popen",return_value=Child()),patch.object(controller,"unknown_session",return_value=[]),patch.object(controller,"close_scope",side_effect=RuntimeError("cleanup-error")):
   with self.assertRaisesRegex(RuntimeError,"original-functional-error"):controller.command("pure",["NEVER_EXECUTED"],p,Path(tmp))
   report=json.loads((Path(tmp)/"pure.json").read_bytes());self.assertEqual(report["status"],"FAIL");self.assertIn("cleanup-error",report["cleanupError"]);self.assertIn("original-functional-error",report["originalError"])


 def test_unknown_member_prevents_cleanup_authority(self):
  class Child:
   pid=12345;returncode=0
   def wait(self,timeout):return 0
  r,e,n=self.setup_request();p=self.auth(r,e,n)
  with TemporaryDirectory(prefix="a2-pure-")as tmp,patch.object(controller,"OUT",Path(tmp)),patch.object(controller.time,"time",return_value=n),patch.object(controller.subprocess,"Popen",return_value=Child()),patch.object(controller,"unknown_session",return_value=[{"pid":99,"birth":"foreign"}]),patch.object(controller,"close_scope")as close:
   with self.assertRaisesRegex(AssertionError,"Unknown session member"):controller.command("pure",["NEVER_EXECUTED"],p,Path(tmp))
   close.assert_not_called();report=json.loads((Path(tmp)/"pure.json").read_bytes());self.assertEqual(report["status"],"FAIL")

 def test_pidfd_identity_change_prevents_signal(self):
  row={"pid":12345,"birth":"old","session":"10"};changed={**row,"birth":"new"}
  with patch.object(controller.signal,"SIGKILL",ModelSignal.SIGKILL,create=True),patch.object(controller,"scoped",side_effect=[[row],[changed]]),patch.object(controller.os,"pidfd_open",create=True,return_value=88),patch.object(controller.os,"close")as close,patch.object(controller.signal,"pidfd_send_signal",create=True)as send:
   with self.assertRaisesRegex(AssertionError,"Identity changed"):controller.close_scope("token")
   send.assert_not_called();close.assert_called_once_with(88)


 def test_package_phase_keeps_only_needed_child_token(self):
  class Child:
   pid=12345;returncode=0
   def wait(self,timeout):return 0
  r,e,n=self.setup_request();p=self.auth(r,e,n)
  for kind,keep in [("phase-package",True),("api-fixture",True),("whole-parent-download",True),("phase-setup",False),("phase-trace",False),("raster",False),("install",False)]:
   with self.subTest(kind=kind),TemporaryDirectory(prefix="a2-pure-")as tmp,patch.object(controller,"OUT",Path(tmp)),patch.dict(controller.os.environ,{"GH_TOKEN":"SYNTHETIC_TEST_TOKEN"}),patch.object(controller.time,"time",return_value=n),patch.object(controller.subprocess,"Popen",return_value=Child())as popen,patch.object(controller,"unknown_session",return_value=[]),patch.object(controller,"close_scope",return_value={"remaining":[]}):
    controller.command(kind,["NEVER_EXECUTED"],p,Path(tmp));self.assertEqual("GH_TOKEN"in popen.call_args.kwargs["env"],keep)


 def test_pidfd_open_esrch_continues_other_member_kill_and_final_scan(self):
  first={"pid":101,"birth":"first","session":"10"};second={"pid":102,"birth":"second","session":"10"}
  scans=[[first,second],[second],[second],[second],[]]
  with patch.object(controller.signal,"SIGKILL",ModelSignal.SIGKILL,create=True),patch.object(controller,"scoped",side_effect=scans)as scan,patch.object(controller.os,"pidfd_open",create=True,side_effect=[ProcessLookupError(3,"exited"),1020,1020])as opened,patch.object(controller.os,"close")as close,patch.object(controller.signal,"pidfd_send_signal",create=True)as send,patch.object(controller.time,"sleep"):
   result=controller.close_scope("token")
   self.assertEqual(opened.call_args_list,[( (101,),{} ),( (102,),{} ),( (102,),{} )]);self.assertEqual(scan.call_count,5)
   self.assertEqual(result["remaining"],[]);self.assertEqual(result["signals"][0]["outcome"],"already-exited");self.assertEqual(result["signals"][0]["stage"],"pidfd-open")
   self.assertEqual([x.args[0]for x in send.call_args_list],[1020,1020]);self.assertEqual([x.args[1]for x in send.call_args_list],[controller.signal.SIGTERM,9]);self.assertEqual(close.call_count,2)

 def test_pidfd_non_esrch_error_is_not_clean_success(self):
  row={"pid":101,"birth":"first","session":"10"}
  with patch.object(controller.signal,"SIGKILL",ModelSignal.SIGKILL,create=True),patch.object(controller,"scoped",return_value=[row]),patch.object(controller.os,"pidfd_open",create=True,side_effect=PermissionError("denied")),patch.object(controller.os,"close")as close,patch.object(controller.signal,"pidfd_send_signal",create=True)as send:
   with self.assertRaises(PermissionError):controller.close_scope("token")
   send.assert_not_called();close.assert_not_called()

 def test_final_scan_remaining_is_not_command_pass(self):
  class Child:
   pid=12345;returncode=0
   def wait(self,timeout):return 0
  r,e,n=self.setup_request();p=self.auth(r,e,n)
  with TemporaryDirectory(prefix="a2-pure-")as tmp,patch.object(controller,"OUT",Path(tmp)),patch.object(controller.time,"time",return_value=n),patch.object(controller.subprocess,"Popen",return_value=Child()),patch.object(controller,"unknown_session",return_value=[]),patch.object(controller,"close_scope",return_value={"remaining":[{"pid":102,"birth":"live"}]}):
   with self.assertRaises(AssertionError):controller.command("pure",["NEVER_EXECUTED"],p,Path(tmp))
   report=json.loads((Path(tmp)/"pure.json").read_bytes());self.assertEqual(report["status"],"FAIL");self.assertEqual(report["cleanup"]["remaining"][0]["pid"],102)

if __name__=="__main__":unittest.main()
