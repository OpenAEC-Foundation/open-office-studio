"""Read-only stock-host observations; never installs, downloads or authorizes a keyring."""
import hashlib,json,os,pathlib,signal,stat,subprocess,sys,time,traceback
KEYRING='/usr/share/keyrings/ubuntu-archive-keyring.gpg'
COMMANDS=[['dpkg-query','-W','-f','${Package} ${db:Status-Status} ${Version}\n','ubuntu-keyring'],['dpkg','--verify','ubuntu-keyring'],['dpkg-query','--search',KEYRING]]
sha=lambda b:hashlib.sha256(b).hexdigest()
now=lambda:int(time.time()*1000)
def failure(e):return {'type':type(e).__name__,'message':str(e)}
def metadata(s):return {'device':s.st_dev,'inode':s.st_ino,'mode':s.st_mode,'permissionsOctal':oct(stat.S_IMODE(s.st_mode)),'uid':s.st_uid,'gid':s.st_gid,'size':s.st_size,'mtimeNs':s.st_mtime_ns,'regular':stat.S_ISREG(s.st_mode),'symlink':stat.S_ISLNK(s.st_mode)}
def inspect_path(path):
    p=pathlib.Path(path);result={'path':str(p)}
    for label,read in [('lstat',p.lstat),('stat',p.stat),('realpath',lambda:os.path.realpath(p,strict=True))]:
        try:result[label]=metadata(read()) if label!='realpath' else read()
        except (OSError,ValueError) as e:result[label]={'error':failure(e)}
    return result
def read_keyring(path):
    result={'before':inspect_path(path)}
    try:
        with pathlib.Path(path).open('rb') as f:
            s=os.fstat(f.fileno());assert stat.S_ISREG(s.st_mode) and 0<s.st_size<=2*1024*1024,'not bounded regular keyring'
            data=f.read(2*1024*1024+1);assert len(data)==s.st_size and len(data)<=2*1024*1024
            result['openedFD']=metadata(s);result['bytes']=len(data);result['sha256']=sha(data)
    except (OSError,AssertionError) as e:result['readError']=failure(e)
    result['after']=inspect_path(path)
    result['stableBeforeAfter']=result['before']==result['after']
    return result
def original_gate(facts):
    before=facts['before'];s=before.get('stat',{});ls=before.get('lstat',{})
    if 'error' in s or 'error' in ls:return {'known':False,'result':None}
    predicates={'isFile':s['regular'],'notSymlink':not ls['symlink'],'uid0':s['uid']==0,'notGroupOrOtherWritable':not stat.S_IMODE(s['mode'])&0o022}
    return {'known':True,'predicates':predicates,'result':all(predicates.values()),'consumerAuthorization':False}
def run_command(argv,out,index,deadline,active):
    remaining=min(5,(deadline-now())/1000);assert remaining>0.1,'observation deadline'
    row={'argv':argv,'startedAtMs':now(),'timeoutSeconds':remaining}
    with (out/('command-'+str(index)+'.stdout')).open('wb') as stdout,(out/('command-'+str(index)+'.stderr')).open('wb') as stderr:
        p=subprocess.Popen(argv,stdout=stdout,stderr=stderr,start_new_session=True);active.append(p)
        try:row['exit']=p.wait(timeout=remaining)
        except subprocess.TimeoutExpired:row['timeout']=True
        finally:
            if p.poll() is None:
                os.killpg(p.pid,signal.SIGTERM)
                try:p.wait(timeout=min(1,max(.1,(deadline-now())/1000)))
                except subprocess.TimeoutExpired:os.killpg(p.pid,signal.SIGKILL);p.wait(timeout=1)
            active.remove(p)
    row['endedAtMs']=now()
    for kind in ['stdout','stderr']:
        data=(out/('command-'+str(index)+'.'+kind)).read_bytes();row[kind]={'bytes':len(data),'sha256':sha(data)}
    return row
def main(out,deadline):
    assert sys.platform=='linux' and os.environ.get('GITHUB_ACTIONS')=='true' and os.environ.get('RUNNER_ENVIRONMENT')=='github-hosted'
    out=pathlib.Path(out);out.mkdir(parents=True,exist_ok=True);active=[];report={'schema':'issue403-keyring-observations-v1','startedAtMs':now(),'workDeadlineMs':deadline,'commands':[],'consumerEligible':False,'nativeArms':0,'artifactTransferred':False,'installedAnything':False}
    def stop(*_):raise TimeoutError('preflight work clock ended')
    signal.signal(signal.SIGTERM,stop)
    try:
        assert now()<deadline
        data=pathlib.Path('/etc/os-release').read_bytes();assert len(data)<65536;(out/'os-release.txt').write_bytes(data)
        report['osReleaseSha256']=sha(data);report['uname']=list(os.uname());report['uid']=os.getuid();report['euid']=os.geteuid()
        report['host']={k:os.environ.get(k) for k in ['RUNNER_OS','RUNNER_ARCH','RUNNER_ENVIRONMENT','ImageOS','ImageVersion','GITHUB_RUN_ID','GITHUB_RUN_ATTEMPT','GITHUB_JOB','GITHUB_SHA','GITHUB_WORKFLOW_SHA','GITHUB_WORKFLOW_REF']}
        assert b'ID=ubuntu\n' in data and b'VERSION_ID="22.04"' in data
        report['parents']=[inspect_path(p) for p in ['/usr','/usr/share','/usr/share/keyrings']]
        report['keyring']=read_keyring(KEYRING)
        for i,argv in enumerate(COMMANDS):report['commands'].append(run_command(argv,out,i,deadline,active))
        report['originalGateObservation']=original_gate(report['keyring']);report['observationsComplete']=all(not r.get('timeout') for r in report['commands'])
    except BaseException as e:report['error']={**failure(e),'stack':traceback.format_exc()};report['observationsComplete']=False
    finally:
        signal.signal(signal.SIGTERM,signal.SIG_IGN)
        for p in active:
            if p.poll() is None:os.killpg(p.pid,signal.SIGKILL);p.wait(timeout=1)
        report['ownCommandsClosed']=all(p.poll() is not None for p in active);report['endedAtMs']=now();report['withinWorkDeadline']=now()<=deadline
        (out/'observations.json').write_text(json.dumps(report,indent=2)+'\n')
    return 0 if report['observationsComplete'] and report['withinWorkDeadline'] and report['ownCommandsClosed'] else 1
if __name__=='__main__':sys.exit(main(sys.argv[1],int(sys.argv[2])))
