#!/usr/bin/env python3
"""Real child wait/forwarding pattern reused from 7aa39279 qa-linux launcher."""
import hashlib,json,os,pathlib,re,signal,subprocess,sys,time
def normal_exit(code,forwarded):return code==0 and not forwarded
def run_child(command,destination):
    receipt=dict(command=command,launcherPid=os.getpid(),started=time.time(),forwardedSignals=[],state='starting')
    def write():
        temporary=destination.with_suffix('.tmp');temporary.write_text(json.dumps(receipt,indent=2)+'\n');temporary.replace(destination)
    child=subprocess.Popen(command);receipt.update(pid=child.pid,state='running');write()
    def forward(sig,_frame):
        receipt['forwardedSignals'].append(sig);write()
        if child.poll() is None:child.send_signal(sig)
    for sig in (signal.SIGINT,signal.SIGTERM):signal.signal(sig,forward)
    code=child.wait();receipt.update(state='exited',exitCode=code,ended=time.time(),normalExit=normal_exit(code,receipt['forwardedSignals']));write();return code
def main():
    assert sys.platform=='linux' and os.environ['GITHUB_ACTIONS']=='true' and os.environ['RUNNER_ENVIRONMENT']=='github-hosted'
    assert re.fullmatch('[0-9a-f]{32}',os.environ['OOS_SCOPE'])
    app=pathlib.Path(os.environ['OOS_403_APP']).resolve(strict=True)
    assert hashlib.sha256(app.read_bytes()).hexdigest()==os.environ['OOS_403_ELF_SHA']
    root=pathlib.Path(os.environ['OOS_403_RECEIPTS']).resolve(strict=True)
    return run_child([str(app),*sys.argv[1:]],root/(str(os.getpid())+'.json'))
if __name__=='__main__':sys.exit(main())
