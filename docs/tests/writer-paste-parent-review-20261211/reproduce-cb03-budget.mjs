/** Pure actual-function reproduction; rejects before browser/output side effects. */
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {budgetUntil} from '../../../qa/writer-paste-round-20261211/run.mjs';
import {runWriter433} from 'file:///C:/Users/alper/.codex/worktrees/validate-writer433-20261211/open-office-studio/qa/writer-433-production/case.mjs';
const oldCI=process.env.CI;process.env.CI='true';
const start=Date.now(),routeEndMs=start+480000,inputEndMs=routeEndMs-20000;
let touched=false,error;
try{
 await runWriter433({allocation:{executionApproved:true,source:'a'.repeat(40),tree:'b'.repeat(40),receiptSha256:'c'.repeat(64),reference:'pure-countercheck',deadlineMs:routeEndMs},budget:budgetUntil(inputEndMs),browser:{browserType(){touched=true;throw Error('must not launch');}}});
}catch(e){error=e;}finally{if(oldCI===undefined)delete process.env.CI;else process.env.CI=oldCI;}
assert(error);assert.match(error.message,/five-minute parent interaction budget/);assert.equal(touched,false);
const result={source:'cb03f727b8189376b62316928f8e99c77b1f2a92',status:'CHANGES_REQUIRED',severity:'P2',finding:'Writer child inherits up to 7m40s remaining input budget from its 8m route; exact reviewed consumer rejects budgets above five minutes.',routeMs:480000,inputMs:inputEndMs-start,maximumConsumerMs:300000,rejection:error.message,browserTouched:false,requiredClosure:'Derive a separate <=5 minute consumer input deadline at actual child start, intersected with original route/work/inputStop limits; keep original cleanup/supervisor deadline.',simulationOnly:true};
writeFileSync(new URL('cb03-budget-finding.json',import.meta.url),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
