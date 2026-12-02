import { execFileSync } from 'node:child_process';
for(const key of process.argv.length>2?process.argv.slice(2):['office','writer','spreadsheet','presentation','email','notition','database']){
 if(!['office','writer','spreadsheet','presentation','email','notition','database'].includes(key))throw Error(key);
 execFileSync(process.execPath,['qa/feedback-private/browser.mjs',key],{stdio:'inherit'});
}
