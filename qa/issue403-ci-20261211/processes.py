"""Owned-session command controller. Linux execution only in an explicitly allocated CI job."""
import hashlib,json,os,pathlib,signal,subprocess,time
import sys
def identity(pid,proc=pathlib.Path('/proc')):
    try:
        p=proc/str(pid);s=(p/'stat').read_text().split(') ')[1].split()
        return dict(pid=int(pid),ppid=int(s[1]),pgid=int(s[2]),sid=int(s[3]),start=int(s[19]),uid=p.stat().st_uid,state=s[0])
    except (OSError,ValueError,IndexError):return None
def owned(i,leader):return bool(i and i['sid']==leader['pid'] and i['start']>=leader['start'] and i['uid'] in (leader['uid'],0))
def same(a,b):return bool(a and b and all(a[k]==b[k] for k in ['pid','pgid','sid','start','uid']))
def running_elf(item,expected_path,expected_hash):
    assert same(identity(item['pid']),item)
    p=pathlib.Path('/proc')/str(item['pid'])/'exe';assert p.resolve()==expected_path.resolve()
    with p.open('rb') as f:
        a=os.fstat(f.fileno());assert 0<a.st_size<=256*1024*1024
        digest=hashlib.file_digest(f,'sha256').hexdigest();b=os.fstat(f.fileno())
    assert (a.st_dev,a.st_ino,a.st_size,a.st_mtime_ns)==(b.st_dev,b.st_ino,b.st_size,b.st_mtime_ns)
    assert digest==expected_hash and same(identity(item['pid']),item) and p.resolve()==expected_path.resolve()
    return dict(identity=item,sha256=digest,bytes=b.st_size,stat=[b.st_dev,b.st_ino,b.st_size,b.st_mtime_ns])
def members(leader):return [i for p in pathlib.Path('/proc').glob('[0-9]*') if owned(i:=identity(p.name),leader)]
def close_owned(leader,end):
    rows=[]
    for sig in [signal.SIGTERM,signal.SIGKILL]:
        candidates=members(leader);assert len(candidates)<=256,'Bounded own-session closure inventory'
        for before in candidates:
            if time.time()>=end:return dict(interventions=rows,remaining=members(leader),deadlineExpired=True)
            if not same(identity(before['pid']),before):continue
            # Only exact still-owned PID/birth/session/UID. Never names, killall, or shared desktop processes.
            if before['uid']==os.getuid():os.kill(before['pid'],sig)
            else:subprocess.run(['sudo','-n','kill','-'+str(int(sig)),str(before['pid'])],check=True,timeout=max(.1,min(2,end-time.time())))
            rows.append(dict(identity=before,signal=int(sig)))
        until=min(end,time.time()+3)
        while time.time()<until and members(leader):time.sleep(.1)
    return dict(interventions=rows,remaining=members(leader))
def execute(argv,cwd,env,deadline,output):
    output=pathlib.Path(output);output.parent.mkdir(parents=True,exist_ok=True)
    assert deadline>time.time() and not output.with_suffix('.json').exists()
    state=dict(argv=argv,cwd=str(cwd),started=time.time(),normal=False)
    out=output.with_suffix('.stdout');err=output.with_suffix('.stderr')
    with out.open('xb') as o,err.open('xb') as e:
        # A fixed stdin acknowledgement keeps even a fast command from exiting before birth ownership is recorded.
        wrapper="import json,os,sys; a=json.loads(sys.argv[1]); assert sys.stdin.buffer.read(1)==b'1'; os.execvpe(a[0],a,os.environ)"
        child=subprocess.Popen([sys.executable,'-c',wrapper,json.dumps(argv)],cwd=cwd,env=env,stdin=subprocess.PIPE,stdout=o,stderr=e,start_new_session=True)
        leader=None;qualified=False;acknowledged=False;state['ownedChildPid']=child.pid
        try:
            leader=identity(child.pid)
            assert leader and leader['pid']==leader['sid'] and leader['uid']==os.getuid(),'Own blocked wrapper birth/session/UID unavailable'
            qualified=True
            state['leader']=leader
            output.with_suffix('.json').write_text(json.dumps(state,indent=2)+'\n')
            child.stdin.write(b'1');child.stdin.close()
            acknowledged=True
            while child.poll() is None:
                assert time.time()<deadline,'Original command deadline'
                assert out.stat().st_size+err.stat().st_size<=32*1024*1024,'Bounded command logs'
                time.sleep(.1)
            state['exitCode']=child.wait();assert state['exitCode']==0,'First command failure'
            assert out.stat().st_size+err.stat().st_size<=32*1024*1024,'Bounded final command logs'
            assert not members(leader),'Command root exit is not descendant closure'
            state['normal']=True
        except BaseException as ex:
            state['primaryError']=repr(ex)
            try:
                if not acknowledged:
                    # The directly spawned Python wrapper has not received exec authority. EOF cannot run argv.
                    if child.stdin and not child.stdin.closed:child.stdin.close()
                if qualified:state['closure']=close_owned(leader,min(time.time()+8,deadline+10))
            except BaseException as cleanup:state['cleanupError']=repr(cleanup)
            try:child.wait(timeout=1)
            except subprocess.TimeoutExpired:pass
            raise
        finally:
            state['finished']=time.time();state['acknowledged']=acknowledged;state['ownershipQualified']=qualified;state['remaining']=members(leader) if qualified else []
            state['ownedRootExitObserved']=child.poll() is not None
            if state['ownedRootExitObserved']:state['actualReturnCode']=child.returncode
            for name,p in [('stdout',out),('stderr',err)]:
                try:
                    with p.open('rb') as f:state[name+'Sha256']=hashlib.file_digest(f,'sha256').hexdigest()
                except BaseException as finalize:state.setdefault('finalizeErrors',[]).append(repr(finalize))
            if state.get('finalizeErrors'):state['commandExitNormal']=state['normal'];state['normal']=False
            try:output.with_suffix('.json').write_text(json.dumps(state,indent=2)+'\n')
            except BaseException as proof:
                print(json.dumps(dict(commandPrimaryError=state.get('primaryError'),proofWriteError=repr(proof))),file=sys.stderr)
                if not state.get('primaryError'):raise
            if state.get('finalizeErrors') and not state.get('primaryError'):raise RuntimeError('Own command proof finalization failed')
    return state
