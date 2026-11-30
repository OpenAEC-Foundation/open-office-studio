import assert from 'node:assert/strict';

/** One absolute deadline shared by all nested waits and actions. */
export function createInteractionBudget(ms,{onExpire=()=>{}}={}) {
  const controller=new AbortController(),expiresAt=Date.now()+ms;
  const error=new Error('Absolute interaction deadline expired; partial/inconclusive, never PASS');
  let rejectDeadline;
  const expired=new Promise((_,reject)=>{rejectDeadline=reject;});
  expired.catch(()=>{});
  const expire=()=>{
    if(controller.signal.aborted)return;
    controller.abort(error);
    try {onExpire();} finally {rejectDeadline(error);}
  };
  const timer=setTimeout(expire,ms);
  function check(){if(Date.now()>=expiresAt)expire();if(controller.signal.aborted)throw error;}
  return {
    expiresAt,signal:controller.signal,
    check,
    timeout(max){check();return Math.max(1,Math.min(max,expiresAt-Date.now()));},
    run(operation){check();return Promise.race([Promise.resolve().then(()=>{check();return operation(controller.signal);}),expired]);},
    dispose(){clearTimeout(timer);},
  };
}

export function assertFreshProcess(previous,current) {
  assert(Number.isSafeInteger(current.pid)&&current.pid>0);
  assert(Number.isFinite(current.nativeStartedAt),'Native creation time must be observed');
  if(previous){
    assert.equal(previous.exit?.code,0,'Prior process must have exited normally');
    assert(Number.isFinite(previous.exit.at));
    assert.notEqual(current.pid,previous.pid,'PID reuse is inconclusive, not a fresh-PID acceptance');
    assert(current.nativeStartedAt>=previous.exit.at,'Native new process lifetime must start after prior normal exit');
  }
}
