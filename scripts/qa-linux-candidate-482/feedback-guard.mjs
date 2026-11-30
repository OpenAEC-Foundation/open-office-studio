/** QA abort only. Installed solely through observational WebDriver page execution. */
export const officialOrigin='https://open-feedback-studio.pages.dev';
export const installScript=String.raw`
const origin='https://open-feedback-studio.pages.dev';
if(window.__qaFeedbackAbort)throw Error('Guard already installed');
const original=window.fetch;
const state={origin,attempts:[],unexpected:false};
const guard=function(input,init){
 let url;
 try{url=new URL(typeof input==='string'||input instanceof URL?String(input):input.url,location.href);}
 catch(error){state.unexpected=true;state.attempts.push({invalidUrl:true});return Promise.reject(error);}
 if(url.origin===origin){
  state.unexpected=true;state.attempts.push({url:url.href,method:init?.method||input?.method||'GET',aborted:true});
  return Promise.reject(new DOMException('QA abort: feedback origin never delegated','AbortError'));
 }
 return Reflect.apply(original,this,arguments);
};
Object.defineProperty(window,'__qaFeedbackAbort',{configurable:false,value:{state,guard,original}});
window.fetch=guard;
return {origin,installed:window.fetch===guard,attempts:state.attempts.length,originalDifferent:original!==guard};`;
export const inspectScript=String.raw`
const g=window.__qaFeedbackAbort;return g?{origin:g.state.origin,installed:window.fetch===g.guard,attempts:g.state.attempts,unexpected:g.state.unexpected,guardSource:Function.prototype.toString.call(g.guard)}:null;`;
