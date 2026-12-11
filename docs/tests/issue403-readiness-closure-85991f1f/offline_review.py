"""Exact source closure using real urllib opener/handlers, fake terminal transport only."""
import hashlib, importlib, io, json, pathlib, subprocess, sys, unittest, urllib.request
from unittest.mock import patch
from urllib.response import addinfourl
SOURCE='85991f1f317bf6ac81898f4ca6a82f0af9594bdd'
REPO=pathlib.Path('C:/Users/alper/.codex/worktrees/issue403-ci-20261211/open-office-studio')
OUT=pathlib.Path(__file__).resolve().parent
assert subprocess.check_output(['git','rev-parse','HEAD'],cwd=REPO).decode().strip()==SOURCE
manifest_raw=subprocess.check_output(['git','show',SOURCE+':qa/issue403-ci-20261211/manifest.json'],cwd=REPO)
assert hashlib.sha256(manifest_raw).hexdigest()=='f424538946ef06691d3525aaf31c059bd33e00c0abf0ca75cd8bcd442a1d0b75'
manifest=json.loads(manifest_raw);assert len(manifest['inputs'])==84
for row in manifest['inputs']:
    raw=subprocess.check_output(['git','show',SOURCE+':'+row['path']],cwd=REPO)
    assert len(raw)==row['bytes'] and hashlib.sha256(raw).hexdigest()==row['sha256']
    working=(REPO/row['path']).read_bytes()
    assert working==raw or working.replace(b'\r\n',b'\n')==raw
sys.path.insert(0,str(REPO/'qa/issue403-ci-20261211'))
tests=importlib.import_module('test_driver_readiness')
imports=importlib.import_module('test_fingerprint_import')
ready=importlib.import_module('driver_readiness')
suite=unittest.TestSuite()
for cls in [tests.Readiness,tests.PreflightEntry,tests.EndpointBinding]:
    for name in unittest.defaultTestLoader.getTestCaseNames(cls):
        if name!='test_actual_loopback_dropped_backend_connection_then_ready_and_http_error_terminal':suite.addTest(cls(name))
suite.addTest(tests.HttpBoundary('test_actual_reader_and_loop_refuse_a_foreign_effective_response_url'))
suite.addTests(unittest.defaultTestLoader.loadTestsFromModule(imports))
log=io.StringIO();result=unittest.TextTestRunner(stream=log,verbosity=2).run(suite);assert result.wasSuccessful()

URL='http://127.0.0.1:12345/status';TARGET='http://127.0.0.1:29999/status'
original_builder=urllib.request.build_opener;global_before=urllib.request._opener
cases=[]
for code in [200,301,302,303,307,308]:
    calls=[];handlers=[]
    class ModelTransport(urllib.request.BaseHandler):
        handler_order=499
        def http_open(self,request):
            calls.append(dict(method=request.get_method(),url=request.full_url))
            raw=tests.GOOD if code==200 else b''
            response=addinfourl(io.BytesIO(raw),{'Location':TARGET},request.full_url,code)
            response.msg='OK' if code==200 else 'Found'
            return response
    def build(*args):
        assert len(args)==2 and isinstance(args[0],urllib.request.ProxyHandler) and args[0].proxies=={}
        assert isinstance(args[1],ready.RefuseStatusRedirect)
        value=original_builder(*args,ModelTransport())
        assert sum(isinstance(h,urllib.request.HTTPRedirectHandler) for h in value.handlers)==1
        assert not any(isinstance(h,urllib.request.ProxyHandler) and h.proxies for h in value.handlers)
        handlers.append([type(h).__name__ for h in value.handlers]);return value
    rows=[]
    proxy_values={k:'http://127.0.0.1:28888' for k in ['HTTP_PROXY','http_proxy','HTTPS_PROXY','https_proxy','ALL_PROXY','all_proxy']}
    proxy_values.update(NO_PROXY='',no_proxy='')
    with tests.proxy_environment(proxy_values),patch.object(ready,'build_opener',side_effect=build):
        invoke=lambda:ready.wait_ready(URL,tests.Process(),tests.DRIVER,lambda _:dict(tests.DRIVER),.5,lambda:False,rows.append,now=lambda:0.,sleep=lambda _:None,endpoint_check=lambda:{'ready':True})
        if code==200:assert invoke()['outcome']=='READY'
        else:
            try:invoke()
            except AssertionError:pass
            else:raise AssertionError('Redirect was accepted')
            assert rows[0]['outcome']=='TERMINAL' and rows[0]['httpStatus']==code
        assert calls==[dict(method='GET',url=URL)] and rows[0]['effectiveURL']==URL
    cases.append(dict(code=code,outcome=rows[0]['outcome'],terminalTransportCalls=calls,handlers=handlers))
assert urllib.request._opener is global_before
proof=dict(source=SOURCE,manifestInputs=84,independentOfflineTests=result.testsRun,
    actualNetworkCalls=0,actualAppDriverLaunches=0,actualSignals=0,actualELFExecution=False,
    gitObjectReadCommands=True,authorLoopbackTestsNotRepeated=True,
    actualLocalOpenerModelCases=cases,globalDefaultOpenerUnchanged=True,
    redirectsFollowed=0,environmentProxyHandlers=0)
(OUT/'independent-tests.txt').write_bytes(log.getvalue().encode())
(OUT/'http-boundary-model.json').write_bytes((json.dumps(proof,indent=2)+'\n').encode())
print(json.dumps(proof,indent=2))
