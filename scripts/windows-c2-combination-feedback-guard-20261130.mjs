import assert from 'node:assert/strict';
const ready=new WeakSet();
export async function installNoFeedbackSendGuard(context,onAttempt){
  const attempts=[];
  await context.route('https://open-feedback-studio.pages.dev/**',async route=>{
    const event={url:route.request().url(),method:route.request().method(),blockedBeforeNetwork:true};attempts.push(event);
    try{onAttempt(event);}finally{await route.abort('blockedbyclient');}
  });
  ready.add(context);return attempts;
}
export function assertFeedbackGuardReady(context,attempts){assert(ready.has(context),'No feedback UI until abort guard is installed');assert.equal(attempts.length,0,'Any feedback network attempt is FAIL, even when blocked');}
