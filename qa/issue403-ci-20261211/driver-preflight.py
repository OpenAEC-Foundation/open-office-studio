"""Own no-app driver interface preflight inside the original setup clock."""
import json,os,pathlib,socket,subprocess,sys,time,traceback
from authority import load
from controller import ROOT,OUT,file_hash,dump,qualify_tools
from processes import identity,same,running_elf
from driver_readiness import wait_ready,owner,inspect_driver
from driver_ownership import endpoint_check as bind_endpoints


def main():
    plan=load('setup',30000);out=OUT/'driver-preflight';out.mkdir(exist_ok=False)
    tools=json.loads((OUT/'tools.json').read_bytes());qualify_tools(tools)
    tool=tools['tauri-driver'];assert file_hash(pathlib.Path(tool['path']))['sha256']==tool['sha256']
    deadline=min(time.time()+25,plan['setupEndMs']/1000-5)
    with socket.socket() as proxy,socket.socket() as backend:
        proxy.bind(('127.0.0.1',0));backend.bind(('127.0.0.1',0));port=proxy.getsockname()[1];native_port=backend.getsockname()[1]
    assert port!=native_port
    report=dict(appNormalLifecycleQualified=False,appLaunched=False,sessionCreated=False,inputSent=False,ready=False,driverClosed=False,driverExitNormal=False,deadline=deadline)
    profile=out/'driver-profile';profile.mkdir()
    child_env={**os.environ,**{'XDG_'+kind+'_HOME':str(profile/kind.lower()) for kind in ['CONFIG','DATA','CACHE']}}
    report['driverProfile']=str(profile)
    driver=None;expected=None
    def record(row):
        assert sum(path.stat().st_size for path in [out/'driver.stdout',out/'driver.stderr'] if path.exists())<=4*1024*1024,'Bounded own driver logs'
        assert not (out/'status.jsonl').exists() or (out/'status.jsonl').stat().st_size<=8*1024*1024,'Bounded readiness receipts'
        with (out/'status.jsonl').open('a') as f:f.write(json.dumps(row)+'\n')
    try:
        with (out/'driver.stdout').open('xb') as stdout,(out/'driver.stderr').open('xb') as stderr:
            driver=subprocess.Popen([tool['path'],'--port',str(port),'--native-port',str(native_port),'--native-driver',tools['WebKitWebDriver']['path']],stdout=stdout,stderr=stderr,env=child_env)
            expected=inspect_driver(driver.pid);assert expected and expected['uid']==os.getuid() and expected['exe']==tool['path']
            report['driver']=expected;report['ports']=dict(proxy=port,native=native_port)
            report['runningDriverELF']=running_elf(expected,pathlib.Path(tool['path']),tool['sha256'])
            endpoints=bind_endpoints(expected,tools,plan['request']['nonce'],port,native_port,deadline)
            report['readyStatus']=wait_ready('http://127.0.0.1:'+str(port)+'/status',driver,expected,inspect_driver,deadline,lambda:False,record,endpoint_check=endpoints);report['ready']=True
    except BaseException as error:report['primaryError']=dict(message=str(error),stack=traceback.format_exc());raise
    finally:
        if driver:
            try:
                if driver.poll() is None:
                    owner(driver,expected,inspect_driver);driver.terminate();report['stopRequested']='OWN_SIGTERM'
                try:driver.wait(timeout=min(3,max(.1,plan['setupEndMs']/1000-time.time())))
                except subprocess.TimeoutExpired:
                    owner(driver,expected,inspect_driver);driver.kill();driver.wait(timeout=1);report['forcedStop']=True
                report.update(driverClosed=driver.poll() is not None,exitCode=driver.returncode,driverExitNormal=driver.returncode==0 and not report.get('forcedStop'))
            except BaseException as error:report['cleanupError']=repr(error)
        report['finished']=time.time()
        try:
            report['toolAfter']=file_hash(pathlib.Path(tool['path']));assert report['toolAfter']['sha256']==tool['sha256']
        except BaseException as error:report['toolAfterError']=repr(error)
        try:dump(out/'report.json',report)
        except BaseException as error:
            print(json.dumps(dict(primaryError=report.get('primaryError'),proofWriteError=repr(error))),file=sys.stderr)
            if not report.get('primaryError'):raise
    assert report['ready'] and report['driverExitNormal'] and report['driverClosed'] and not report.get('cleanupError') and not report.get('toolAfterError') and time.time()<plan['setupEndMs']/1000
if __name__=='__main__':main()
