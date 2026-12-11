"""Owned-session command controller. Linux execution only in an explicitly allocated CI job."""
import hashlib,json,os,pathlib,signal,subprocess,time
import sys
def identity(pid,proc=pathlib.Path('/proc')):
    try:
        p=proc/str(pid);s=(p/'stat').read_text().split(') ')[1].split()
        return dict(pid=int(pid),ppid=int(s[1]),pgid=int(s[2]),sid=int(s[3]),start=int(s[19]),uid=p.stat().st_uid,state=s[0])
    except (OSError,ValueError,IndexError):return None
def owned(i,leader):
    if not i or i['sid']!=leader['pid'] or i['start']<leader['start'] or i['uid'] not in (leader['uid'],0):return False
    # A numerical session identifier is not authority for a new birth of its leader.
    return i['pid']!=leader['pid'] or same(i,leader)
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
class OwnershipLeaseError(RuntimeError):
    def __init__(self,leader,observed):
        self.leader=leader;self.observed=observed
        super().__init__('Foreign/reused session-leader birth: '+json.dumps(dict(original=leader,observed=observed),sort_keys=True))

def verify_lease(leader,proc=pathlib.Path('/proc')):
    current=identity(leader['pid'],proc)
    if current and not same(current,leader):raise OwnershipLeaseError(leader,current)
    # An absent original leader permits only still-owned orphan descendants, not a later leader birth.
    return current

def members(leader,proc=pathlib.Path('/proc')):
    verify_lease(leader,proc);rows=[]
    for path in proc.glob('[0-9]*'):
        item=identity(path.name,proc)
        if item and item['pid']==leader['pid'] and not same(item,leader):raise OwnershipLeaseError(leader,item)
        if owned(item,leader):
            if 'allowedMembers' in leader and not any(same(item,known) for known in leader['allowedMembers']):raise OwnershipLeaseError(leader,item)
            rows.append(item)
    verify_lease(leader,proc)
    return rows
def cleanup_lease(receipt):
    # A completed session is never reopened as signal authority by later cleanup.
    assert receipt.get('ownershipQualified') is True and isinstance(receipt.get('leaseClosed'),bool),'Missing terminal ownership lease'
    remaining=receipt.get('remaining')
    assert isinstance(remaining,list) and len(remaining)<=256,'Missing exact terminal membership witness'
    if receipt['leaseClosed']:
        assert remaining==[] and receipt.get('ownedRootExitObserved') is True,'Unqualified closed lease'
        return None
    assert remaining,'Unknown terminal membership cannot grant cleanup authority'
    leader=receipt['leader'];assert all(owned(item,leader) for item in remaining)
    return {**leader,'allowedMembers':remaining}

def close_owned(leader,end,proc=pathlib.Path('/proc')):
    rows=[]
    for sig in [signal.SIGTERM,signal.SIGKILL]:
        candidates=members(leader,proc);assert len(candidates)<=256,'Bounded own-session closure inventory'
        for before in candidates:
            if time.time()>=end:return dict(interventions=rows,remaining=members(leader,proc),deadlineExpired=True)
            if not same(identity(before['pid'],proc),before):continue
            verify_lease(leader,proc)
            # Only exact still-owned PID/birth/session/UID. Never names, killall, or shared desktop processes.
            if before['uid']==os.getuid():os.kill(before['pid'],sig)
            else:subprocess.run(['sudo','-n','kill','-'+str(int(sig)),str(before['pid'])],check=True,timeout=max(.1,min(2,end-time.time())))
            rows.append(dict(identity=before,signal=int(sig)))
        until=min(end,time.time()+3)
        while time.time()<until and members(leader,proc):time.sleep(.1)
    return dict(interventions=rows,remaining=members(leader,proc))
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
            state['finished']=time.time();state['acknowledged']=acknowledged;state['ownershipQualified']=qualified
            try:state['remaining']=members(leader) if qualified else []
            except BaseException as lease_error:
                state['leaseClosureUnknown']=repr(lease_error);state['commandExitNormal']=state['normal'];state['normal']=False
                if not state.get('primaryError'):state['primaryError']=repr(lease_error)
            state['ownedRootExitObserved']=child.poll() is not None
            state['leaseClosed']=state['ownedRootExitObserved'] and 'remaining' in state and not state['remaining'] and 'leaseClosureUnknown' not in state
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
            if state.get('leaseClosureUnknown') and state.get('commandExitNormal'):raise RuntimeError('Own command closure lease unknown')
    return state
