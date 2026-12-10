import assert from 'node:assert/strict';
export function authorize(r,now=Date.now()){
  assert.equal(r.schema,'presentation-objects-browser-v1');assert.equal(r.executionApproved,true,'Consumer disabled');
  assert.equal(r.mode,'production-headless-browser');assert.equal(r.native,false);assert.equal(r.build,false);assert.equal(r.systemClipboard,false);
  assert(['win32','linux','darwin'].includes(r.hostPlatform),'Explicit local headless host required');
  for(const name of ['appSource','appTree','qaSource'])assert(/^[a-f0-9]{40}$/.test(r[name]??''),`Missing ${name}`);
  for(const name of ['lockSha256','receiptSha256','verifierSha256','qaManifestSha256'])assert(/^[a-f0-9]{64}$/.test(r[name]??''),`Missing ${name}`);
  assert(['/', '/office/'].includes(r.route));assert(/^[a-f0-9]{32}$/.test(r.nonce??''));
  for(const name of ['issuedAt','startNotAfter','workDeadline','cleanupDeadline','expiresAt'])assert(Number.isSafeInteger(r[name]),`Missing ${name}`);
  assert(r.issuedAt<=now&&now<=r.startNotAfter,'Stale/future authority');assert(r.startNotAfter<r.workDeadline&&r.workDeadline<r.cleanupDeadline&&r.cleanupDeadline<r.expiresAt);
  assert(r.expiresAt-r.issuedAt<=15*60*1000,'Authority exceeds 15 minutes');assert(r.cleanupDeadline-r.workDeadline>=60000&&r.expiresAt-r.cleanupDeadline>=30000);
  assert(r.startNotAfter<=Date.parse('2026-12-10T14:25:00Z'),'No new late case set after 15:25 CET');
  assert(r.workDeadline<=Date.parse('2026-12-10T14:35:00Z')&&r.cleanupDeadline<=Date.parse('2026-12-10T14:40:00Z')&&r.expiresAt<=Date.parse('2026-12-10T14:45:00Z'),'Task hard stop exceeded');
  assert(now<r.workDeadline,'Work deadline passed');return r;
}
export function keyboardPolicy(platform){
  assert(['win32','linux','darwin'].includes(platform),'Unqualified browser platform');
  const modifier=platform==='darwin'?'Meta':'Control';return {command:'ControlOrMeta',storyStart:modifier+'+Home',storyEnd:modifier+'+End',storySelectionEnd:modifier+'+Shift+End'};
}
export function validateBrowserPlatform(host,observation){
  keyboardPolicy(host);assert.equal(observation.tauri,false,'Native route forbidden');
  const pattern={win32:/Win/i,linux:/Linux/i,darwin:/Mac/i}[host];assert(pattern.test(observation.platform),'Browser/host platform mismatch');assert(typeof observation.userAgent==='string'&&observation.userAgent.length>0);
}
export function allowedRequest(raw,origin,files,route){
  const u=new URL(raw);assert.equal(u.origin,origin,'External network denied');assert(!u.username&&!u.password&&!u.search&&!u.hash,'Ambiguous URL');
  let name=decodeURIComponent(u.pathname);assert(!name.includes('\\')&&!name.split('/').includes('..'));
  assert(name.startsWith(route),'Outside production route');name=name.slice(route.length)||'index.html';
  assert(Object.hasOwn(files,name),'Unqualified output request');return name;
}
