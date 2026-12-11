"""Bounded read-only pre-session status readiness. No driver/app launch or session authority."""
import base64,errno,http.client,json,time,pathlib
from urllib.error import URLError,HTTPError
from urllib.parse import urlsplit
from urllib.request import Request,build_opener,ProxyHandler,HTTPRedirectHandler
from processes import same,identity

def inspect_driver(pid):
    row=identity(pid)
    if row:row['exe']=str((pathlib.Path('/proc')/str(pid)/'exe').resolve(strict=True))
    return row

def owner(process,expected,inspect):
    actual_exit=process.poll();assert process.pid==expected['pid'] and actual_exit is None,'Owned driver is dead/foreign: '+json.dumps(dict(heldPid=process.pid,exitCode=actual_exit,expected=expected))
    current=inspect(expected['pid']);assert same(current,expected),'Driver birth/session/UID changed: '+json.dumps(dict(expected=expected,observed=current))
    assert current.get('exe')==expected.get('exe') and expected.get('exe'),'Driver executable identity changed'
    return current

class RefuseStatusRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None

def read_status(url,timeout):
    address=urlsplit(url);assert address.scheme=='http' and address.hostname=='127.0.0.1' and address.port and address.path=='/status' and not address.query and not address.fragment and address.username is None and address.password is None
    opener=build_opener(ProxyHandler({}),RefuseStatusRedirect())
    try:response=opener.open(Request(url,method='GET'),timeout=timeout)
    except HTTPError as error:response=error
    with response:
        effective=response.geturl();assert effective==url,'Foreign effective driver status URL: '+repr(effective)+' requested '+repr(url)
        raw=response.read(32769);assert len(raw)<=32768,'Bounded driver status body'
        return response.status,raw,effective

def status_schema(code,raw):
    assert type(code) is int and code==200,'Non-success driver status'
    assert isinstance(raw,bytes) and len(raw)<=32768
    def pairs(xs):
        value={}
        for k,v in xs:assert k not in value,'Duplicate driver status key';value[k]=v
        return value
    value=json.loads(raw,object_pairs_hook=pairs)
    assert isinstance(value,dict) and set(value)=={'value'} and isinstance(value['value'],dict)
    status=value['value'];assert set(status)<= {'ready','message'} and type(status.get('ready')) is bool,'Malformed W3C ready boolean'
    if 'message' in status:assert isinstance(status['message'],str)
    return status

def startup_transport(error):
    if isinstance(error,http.client.RemoteDisconnected):return True
    if isinstance(error,HTTPError):return False
    reason=error.reason if isinstance(error,URLError) else error
    return isinstance(reason,ConnectionRefusedError) and reason.errno in {errno.ECONNREFUSED,10061}

def wait_ready(url,process,expected,inspect,deadline,session_started,record,read=read_status,now=time.time,sleep=time.sleep,endpoint_check=None):
    address=urlsplit(url);assert address.scheme=='http' and address.hostname=='127.0.0.1' and address.port and address.path=='/status' and not address.query and not address.fragment and address.username is None and address.password is None
    attempts=0;last=now();emitted=0
    while True:
        assert now()>=last,'Readiness clock moved backwards'
        assert emitted+524288<=8*1024*1024,'Bounded readiness receipt reserve'
        attempts+=1;row=dict(attempt=attempts,method='GET',path='/status',deadline=deadline,started=now(),expectedDriver=expected,httpAttempted=False)
        retry=False
        try:
            assert not session_started(),'Status readiness is pre-session only'
            assert now()<deadline,'Original driver readiness deadline'
            row['driverBefore']=owner(process,expected,inspect)
            assert endpoint_check is not None,'Missing own endpoint binding'
            row['endpointsBefore']=endpoint_check()
            if not row['endpointsBefore']['ready']:
                row['outcome']='WAIT_OWN_ENDPOINTS';retry=True
            else:
                row['httpAttempted']=True
                code,raw,effective=read(url,min(2,deadline-now()));row.update(httpStatus=code,rawBase64=base64.b64encode(raw).decode(),effectiveURL=effective)
                assert effective==url,'Foreign effective driver status URL: '+repr(effective)+' requested '+repr(url)
                row['driverAfter']=owner(process,expected,inspect)
                assert not session_started(),'Session started during readiness'
                assert now()<deadline,'Original driver readiness deadline'
                row['endpointsAfter']=endpoint_check();assert row['endpointsAfter']['ready'],'Own endpoints lost during GET'
                status=status_schema(code,raw);row['status']=status
                if status['ready']:
                    row['outcome']='READY';return row
                row['outcome']='WAIT_NOT_READY';retry=True
        except BaseException as error:
            row.update(errorType=type(error).__name__,error=str(error),outcome='TERMINAL')
            if hasattr(error,'endpointEvidence'):row['endpointErrorEvidence']=error.endpointEvidence
            if startup_transport(error):
                try:
                    assert not session_started() and now()<deadline
                    row['driverAfterError']=owner(process,expected,inspect);row['outcome']='WAIT_STARTUP_TRANSPORT';retry=True
                except BaseException as gate:row['readinessGateError']=repr(gate)
            if not retry:raise
        finally:
            row['finished']=now();rollback=row['finished']<row['started']
            if rollback:row.update(outcome='TERMINAL',clockMovedBackwards=True)
            encoded=json.dumps(row);assert len(encoded.encode())<=524288,'Bounded status attempt record'
            emitted+=len(encoded.encode())+1;record(row);last=row['finished']
            assert not rollback,'Readiness clock moved backwards'
        remaining=deadline-now();assert remaining>0,'Original driver readiness deadline'
        sleep(min(.1,remaining))
