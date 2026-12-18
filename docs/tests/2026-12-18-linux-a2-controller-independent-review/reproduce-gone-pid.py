"""Pure frozen-source close_scope counterexample. No OS/proc/signal execution."""
import json
import subprocess
import sys
import types
from unittest.mock import patch

SOURCE = 'abf719586c985650e59b9285870737788a18ccd0'
PREFIX = 'qa/linux-a2-20261218/'
def module(name, file):
    raw = subprocess.check_output(['git', 'show', SOURCE + ':' + PREFIX + file])
    mod = types.ModuleType(name)
    mod.__file__ = '/synthetic/frozen-repository/' + PREFIX + file
    sys.modules[name] = mod
    exec(compile(raw, mod.__file__, 'exec'), mod.__dict__)
    return mod

module('contract', 'contract.py')
controller = module('controller', 'controller.py')
rows = [{'pid': 101, 'birth': 'own-gone', 'session': '101'},
        {'pid': 102, 'birth': 'own-still-live', 'session': '101'}]
with patch.object(controller.signal, 'SIGKILL', 9, create=True), \
     patch.object(controller, 'scoped', return_value=rows), \
     patch.object(controller.os, 'pidfd_open', create=True,
                  side_effect=[ProcessLookupError('101 exited normally'), 88]) as opening, \
     patch.object(controller.os, 'close'), \
     patch.object(controller.signal, 'pidfd_send_signal', create=True) as sending, \
     patch.object(controller.time, 'sleep'):
    try:
        controller.close_scope('SYNTHETIC_OWN_TOKEN')
        error = None
    except BaseException as e:
        error = {'type': type(e).__name__, 'message': str(e)}
    result = {'source': SOURCE, 'error': error,
              'pidfdOpenCalls': [list(c.args) for c in opening.call_args_list],
              'signalCalls': sending.call_count,
              'secondOwnedPIDAttempted': any(c.args[0] == 102 for c in opening.call_args_list),
              'OSProcessOrSignalExecution': False}
    assert error['type'] == 'ProcessLookupError'
    assert result['secondOwnedPIDAttempted'] is False
    print(json.dumps(result, indent=2))
