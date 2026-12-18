import assert from 'node:assert/strict';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DOMParser} from '@xmldom/xmldom';
import {unzipSync,strFromU8} from 'fflate';
export const APP='55944b6442c90074f53e9c02659993582a575710',TREE='daa88666552ce6194da294643d77d0e9c0b1616a';
export const ARCHIVE={id:16512045512,bytes:74181136,sha:'70be23073bbc425fcaca10ff4ff058c10a74560d38a43441570fcc85420c4a1a'};
export const INSTALLER={bytes:74174849,sha:'07829d75ea57100a50462211d2220f6fe62ea072e078b4786ae187996865f717'};
export const PE={bytes:85124608,sha:'317671ee383cf3cf42a2bd7e4ec39ad38241fce9df417db905771ab2b8927428'};
export const TEXT='BOLD ITALIC tail',HTML='<p><b>BOLD</b> <i>ITALIC</i> tail</p>';
export function gate(env,now=Date.now(),platform=process.platform){
 assert.equal(platform,'win32');assert.equal(env.GITHUB_ACTIONS,'true');assert.equal(env.RUNNER_ENVIRONMENT,'github-hosted');
 assert.equal(env.GITHUB_EVENT_NAME,'workflow_dispatch');assert.equal(env.GITHUB_RUN_ATTEMPT,'1');assert.equal(env.CONFIRM435,'RUN435');
 assert.equal(env.GITHUB_REPOSITORY,'OpenAEC-Foundation/open-office-studio');
 assert.equal(env.GITHUB_REF,'refs/heads/codex/writer435-native-ci-20261218');assert.equal(env.GITHUB_ACTOR,'jungle-diff');
 assert.match(env.QA_COMMIT??'',/^[a-f0-9]{40}$/);assert.match(env.REQUEST_NONCE??'',/^[a-f0-9]{64}$/);assert.match(env.GITHUB_RUN_ID??'',/^\d+$/);
 const deadline=Date.parse(env.DEADLINE_UTC);assert(Number.isFinite(deadline));assert(deadline>now+5*60e3&&deadline<=Date.parse('2026-12-18T14:05:00Z'));assert(deadline-now<=35*60e3);
 assert(env.RUNNER_TEMP&&path.isAbsolute(env.RUNNER_TEMP));return deadline;
}
export function within(root,target){const rel=path.relative(path.resolve(root),path.resolve(target));assert(rel&&rel!=='..'&&!rel.startsWith('..'+path.sep)&&!path.isAbsolute(rel));return target;}
export function preflightDelivery(trace){return Array.isArray(trace)&&trace.some(e=>(e.kind==='beforeinput'||e.kind==='input')&&e.trusted===true&&e.body===true&&e.tag==='TEXTAREA'&&e.data==='5');}
function qualifyRoot(o,pid,expectedHwnd=0){
 assert.equal(o.pid,pid);assert(Array.isArray(o.windows)&&o.windows.length<=64);assert(o.windows.every(w=>w.pid===pid));
 assert.deepEqual(o.visibleOwned,o.windows.filter(w=>w.visible).map(w=>w.hwnd));
 const titles=['writer435.docx — Open Office Studio (Text)','writer435.docx • — Open Office Studio (Text)'];
 const target=o.windows.filter(w=>w.pid===pid&&Number.isSafeInteger(w.hwnd)&&w.hwnd>0&&w.thread>0&&w.owner===0&&w.root===w.hwnd&&w.visible&&w.enabled&&w.rectRead&&w.right>w.left&&w.bottom>w.top&&typeof w.className==='string'&&w.className.length>0&&titles.includes(w.caption));
 assert.equal(target.length,1);assert.equal(target[0].hwnd,o.hwnd);assert.deepEqual(o.qualifiedTargets,[o.hwnd]);
 if(expectedHwnd)assert.equal(o.hwnd,expectedHwnd);assert.equal(o.visible,true);assert.equal(o.enabled,true);assert.equal(o.minimized,false);
 return o.hwnd;
}
export function checkPreparation(r,pid,expectedHwnd=0,point){
 const target=qualifyRoot(r.before,pid,expectedHwnd);
 assert.equal(r.apartment,'MTA');
 assert.equal(r.focusRequested,r.before.foreground!==target);
 if(r.focusRequested){
  assert.equal(expectedHwnd,0);
  const c=r.click;
  assert.equal(c.orderTarget,target);assert.equal(c.orderAccepted,true);
  assert.equal(c.orderFlags,0x213);assert.equal(c.orderError,0);
  for(const k of ['x','y','width','height']){assert(Number.isSafeInteger(c[k]));assert.equal(c[k],point[k]);}
  assert(c.x>=0&&c.y>=0&&c.x<c.width&&c.y<c.height);
  assert.equal(c.dpi,96);assert.equal(c.width,c.clientWidth);assert.equal(c.height,c.clientHeight);
  assert.equal(c.hitRoot,target);assert.equal(c.secondRoot,target);
  assert(Number.isInteger(c.screen.x)&&Number.isInteger(c.screen.y));assert.deepEqual(c.screen,c.cursor);
  assert.equal(c.inserted,2);assert.equal(c.cleanupInserted,0);
  assert.equal(r.returned,true);assert.equal(r.exceptionHResult,undefined);
 }
 return qualifyNativeFocus(r.after,pid,target);
}
export function qualifyNativeFocus(o,pid,expectedHwnd=0){
 qualifyRoot(o,pid,expectedHwnd);
 assert.equal(o.foreground,o.hwnd);assert.equal(o.foregroundPid,pid);assert.equal(o.guiInfoRead,true);assert.equal(o.focusedRoot,o.hwnd);return o.hwnd;
}
export function cfhtml(fragment=HTML){
 const header='Version:0.9\r\nStartHTML:0000000000\r\nEndHTML:0000000000\r\nStartFragment:0000000000\r\nEndFragment:0000000000\r\n',before='<html><body><!--StartFragment-->',after='<!--EndFragment--></body></html>';
 const start=Buffer.byteLength(header),sf=start+Buffer.byteLength(before),ef=sf+Buffer.byteLength(fragment),end=ef+Buffer.byteLength(after);
 return header.replace('StartHTML:0000000000','StartHTML:'+String(start).padStart(10,'0')).replace('EndHTML:0000000000','EndHTML:'+String(end).padStart(10,'0')).replace('StartFragment:0000000000','StartFragment:'+String(sf).padStart(10,'0')).replace('EndFragment:0000000000','EndFragment:'+String(ef).padStart(10,'0'))+before+fragment+after;
}
export function projection(bytes){
 const zip=unzipSync(bytes),W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';assert(zip['word/document.xml']);
 assert(zip['word/styles.xml']);assert.equal(createHash('sha256').update(zip['word/styles.xml']).digest('hex'),'02d71a68ddb92c055e84526d6a9e45700be3872781ababf759241694bc30e384','Fixed blank-template styles must be unchanged');
 const doc=new DOMParser().parseFromString(strFromU8(zip['word/document.xml']),'application/xml'),nodes=(n,t)=>Array.from(n.getElementsByTagNameNS(W,t));const body=nodes(doc,'body')[0];assert(body);assert.equal(nodes(body,'tbl').length,0);
 const children=n=>Array.from(n.childNodes).filter(c=>c.nodeType===1);
 const only=(n,names)=>assert(children(n).every(c=>c.namespaceURI===W&&names.includes(c.localName)),'Unexpected visible/control XML in fixed fixture');
 only(body,['p','sectPr']);for(const p of nodes(body,'p'))only(p,['pPr','r']);for(const r of nodes(body,'r'))only(r,['rPr','t']);
 assert.equal(nodes(body,'rStyle').length,0);for(const n of nodes(body,'pStyle'))assert.equal(n.getAttributeNS(W,'val'),'Normal');
 for(const props of nodes(body,'rPr'))assert.equal(props.parentNode.localName,'r','No paragraph-level style override');
 for(const control of ['vanish','webHidden','specVanish','bCs','iCs'])assert.equal(nodes(body,control).length,0,'Unexpected style/visibility control '+control);
 return nodes(body,'p').map(p=>{let text='',chars=[];for(const r of nodes(p,'r')){const props=Array.from(r.childNodes).find(n=>n.nodeType===1&&n.namespaceURI===W&&n.localName==='rPr');const on=t=>{const n=props&&nodes(props,t)[0];return !!(n&&!['0','false','off'].includes(n.getAttributeNS(W,'val')));};for(const t of nodes(r,'t')){text+=t.textContent;for(const _ of t.textContent)chars.push({bold:on('b'),italic:on('i')});}}return{text,chars};});
}
export function assertCanonical(d){assert.equal(d.length,1);assert.equal(d[0].text,'CONTROL: '+TEXT);assert.equal(d[0].chars.length,25);for(let i=0;i<25;i++)assert.deepEqual(d[0].chars[i],{bold:i>=9&&i<=12,italic:i>=14&&i<=19},`character ${i}`);}
