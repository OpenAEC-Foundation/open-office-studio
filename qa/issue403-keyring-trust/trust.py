"""Opt-in exact-payload proposal. Not wired to any consumer; no APT/download/install behavior."""
import hashlib,json,os,pathlib,stat,sys
HERE=pathlib.Path(__file__).parent
POLICY_BYTES=(HERE/'policy.json').read_bytes();POLICY=json.loads(POLICY_BYTES)
sha=lambda b:hashlib.sha256(b).hexdigest()
EMPTY=sha(b'')
def opt_in(request):
    value=request.get('keyringTrust')
    if value is None:return False  # Existing strict-stock policy, never automatically changed.
    assert isinstance(value,dict) and value.get('approved') is True
    assert value=={'approved':True,'mode':POLICY['name'],'policySha256':sha(POLICY_BYTES)}
    return True
def facts(s):return {'device':s.st_dev,'inode':s.st_ino,'mode':s.st_mode,'uid':s.st_uid,'gid':s.st_gid,'size':s.st_size,'mtimeNs':s.st_mtime_ns,'ctimeNs':s.st_ctime_ns}
def stable_regular(record):
    a=record['lstatBefore'];assert a==record['fdBefore']==record['fdAfter']==record['lstatAfter'],'unstable identity/metadata'
    assert stat.S_ISREG(a['mode']) and not stat.S_ISLNK(a['mode']) and a['size']==POLICY['payloadBytes']
    assert record['path']==record['realpathBefore']==record['realpathAfter'],'symlink or changed path'
    return a
def qualify_source(request,record,data,package):
    assert opt_in(request) is True,'pinned payload lane must be explicitly opted in'
    assert record['path']==POLICY['sourcePath'];a=stable_regular(record)
    assert a['uid']==POLICY['sourceUID'] and a['gid']==POLICY['sourceGID']
    assert oct(stat.S_IMODE(a['mode'])) in POLICY['sourceAllowedModesOctal'],'unreviewed mode'
    assert len(data)==POLICY['payloadBytes'] and sha(data)==POLICY['payloadSha256'],'not the independently published payload'
    assert package=={'status':'ubuntu-keyring installed 2021.03.26 all\n','verifyExit':0,'verifyStdoutSha256':EMPTY,'verifyStderrSha256':EMPTY,'search':'ubuntu-keyring: /usr/share/keyrings/ubuntu-archive-keyring.gpg\n'}
    return {'policySha256':sha(POLICY_BYTES),'source':record,'payloadBytes':len(data),'payloadSha256':sha(data),'sourceWasNotModified':True,'consumerAuthorization':False}
def qualify_private_copy(record,data,directory,runner_uid):
    a=stable_regular(record)
    assert a['uid']==runner_uid and stat.S_IMODE(a['mode'])==0o644
    assert stat.S_ISDIR(directory['mode']) and not stat.S_ISLNK(directory['mode']) and directory['uid']==runner_uid and stat.S_IMODE(directory['mode'])==0o755
    assert pathlib.PurePosixPath(record['path']).parent==pathlib.PurePosixPath(directory['path'])
    assert len(data)==POLICY['payloadBytes'] and sha(data)==POLICY['payloadSha256']
    return {'copy':record,'directory':directory,'payloadSha256':sha(data),'copyModeOctal':'0o644','newDirectoryCreationRequired':True,'consumerAuthorization':False}
def read_fd(path):
    # Future Linux-only reader: exact size, O_NOFOLLOW and the same opened FD bracket.
    # It does not create/change source permissions or authorize a consumer.
    assert sys.platform=='linux'
    p=pathlib.Path(path);before=facts(p.lstat());real_before=os.path.realpath(p,strict=True)
    fd=os.open(p,os.O_RDONLY|os.O_NOFOLLOW|os.O_CLOEXEC)
    try:
        fd_before=facts(os.fstat(fd));assert stat.S_ISREG(fd_before['mode']) and fd_before['size']==POLICY['payloadBytes']
        chunks=[];remaining=POLICY['payloadBytes']+1
        while remaining:
            data=os.read(fd,min(4096,remaining))
            if not data:break
            chunks.append(data);remaining-=len(data)
        raw=b''.join(chunks);fd_after=facts(os.fstat(fd))
    finally:os.close(fd)
    record={'path':str(p),'lstatBefore':before,'fdBefore':fd_before,'fdAfter':fd_after,'lstatAfter':facts(p.lstat()),'realpathBefore':real_before,'realpathAfter':os.path.realpath(p,strict=True)}
    stable_regular(record);assert len(raw)==POLICY['payloadBytes'];return raw,record
def check_private(scope):
    base=pathlib.Path(scope['base']);assert not base.is_symlink();directory={'path':str(base),**facts(base.lstat())}
    raw,record=read_fd(base/'ubuntu-archive-keyring.gpg');return qualify_private_copy(record,raw,directory,os.geteuid())
