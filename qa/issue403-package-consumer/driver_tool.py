"""Qualify the successful locked own-root tool install, never a rejected --version call."""
import hashlib,os,pathlib,re,shutil,stat
def identity(s):return {k:getattr(s,k) for k in ['st_dev','st_ino','st_mode','st_uid','st_gid','st_size','st_mtime_ns','st_ctime_ns']}
def verify_records(install_log,list_log,record):
    marker=b'Installed package `tauri-driver v2.1.0` (executable `tauri-driver`)'
    assert install_log.count(marker)==1,'missing/ambiguous successful pinned installation'
    assert list_log==b'tauri-driver v2.1.0:\n    tauri-driver\n','unexpected own-root installed package list'
    assert record['path']==record['resolved']==record['which']==record['expected'],'wrong executable path'
    assert record['binEntries']==['tauri-driver'] and record['regular'] and not record['symlink'] and record['uid']==record['runnerUID']
    assert record['mode']&0o111 and not record['mode']&0o022 and record['stable'] and record['elfAMD64']
    assert 0<record['bytes']<=64*1024*1024 and re.fullmatch('[0-9a-f]{64}',record['sha256'])
    return {'version':'2.1.0','ownRootCargoListExact':True,'successfulLockedInstallRequired':True,'binary':record}
def verify_driver(install_log,list_log,root,path_env):
    root=pathlib.Path(root).resolve();binary=root/'bin/tauri-driver';before=binary.lstat();assert stat.S_ISREG(before.st_mode) and not binary.is_symlink() and 0<before.st_size<=64*1024*1024
    digest=hashlib.sha256();size=0;header=b''
    with binary.open('rb') as f:
        opened=os.fstat(f.fileno());assert identity(opened)==identity(before)
        while True:
            data=f.read(65536)
            if not data:break
            if not header:header=data[:64]
            size+=len(data);assert size<=64*1024*1024;digest.update(data)
        after_fd=os.fstat(f.fileno())
    after=binary.lstat();record={'path':str(binary),'resolved':str(binary.resolve()),'which':shutil.which('tauri-driver',path=path_env),'expected':str(root/'bin/tauri-driver'),'binEntries':sorted(p.name for p in (root/'bin').iterdir()),'regular':stat.S_ISREG(before.st_mode),'symlink':stat.S_ISLNK(before.st_mode),'uid':before.st_uid,'runnerUID':os.geteuid(),'mode':stat.S_IMODE(before.st_mode),'stable':identity(before)==identity(opened)==identity(after_fd)==identity(after),'statBracket':{'before':identity(before),'openedFD':identity(opened),'afterFD':identity(after_fd),'afterPath':identity(after)},'bytes':size,'sha256':digest.hexdigest(),'elfAMD64':header[:6]==b'\x7fELF\x02\x01' and header[18:20]==b'\x3e\x00'}
    return verify_records(install_log,list_log,record)
