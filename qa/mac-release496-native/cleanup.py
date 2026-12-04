"""Only the allocated nonce's paths and identity-verified processes. No app input."""
from pathlib import Path
import json,os,shutil,signal,sys,time,subprocess
from contract import *
from commands import Commands

def removable(path,root):
    path=Path(path);root=Path(root).resolve()
    require(not path.is_symlink() and path.resolve().parent==root,'Removal target not an immediate owned child')
    require(not os.path.ismount(path),'Refuse mounted target')
    for directory,dirs,_ in os.walk(path,followlinks=False):
        require(not os.path.ismount(directory),'Refuse unknown mounted child')
        for name in dirs:require(not os.path.ismount(Path(directory)/name),'Refuse known mounted child')
    return path

def seal(proof):
    proof=Path(proof);index=proof/'evidence-index.json'
    if index.exists():index.unlink()
    files=[{'file':f.relative_to(proof).as_posix(),'bytes':f.stat().st_size,'sha256':digest(f)} for f in sorted(proof.rglob('*')) if f.is_file() and not f.is_symlink() and not f.name.endswith('.unsealed')]
    write_json(index,{'files':files,'fullProductAcceptance':False,'unsealedFilesExcluded':True})

def cleanup(a,approval_sha,proof):
    require(sys.platform=='darwin' and os.environ.get('GITHUB_ACTIONS')=='true','Own Mac CI cleanup only')
    require(a.get('appCommit')==APP and re.fullmatch('[a-f0-9]{32}',a.get('nonce','')),'Wrong cleanup scope')
    temp=Path(os.environ['RUNNER_TEMP']).resolve();own=temp/('mac496-'+a['nonce']);proof=Path(proof).resolve()
    end=float(os.environ['OOS_MAC496_ALLOCATION_END'])-45
    result={'status':'NOTHING_TO_REMOVE','forcedOwnAppStop':False,'normalLifecycle':True,'errors':[],'ownRoot':str(own)}
    if not own.exists():return result
    require(not own.is_symlink() and own.resolve().parent==temp,'Unsafe own root')
    owner=json.loads((own/'owner.json').read_bytes())
    require(owner=={'nonce':a['nonce'],'source':APP,'consumerCommit':a['producerCommit'],'approvalSha256':approval_sha},'Unknown own marker')
    logs=own/'proof'/('cleanup-commands-'+str(time.time_ns()));commands=Commands(logs);commands.deadline=end
    helper=own/'mac496-helper';env=safe_env(a['nonce']);unsealed=list((own/'proof').rglob('*.unsealed'))
    if unsealed:result['errors'].append('Undrained command logs retained; no stable cleanup assertion')
    def invoke(op,request):
        path=own/'guard'/('cleanup-'+str(time.time_ns())+'.json');write_json(path,request)
        rec,out,_=commands.run([helper,op,path],env=env,timeout=6)
        return json.loads(out)
    try:
        base=own/'guard/base-request.json';requests=[json.loads(f.read_bytes()) for f in sorted((own/'processes').glob('*.json'))]
        if base.exists() and helper.is_file():
            base_request=json.loads(base.read_bytes());apps=invoke('list-cleanup',base_request).get('apps',[])
            for app in apps:
                if app.get('executable')==base_request['executable'] and not any(r['pid']==app['pid'] for r in requests):
                    requests.append(dict(base_request,pid=app['pid'],birth=app['birth']))
        for request in requests:
            require(request['nonce']==a['nonce'] and request['root']==str(own),'Foreign cleanup PID request')
            state=invoke('identity-cleanup',request)
            if state.get('status')=='owned-running':
                # Immediately revalidate birth/executable before signaling only this own PID.
                require(invoke('identity-cleanup',request).get('status')=='owned-running','Cleanup PID ownership changed')
                result['forcedOwnAppStop']=True;os.kill(request['pid'],signal.SIGTERM);until=min(time.time()+6,end)
                while time.time()<until and invoke('identity-cleanup',request).get('status')!='not-running':time.sleep(.15)
                require(invoke('identity-cleanup',request).get('status')=='not-running','Own app did not terminate after cleanup TERM')
        if (own/'profiles.json').exists():
            # No other Suite may have acquired shared per-user profile paths.
            request=json.loads(next((own/'guard').glob('base-request*.json')).read_bytes())
            require(invoke('list-cleanup',request).get('apps')==[],'A Suite process still owns per-user profiles')
            profiles=json.loads((own/'profiles.json').read_bytes());base=Path.home()/'Library'
            expected=[base/n/'org.openaec.office-studio' for n in ['Application Support','Caches','WebKit']]
            require(profiles['paths']==[str(p) for p in expected] and profiles['allAbsentBefore'] is True,'Unowned profile set')
            if any(path.exists() or path.is_symlink() for path in expected):
                marker=expected[0]/'.mac496-owner.json'
                require(json.loads(marker.read_bytes())==owner,'Profile ownership marker differs')
                for path in expected:removable(path,path.parent)
                for path in expected:
                    if path.exists():shutil.rmtree(path)
    except Exception as error:result['errors'].append('Own process/profile cleanup blocked: '+str(error)[:300])
    mount=own/'mount'
    if mount.exists() and os.path.ismount(mount):
        try:
            commands.run(['/usr/bin/hdiutil','detach',mount],timeout=40)
        except Exception as error:result['errors'].append('Own detach blocked: '+str(error)[:200])
    try:removable(own,temp)
    except ValueError as error:result['errors'].append(str(error))
    result['normalLifecycle']=not result['forcedOwnAppStop'] and not result['errors']
    result['status']='CLEANUP_PASS' if not result['errors'] else 'CLEANUP_INCOMPLETE_ROOT_RETAINED'
    if (own/'guard').exists():shutil.copytree(own/'guard',own/'proof'/'guard-payloads',dirs_exist_ok=True)
    shutil.copytree(own/'proof',proof,dirs_exist_ok=True)
    if not result['errors']:shutil.rmtree(own)
    return result

def main():
    a_path=Path(sys.argv[1]);a=json.loads(a_path.read_bytes());proof=Path(sys.argv[2]);proof.mkdir(parents=True,exist_ok=True)
    record=proof/'always-cleanup.json'
    if record.exists():raise ValueError('No second cleanup stage')
    try:result=cleanup(a,sha(a_path.read_bytes()),proof)
    except Exception as error:result={'status':'CLEANUP_BLOCKED','normalLifecycle':False,'error':str(error)[:400]}
    write_json(record,result);seal(proof)
    return 0 if result['normalLifecycle'] else 1

if __name__=='__main__':raise SystemExit(main())
