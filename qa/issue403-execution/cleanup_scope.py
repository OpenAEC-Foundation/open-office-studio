"""Stop only this allocation's exact inherited nonce, on its disposable Linux host."""
import argparse,json,os,pathlib,re,signal,time,shutil,tempfile
def match(data,nonce):return ('OOS_SCOPE='+nonce).encode() in data.split(b'\0')
def owned(nonce):
    result=[]
    for p in pathlib.Path('/proc').glob('[0-9]*'):
        try:
            if int(p.name)!=os.getpid() and match(p.joinpath('environ').read_bytes(),nonce):result.append((int(p.name),p.joinpath('stat').read_text().split(') ')[1].split()[19]))
        except (FileNotFoundError,ProcessLookupError):pass
    return result
def main(a):
    assert re.fullmatch('[0-9a-f]{32}',a.nonce) and os.geteuid()==0
    assert os.environ.get('OOS_SCOPE')!=a.nonce,'Cleanup must not mark itself as work'
    initial=owned(a.nonce)
    for sig in (signal.SIGTERM,signal.SIGKILL):
        for pid,start in owned(a.nonce):
            try:
                p=pathlib.Path('/proc')/str(pid)
                if p.joinpath('stat').read_text().split(') ')[1].split()[19]==start and match(p.joinpath('environ').read_bytes(),a.nonce):os.kill(pid,sig)
            except (FileNotFoundError,ProcessLookupError):pass
        end=time.time()+2
        while owned(a.nonce) and time.time()<end:time.sleep(.1)
    remaining=owned(a.nonce);removed=[]
    if not remaining:
        root=pathlib.Path(tempfile.gettempdir()).resolve()
        for p in root.glob('qa403-native-'+a.nonce+'-*'):
            assert not p.is_symlink() and p.resolve().parent==root
            shutil.rmtree(p);removed.append(p.name)
    a.output.write_text(json.dumps({'schema':'issue403-scope-cleanup-v1','initial':initial,'remaining':remaining,'profilesRemoved':removed,'closed':not remaining},indent=2)+'\n');return int(bool(remaining))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--nonce',required=True);p.add_argument('--output',type=pathlib.Path,required=True);raise SystemExit(main(p.parse_args()))
