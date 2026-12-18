"""Pure frozen-request authority. No host/network actions on import."""
import hashlib,json,re,datetime
APP="747f0bc7244a5d56bdaceaa6374f2b4d4df74eea"
TREE="c7bc319ecce3e49001aeb7e8eecec6d4cc6b39fb"
REF="refs/heads/codex/linux-a2-trace-controller-20261218"
ZIP_SHA="383195f2c8b24e79adf7c522492293814f009020ac77dc047426cef6db3b1678"
DEB_SHA="36a5c5a2c1e542b9c44edeae90714123502f6d212661cda302a29efba7fa64d1"
ELF_SHA="70b04fafd9e5ce638c8d601e546c46d4bf5a8b1b8888ef19e09084b2ea75f685"
ENTRY="/assets/index-DtLK2d1H.js"
MODULE_SHA="0c7665c0ede05dd2360dd203e92ca0ce9688116f5df67d7130947d769e82fadc"
sha=lambda b:hashlib.sha256(b).hexdigest()
def utc(s):
 return datetime.datetime.fromisoformat(s.replace("Z","+00:00")).timestamp()
def unique(pairs):
 result={}
 for key,value in pairs:
  assert key not in result,"Duplicate request key"
  result[key]=value
 return result
def authorize(raw,env,now):
 assert str(env.get("GITHUB_RUN_ID","")).isdecimal()
 assert len(raw)<=16384 and sha(raw)==env.get("A2_REQUEST_SHA256")
 r=json.loads(raw,object_pairs_hook=unique)
 assert set(r)=={"schema","executionApproved","qaSource","qaTree","nonce","issuedAt","startNotAfter","stopAt","manifestSha256"}
 assert r["schema"]=="linux-a2-trace-20261218-v1" and r["executionApproved"] is True
 assert re.fullmatch("[0-9a-f]{40}",r["qaSource"] or "") and re.fullmatch("[0-9a-f]{40}",r["qaTree"] or "")
 assert re.fullmatch("[0-9a-f]{32}",r["nonce"] or "") and re.fullmatch("[0-9a-f]{64}",r["manifestSha256"] or "")
 expected={"GITHUB_ACTIONS":"true","GITHUB_EVENT_NAME":"workflow_dispatch","GITHUB_ACTOR":"jungle-diff","GITHUB_TRIGGERING_ACTOR":"jungle-diff","GITHUB_RUN_ATTEMPT":"1","GITHUB_JOB":"a2","GITHUB_REPOSITORY":"OpenAEC-Foundation/open-office-studio","RUNNER_OS":"Linux","GITHUB_REF":REF,"GITHUB_SHA":r["qaSource"],"GITHUB_WORKFLOW_SHA":r["qaSource"]}
 for k,v in expected.items():assert env.get(k)==v,k
 assert env.get("GITHUB_WORKFLOW_REF")==expected["GITHUB_REPOSITORY"]+"/.github/workflows/native-linux-353.yml@"+REF
 assert datetime.datetime.fromtimestamp(now,datetime.timezone.utc).date().isoformat()=="2026-12-18"
 for key in ["issuedAt","startNotAfter","stopAt"]:assert re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z",r[key])
 assert utc(r["issuedAt"])<=now<=utc(r["startNotAfter"])<=utc(r["issuedAt"])+300
 assert now+38*60<=utc(r["stopAt"])<=utc("2026-12-18T14:30:00Z")
 assert now+32*60<=utc("2026-12-18T14:10:00Z")
 return {"request":r,"requestSha256":sha(raw),"first":now,"workEnd":now+32*60,"cleanupEnd":now+35*60,"uploadEnd":now+38*60,"runId":env["GITHUB_RUN_ID"],"attempt":1}
def check(plan,now,phase="work",reserve=0):
 assert phase in ["work","cleanup","upload"]
 assert [plan["workEnd"]-plan["first"],plan["cleanupEnd"]-plan["workEnd"],plan["uploadEnd"]-plan["cleanupEnd"]]==[1920,180,180]
 assert now+reserve<plan[{"work":"workEnd","cleanup":"cleanupEnd","upload":"uploadEnd"}[phase]]
 assert plan["uploadEnd"]<=utc(plan["request"]["stopAt"])
