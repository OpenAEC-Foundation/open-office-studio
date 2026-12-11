"""Independent exact-source review. No HTTP, process, ELF, host or signal operation."""
import hashlib, importlib, io, json, pathlib, subprocess, sys, unittest
from unittest.mock import patch
from urllib.request import HTTPRedirectHandler

SOURCE = 'b9b685636822684c45d16ca6db21e7daa2e7be65'
REPO = pathlib.Path('C:/Users/alper/.codex/worktrees/issue403-ci-20261211/open-office-studio')
OUT = pathlib.Path(__file__).resolve().parent
assert subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=REPO).decode().strip() == SOURCE
raw = subprocess.check_output(['git', 'show', SOURCE + ':qa/issue403-ci-20261211/manifest.json'], cwd=REPO)
assert hashlib.sha256(raw).hexdigest() == '958665191fc2722a2356586f953ee5e8fc65f6ad2bce08ef4be90a7022aab8ce'
manifest = json.loads(raw)
assert len(manifest['inputs']) == 83
for row in manifest['inputs']:
    value = subprocess.check_output(['git', 'show', SOURCE + ':' + row['path']], cwd=REPO)
    assert len(value) == row['bytes'] and hashlib.sha256(value).hexdigest() == row['sha256']
    working = (REPO / row['path']).read_bytes()
    # Windows checkout text normalization only; canonical raw Git hashes remain the authority.
    assert working == value or working.replace(b'\r\n', b'\n') == value

sys.path.insert(0, str(REPO / 'qa/issue403-ci-20261211'))
tests = importlib.import_module('test_driver_readiness')
imports = importlib.import_module('test_fingerprint_import')
suite = unittest.TestSuite()
for cls in [tests.Readiness, tests.PreflightEntry, tests.EndpointBinding]:
    for name in unittest.defaultTestLoader.getTestCaseNames(cls):
        # Root forbids any GET, including own loopback. Keep that author's test unexecuted here.
        if name != 'test_actual_loopback_dropped_backend_connection_then_ready_and_http_error_terminal':
            suite.addTest(cls(name))
suite.addTests(unittest.defaultTestLoader.loadTestsFromModule(imports))
log = io.StringIO()
result = unittest.TextTestRunner(stream=log, verbosity=2).run(suite)
assert result.wasSuccessful()

ready = importlib.import_module('driver_readiness')
GOOD = b'{"value":{"ready":true,"message":"unowned response model"}}'
requests = []
class Response:
    status = 200
    def read(self, maximum=-1): return GOOD
    def geturl(self): return 'http://127.0.0.1:29999/unowned-status'
    def __enter__(self): return self
    def __exit__(self, *args): pass
class RedirectTargetModel:
    def open(self, request, timeout):
        requests.append(dict(method=request.get_method(), url=request.full_url, timeout=timeout))
        return Response()
def offline_urlopen(request, timeout):
    # Execute the real stdlib redirect handler, replacing only its terminal transport.
    request.timeout = timeout
    handler = HTTPRedirectHandler()
    handler.parent = RedirectTargetModel()
    return handler.http_error_302(request, io.BytesIO(b''), 302, 'Found',
                                  {'location': 'http://127.0.0.1:29999/unowned-status'})
rows = []
with patch.object(ready, 'urlopen', side_effect=offline_urlopen):
    accepted = ready.wait_ready('http://127.0.0.1:12345/status', tests.Process(), tests.DRIVER,
        lambda _: dict(tests.DRIVER), .5, lambda: False, rows.append,
        now=lambda: 0., sleep=lambda _: None, endpoint_check=lambda: {'ready': True, 'boundPort': 12345})
assert accepted['outcome'] == 'READY'
assert requests == [dict(method='GET', url='http://127.0.0.1:29999/unowned-status', timeout=.5)]
assert rows[0]['endpointsBefore']['boundPort'] == rows[0]['endpointsAfter']['boundPort'] == 12345
proof = dict(source=SOURCE, manifestInputs=83, offlineTests=result.testsRun,
    authorLoopbackTestExecuted=False, actualHTTPCalls=0, actualAppDriverLaunches=0,
    actualGitReadCommands=True,
    actualSignals=0, actualELFExecution=False,
    counterexample=dict(acceptedOutcome=accepted['outcome'], originalEndpoint='http://127.0.0.1:12345/status',
        stdlibRedirectTargetRequests=requests, beforeAfterChecksBoundOnlyOriginalPort=True,
        rawResponseBase64=rows[0]['rawBase64'], arbitraryResponseWasAccepted=True))
(OUT / 'independent-tests.txt').write_bytes(log.getvalue().encode())
(OUT / 'counterexample.json').write_bytes((json.dumps(proof, indent=2) + '\n').encode())
print(json.dumps(proof, indent=2))
