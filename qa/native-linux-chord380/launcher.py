#!/usr/bin/env python3
"""Wait for the genuine native child; no fake exit-status or product mutation."""
import hashlib,json,os,signal,subprocess,sys,time
from pathlib import Path

def normal_exit(code,forwarded):return code==0 and not forwarded

def run_child(command,destination):
 receipt=dict(command=command,launcherPid=os.getpid(),started=time.time(),forwardedSignals=[],state='starting')
 def write():
  temporary=destination.with_suffix('.tmp');temporary.write_text(json.dumps(receipt,indent=2)+'\n');temporary.replace(destination)
 child=subprocess.Popen(command)
 receipt.update(pid=child.pid,state='running');write()
 def forward(sig,_frame):
  receipt['forwardedSignals'].append(sig);write()
  if child.poll() is None:child.send_signal(sig)
 for sig in (signal.SIGINT,signal.SIGTERM):signal.signal(sig,forward)
 code=child.wait();receipt.update(state='exited',exitCode=code,ended=time.time(),normalExit=normal_exit(code,receipt['forwardedSignals']));write()
 return code

def main():
 plan=json.loads(Path(__file__).with_name('plan.json').read_bytes())
 assert plan['ready'] and plan['allocation']['approved'],'BLOCKED: unallocated launcher'
 assert sys.platform=='linux' and os.environ['GITHUB_ACTIONS']=='true' and os.environ['RUNNER_ENVIRONMENT']=='github-hosted'
 assert os.environ['OOS_ALLOCATION_TOKEN']==plan['allocation']['token']
 root=Path(os.environ['OOS_LAUNCH_RECEIPTS']).resolve();assert root.is_dir()
 command=['/usr/bin/open-office-studio',*sys.argv[1:]]
 return run_child(command,root/(str(os.getpid())+'.json'))

if __name__=='__main__':sys.exit(main())
