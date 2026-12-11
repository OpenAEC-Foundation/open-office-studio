"""Read-only Linux own driver/backend port binding; called only by allocated pre-session scopes."""
import os,pathlib,re,time
from processes import identity,same,running_elf

def listeners(port,deadline,proc=pathlib.Path('/proc')):
    found=[]
    for name in ['tcp','tcp6']:
        assert time.time()<deadline
        with (proc/'net'/name).open('rb') as f:raw=f.read(4*1024*1024+1)
        assert len(raw)<=4*1024*1024
        lines=raw.decode('ascii').splitlines();assert len(lines)<=16384
        for line in lines[1:]:
            assert time.time()<deadline;fields=line.split()
            if len(fields)>=10 and fields[3]=='0A' and int(fields[1].split(':')[1],16)==port:found.append(dict(table=name,local=fields[1],inode=fields[9]))
    return found

def fd_sockets(pid,deadline,proc=pathlib.Path('/proc')):
    values=set();paths=list((proc/str(pid)/'fd').iterdir());assert len(paths)<=2048
    for path in paths:
        assert time.time()<deadline
        try:link=os.readlink(path)
        except FileNotFoundError:continue
        match=re.fullmatch(r'socket:\[(\d+)\]',link)
        if match:values.add(match.group(1))
    return values

def port_argument(argv,port):
    expected=str(port);tokens=[]
    for at,value in enumerate(argv[1:],1):
        if value in ['-p','--port']:
            assert at+1<len(argv);tokens.append(argv[at+1])
        elif value.startswith('--port='):tokens.append(value.split('=',1)[1])
    assert tokens==[expected],'Backend argv has wrong/ambiguous native port'

def validate_snapshot(snapshot,driver,tools,scope,proxy_port,native_port,previous=None):
    assert proxy_port!=native_port and snapshot['driver']==driver
    backend=snapshot.get('backend')
    if backend:
        assert backend['ppid']==driver['pid'] and backend['uid']==driver['uid'] and backend['start']>=driver['start'],'Foreign backend ancestry/birth/UID'
        assert backend['exe']==tools['WebKitWebDriver']['path'] and snapshot['backendSHA256']==tools['WebKitWebDriver']['sha256']
        assert snapshot['backendScope']==scope and snapshot['backendArgv'][0]==tools['WebKitWebDriver']['path']
        port_argument(snapshot['backendArgv'],native_port)
        if previous:assert same(previous,backend),'Backend birth changed; no restart acceptance'
    elif previous:raise AssertionError('Observed backend disappeared')
    for key,pid in [('proxy',driver['pid']),('native',backend['pid'] if backend else None)]:
        rows=snapshot[key+'Listeners'];assert len(rows)<=4
        if rows:assert pid is not None and {x['inode'] for x in rows}<=set(snapshot[key+'FDs']),'Foreign listener cannot qualify own readiness'
    snapshot['ready']=bool(backend and snapshot['proxyListeners'] and snapshot['nativeListeners'])
    return snapshot

def endpoint_check(driver,tools,scope,proxy_port,native_port,deadline,proc=pathlib.Path('/proc')):
    previous=None
    def observe():
        nonlocal previous
        snapshot=dict(expectedDriver=driver,proxyPort=proxy_port,nativePort=native_port)
        try:
            assert time.time()<deadline and re.fullmatch('[a-f0-9]{32}',scope)
            current=identity(driver['pid'],proc);assert same(current,driver)
            assert str((proc/str(driver['pid'])/'exe').resolve(strict=True))==tools['tauri-driver']['path']
            candidates=[];paths=list(proc.glob('[0-9]*'));assert len(paths)<=8192
            for path in paths:
                assert time.time()<deadline
                item=identity(path.name,proc)
                if not item or item['ppid']!=driver['pid']:continue
                try:exe=str(path.joinpath('exe').resolve(strict=True))
                except FileNotFoundError:continue
                if exe==tools['WebKitWebDriver']['path']:item['exe']=exe;candidates.append(item)
            snapshot['backendCandidates']=candidates
            assert len(candidates)<=1,'Ambiguous own WebKit backend';backend=candidates[0] if candidates else None
            snapshot.update(dict(driver=driver,backend=backend,proxyListeners=listeners(proxy_port,deadline,proc),nativeListeners=listeners(native_port,deadline,proc),proxyFDs=sorted(fd_sockets(driver['pid'],deadline,proc)),nativeFDs=[]))
            if backend:
                path=proc/str(backend['pid'])
                with path.joinpath('cmdline').open('rb') as f:argv=f.read(32769)
                assert len(argv)<=32768
                with path.joinpath('environ').open('rb') as f:environment=f.read(2*1024*1024+1)
                assert len(environment)<=2*1024*1024
                snapshot.update(backendArgv=[x.decode('utf-8') for x in argv.split(b'\0') if x],backendScope=scope if os.fsencode('OOS_SCOPE='+scope) in environment.split(b'\0') else None,backendSHA256=running_elf(backend,pathlib.Path(tools['WebKitWebDriver']['path']),tools['WebKitWebDriver']['sha256'])['sha256'],nativeFDs=sorted(fd_sockets(backend['pid'],deadline,proc)))
            assert same(identity(driver['pid'],proc),driver)
            if backend:assert same(identity(backend['pid'],proc),backend)
            result=validate_snapshot(snapshot,driver,tools,scope,proxy_port,native_port,previous)
            if backend:previous=backend
            assert time.time()<deadline
            return result
        except BaseException as error:
            error.endpointEvidence=snapshot
            raise

    return observe
