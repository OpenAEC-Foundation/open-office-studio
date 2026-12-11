"""Actual readiness functions, fake owned identities and own loopback HTTP only; no ELF/app launch."""
import copy,errno,http.client,json,pathlib,socket,tempfile,threading,time,unittest,importlib.util
from http.server import BaseHTTPRequestHandler,HTTPServer
from urllib.error import URLError
from unittest.mock import patch
import driver_readiness as ready
import driver_ownership as binding
GOOD=b'{"value":{"ready":true,"message":"model backend ready"}}'
WAIT=b'{"value":{"ready":false}}'
DRIVER=dict(pid=500,ppid=1,pgid=400,sid=400,start=10,uid=1001,state='S',exe='/model/tauri-driver')
class Process:
    pid=500
    def poll(self):return None
class Clock:
    def __init__(self):self.value=0.
    def now(self):return self.value
    def sleep(self,seconds):self.value+=seconds
class Readiness(unittest.TestCase):
    def run_case(self,events,*,inspect=None,process=None,session=None,endpoint=None,deadline=.5):
        clock=Clock();rows=[];calls=[];events=list(events)
        def read(url,timeout):
            calls.append((url,timeout));event=events.pop(0) if len(events)>1 else events[0]
            if isinstance(event,BaseException):raise event
            if callable(event):return event(clock)
            return event
        def run():return ready.wait_ready('http://127.0.0.1:12345/status',process or Process(),DRIVER,inspect or (lambda _:dict(DRIVER)),deadline,session or (lambda:False),rows.append,read=read,now=clock.now,sleep=clock.sleep,endpoint_check=endpoint or (lambda:{'ready':True}))
        return run,rows,calls,clock
    def test_actual_loop_accepts_only_positive_ready_after_refused_disconnect_and_readyfalse(self):
        run,rows,calls,clock=self.run_case([URLError(ConnectionRefusedError(errno.ECONNREFUSED,'model')),http.client.RemoteDisconnected('model backend unavailable'),(200,WAIT),(200,GOOD)])
        value=run();self.assertEqual(value['outcome'],'READY');self.assertEqual([r['outcome'] for r in rows],['WAIT_STARTUP_TRANSPORT','WAIT_STARTUP_TRANSPORT','WAIT_NOT_READY','READY']);self.assertEqual(len(calls),4);self.assertEqual({r['deadline'] for r in rows},{.5});self.assertTrue(all(x[0].endswith('/status') for x in calls))
    def test_actual_loop_permanent_refusal_expires_without_clock_reset_or_restart(self):
        run,rows,calls,clock=self.run_case([http.client.RemoteDisconnected('permanent model refusal')],deadline=.25)
        with self.assertRaises((AssertionError,http.client.RemoteDisconnected)):run()
        self.assertLessEqual(len(calls),4);self.assertTrue(all(r['outcome']!='READY' for r in rows));self.assertEqual({r['deadline'] for r in rows},{.25})
    def test_actual_loop_refuses_malformed_http_status_duplicate_and_nonboolean_ready_immediately(self):
        for response in [(500,b'backend error'),(404,b'not found'),(200,b'bad JSON'),(200,b'{"value":{"ready":1}}'),(200,b'{"value":{"ready":true,"extra":0}}'),(200,b'{"value":{"ready":true,"ready":true}}')]:
            run,rows,calls,_=self.run_case([response,(200,GOOD)])
            with self.subTest(response=response),self.assertRaises((AssertionError,ValueError)):run()
            self.assertEqual(len(calls),1);self.assertEqual(rows[0]['outcome'],'TERMINAL');self.assertIn('rawBase64',rows[0])
    def test_actual_loop_dead_foreign_birth_and_postsession_never_authorize_another_read(self):
        dead=Process();dead.poll=lambda:1
        for options in [dict(process=dead),dict(inspect=lambda _:{**DRIVER,'start':900}),dict(session=lambda:True)]:
            run,rows,calls,_=self.run_case([(200,GOOD)],**options)
            with self.assertRaises(AssertionError):run()
            self.assertEqual(calls,[]);self.assertEqual(rows[0]['outcome'],'TERMINAL')
    def test_actual_loop_does_not_retry_other_transport_errors_or_expired_positive_response(self):
        for error in [TimeoutError('model timeout'),ConnectionResetError(errno.ECONNRESET,'model reset'),URLError('model other')]:
            run,rows,calls,_=self.run_case([error,(200,GOOD)])
            with self.assertRaises(type(error)):run()
            self.assertEqual(len(calls),1)
        def late(clock):clock.value=1;return 200,GOOD
        run,rows,calls,_=self.run_case([late])
        with self.assertRaises(AssertionError):run()
        self.assertEqual(rows[0]['outcome'],'TERMINAL')
        def backwards(clock):clock.value=-1;return 200,GOOD
        run,rows,calls,_=self.run_case([backwards])
        with self.assertRaisesRegex(AssertionError,'backwards'):run()
        self.assertTrue(rows[0]['clockMovedBackwards']);self.assertIn('rawBase64',rows[0]);self.assertEqual(rows[0]['outcome'],'TERMINAL')
    def test_actual_loop_waits_without_http_until_own_endpoints_and_refuses_ownership_loss(self):
        observations=iter([{'ready':False},{'ready':True},{'ready':True}]);run,rows,calls,_=self.run_case([(200,GOOD)],endpoint=lambda:next(observations));run();self.assertEqual(len(calls),1);self.assertEqual(rows[0]['outcome'],'WAIT_OWN_ENDPOINTS')
        def foreign():raise AssertionError('foreign listening endpoint')
        run,rows,calls,_=self.run_case([(200,GOOD)],endpoint=foreign)
        with self.assertRaisesRegex(AssertionError,'foreign'):run()
        self.assertEqual(calls,[])
    def test_actual_loop_rechecks_birth_and_session_after_startup_transport_failure(self):
        count=0
        def changed(_):
            nonlocal count
            count+=1;return dict(DRIVER) if count==1 else {**DRIVER,'start':900}
        run,rows,calls,_=self.run_case([http.client.RemoteDisconnected('model')],inspect=changed)
        with self.assertRaises(http.client.RemoteDisconnected):run()
        self.assertEqual(len(calls),1);self.assertEqual(rows[0]['outcome'],'TERMINAL');self.assertIn('readinessGateError',rows[0])
    def test_actual_loopback_dropped_backend_connection_then_ready_and_http_error_terminal(self):
        for codes in [['drop',200,200],[500]]:
            calls=[]
            class Handler(BaseHTTPRequestHandler):
                def do_GET(self):
                    calls.append((self.command,self.path));value=codes[min(len(calls)-1,len(codes)-1)]
                    if value=='drop':self.connection.shutdown(socket.SHUT_RDWR);self.connection.close();return
                    payload=WAIT if len(calls)==2 and len(codes)>1 else GOOD
                    self.send_response(value);self.send_header('Content-Length',str(len(payload)));self.end_headers();self.wfile.write(payload)
                def log_message(self,*_):pass
            server=HTTPServer(('127.0.0.1',0),Handler);thread=threading.Thread(target=server.serve_forever);thread.start();rows=[]
            try:
                invoke=lambda:ready.wait_ready('http://127.0.0.1:'+str(server.server_port)+'/status',Process(),DRIVER,lambda _:dict(DRIVER),time.time()+3,lambda:False,rows.append,endpoint_check=lambda:{'ready':True})
                if codes==[500]:
                    with self.assertRaises(AssertionError):invoke()
                    self.assertEqual(len(calls),1)
                else:self.assertEqual(invoke()['outcome'],'READY');self.assertEqual(len(calls),3)
                self.assertTrue(all(x==('GET','/status') for x in calls))
            finally:server.shutdown();server.server_close();thread.join(2);self.assertFalse(thread.is_alive())
class PreflightEntry(unittest.TestCase):
    def run_model(self,directory,failure=None):
        path=pathlib.Path(__file__).with_name('driver-preflight.py');spec=importlib.util.spec_from_file_location('driver_preflight_model',path);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
        output=pathlib.Path(directory);tools={'tauri-driver':{'path':DRIVER['exe'],'sha256':'a'*64},'WebKitWebDriver':{'path':'/model/WebKitWebDriver','sha256':'b'*64}};(output/'tools.json').write_text(json.dumps(tools))
        class SocketModel:
            count=9000
            def __init__(self):SocketModel.count+=1;self.port=SocketModel.count
            def bind(self,*_):pass
            def getsockname(self):return ('127.0.0.1',self.port)
            def __enter__(self):return self
            def __exit__(self,*_):pass
        class DriverModel(Process):
            returncode=None
            stopped=0
            def poll(self):return self.returncode
            def terminate(self):self.stopped+=1;self.returncode=0
            def wait(self,**_):return self.returncode
        driver=DriverModel();observed=[]
        def wait_model(*args,**kwargs):
            observed.append((args,kwargs))
            if failure:raise failure
            return {'outcome':'READY','method':'GET','path':'/status'}
        with patch.object(module,'OUT',output),patch.object(module,'load',return_value={'setupEndMs':int(time.time()*1000)+60000,'request':{'nonce':'c'*32}}),patch.object(module,'qualify_tools'),patch.object(module,'file_hash',return_value={'sha256':'a'*64}),patch.object(module.socket,'socket',SocketModel),patch.object(module.subprocess,'Popen',return_value=driver) as spawn,patch.object(module,'inspect_driver',return_value=DRIVER),patch.object(module.os,'getuid',return_value=DRIVER['uid'],create=True),patch.object(module,'running_elf',return_value={'sha256':'a'*64}),patch.object(module,'bind_endpoints',return_value=lambda:{'ready':True}),patch.object(module,'wait_ready',side_effect=wait_model):
            if failure:
                with self.assertRaises(type(failure)):module.main()
            else:module.main()
        report=json.loads((output/'driver-preflight/report.json').read_bytes());return report,driver,observed,spawn.call_args.args[0]
    def test_actual_preflight_entry_uses_only_fixed_ports_and_own_driver_then_waits_natural_model_exit(self):
        with tempfile.TemporaryDirectory(prefix='issue403-preflight-entry-') as name:report,driver,observed,argv=self.run_model(name)
        self.assertEqual(argv,[DRIVER['exe'],'--port','9001','--native-port','9002','--native-driver','/model/WebKitWebDriver']);self.assertEqual(driver.stopped,1);self.assertTrue(report['driverExitNormal']);self.assertFalse(report['appLaunched']);self.assertFalse(report['sessionCreated']);self.assertEqual(len(observed),1);self.assertFalse(observed[0][0][5]())
    def test_actual_preflight_entry_retains_original_readiness_failure_despite_closed_driver(self):
        with tempfile.TemporaryDirectory(prefix='issue403-preflight-failure-') as name:report,driver,observed,argv=self.run_model(name,http.client.RemoteDisconnected('retained model refusal'))
        self.assertEqual(driver.stopped,1);self.assertFalse(report['ready']);self.assertTrue(report['driverClosed']);self.assertIn('retained model refusal',report['primaryError']['message']);self.assertFalse(report['appLaunched'])
class EndpointBinding(unittest.TestCase):
    def snapshot(self):
        tools={'tauri-driver':{'path':DRIVER['exe'],'sha256':'a'*64},'WebKitWebDriver':{'path':'/model/WebKitWebDriver','sha256':'b'*64}}
        backend={**DRIVER,'pid':502,'ppid':500,'start':20,'exe':tools['WebKitWebDriver']['path']}
        value=dict(driver=DRIVER,backend=backend,backendSHA256='b'*64,backendScope='c'*32,backendArgv=['/model/WebKitWebDriver','--port','9002'],proxyListeners=[{'inode':'11'}],nativeListeners=[{'inode':'12'}],proxyFDs=['11'],nativeFDs=['12'])
        return value,tools
    def test_actual_snapshot_requires_own_backend_ancestry_scope_hash_port_and_socket_fds(self):
        value,tools=self.snapshot();self.assertTrue(binding.validate_snapshot(value,DRIVER,tools,'c'*32,9001,9002)['ready'])
        for field,bad in [('ppid',900),('uid',2000),('start',1),('exe','/foreign')]:
            mutated=copy.deepcopy(value);mutated['backend'][field]=bad
            with self.assertRaises(AssertionError):binding.validate_snapshot(mutated,DRIVER,tools,'c'*32,9001,9002)
        for field,bad in [('backendSHA256','f'*64),('backendScope','d'*32),('backendArgv',['/model/WebKitWebDriver','--port','9003']),('proxyFDs',[]),('nativeFDs',[]),('backend',None)]:
            mutated=copy.deepcopy(value);mutated[field]=bad
            with self.assertRaises(AssertionError):binding.validate_snapshot(mutated,DRIVER,tools,'c'*32,9001,9002)
    def test_actual_snapshot_rejects_restarted_backend_and_missing_previous_owner(self):
        value,tools=self.snapshot();prior={**value['backend'],'start':19}
        with self.assertRaises(AssertionError):binding.validate_snapshot(value,DRIVER,tools,'c'*32,9001,9002,prior)
        value['backend']=None;value['nativeListeners']=[]
        with self.assertRaises(AssertionError):binding.validate_snapshot(value,DRIVER,tools,'c'*32,9001,9002,prior)
    def test_actual_endpoint_reader_joins_fake_proc_birth_tree_scope_socket_and_tool_witnesses(self):
        with tempfile.TemporaryDirectory(prefix='issue403-endpoint-proc-model-') as name:
            proc=pathlib.Path(name);(proc/'net').mkdir()
            for pid,parent,start in [(500,1,10),(502,500,20)]:
                path=proc/str(pid);path.mkdir();(path/'fd').mkdir();(path/'fd/3').write_text('model FD, readlink mocked')
                fields=['S',str(parent),'400','400']+['0']*16;fields[19]=str(start);(path/'stat').write_text(str(pid)+' (model) '+' '.join(fields));(path/'exe').write_text('never executed')
            tools={'tauri-driver':{'path':str((proc/'500/exe').resolve()),'sha256':'a'*64},'WebKitWebDriver':{'path':str((proc/'502/exe').resolve()),'sha256':'b'*64}}
            (proc/'502/cmdline').write_bytes(tools['WebKitWebDriver']['path'].encode()+b'\0--port\09002\0');(proc/'502/environ').write_bytes(b'OOS_SCOPE='+b'c'*32+b'\0')
            driver=binding.identity(500,proc);driver['exe']=tools['tauri-driver']['path']
            header='sl local_address rem_address st tx_queue rx tr uid timeout inode\n'
            (proc/'net/tcp').write_text(header+'0: 0100007F:2329 00000000:0000 0A 0:0 00:0 0 0 0 11\n'+'1: 0100007F:232A 00000000:0000 0A 0:0 00:0 0 0 0 12\n');(proc/'net/tcp6').write_text(header)
            def own_fd(path):return 'socket:[11]' if path.parent.parent.name=='500' else 'socket:[12]'
            with patch.object(binding.os,'readlink',side_effect=own_fd),patch.object(binding,'running_elf',return_value={'sha256':'b'*64}):
                observe=binding.endpoint_check(driver,tools,'c'*32,9001,9002,time.time()+2,proc);self.assertTrue(observe()['ready'])
                (proc/'502/environ').write_bytes(b'OOS_SCOPE='+b'd'*32+b'\0')
                with self.assertRaises(AssertionError):observe()
                (proc/'502/environ').write_bytes(b'OOS_SCOPE='+b'c'*32+b'\0')
                with patch.object(binding.os,'readlink',return_value='socket:[99]'):
                    with self.assertRaisesRegex(AssertionError,'Foreign listener'):observe()
    def test_actual_proc_table_reader_is_bounded_and_selects_only_requested_listening_port(self):
        with tempfile.TemporaryDirectory(prefix='issue403-port-model-') as name:
            root=pathlib.Path(name);(root/'net').mkdir();header='sl local_address rem_address st tx_queue rx tr uid timeout inode\n';row='0: 0100007F:232A 00000000:0000 0A 0:0 00:0 0 1001 0 12\n'
            (root/'net/tcp').write_text(header+row);(root/'net/tcp6').write_text(header)
            self.assertEqual(binding.listeners(9002,time.time()+1,root),[{'table':'tcp','local':'0100007F:232A','inode':'12'}]);self.assertEqual(binding.listeners(9001,time.time()+1,root),[])
            with self.assertRaises(AssertionError):binding.listeners(9002,time.time()-1,root)
if __name__=='__main__':unittest.main()
