// W3C execute/async: passive resource reads only. Never evaluates fetched code.
const contract=arguments[0], milliseconds=arguments[1], done=arguments[arguments.length-1];
const result={ok:false,windowHref:location.href,platform:navigator.platform,ua:navigator.userAgent,tauri:'__TAURI_INTERNALS__' in window};
const control=new AbortController(),timer=setTimeout(()=>control.abort(),milliseconds);
const encode=b=>{let s='';for(let i=0;i<b.length;i+=16384)s+=String.fromCharCode(...b.subarray(i,i+16384));return btoa(s);};
function nativeURL(value,base){const u=new URL(value,base);if(u.protocol!=='tauri:'||u.hostname!=='localhost'||u.port||u.username||u.password||u.search||u.hash)throw Error('unknown native URL');return u;}
async function bytes(url,maximum){const response=await fetch(url.href,{signal:control.signal,redirect:'error',credentials:'omit',cache:'no-store'});(result.responses??=[]).push({url:response.url,status:response.status,redirected:response.redirected});if(!response.ok||response.status!==200||response.redirected||nativeURL(response.url).href!==url.href)throw Error('resource response identity');const b=new Uint8Array(await response.arrayBuffer());if(b.length>maximum)throw Error('resource size');return b;}
(async()=>{try{
  const current=nativeURL(location.href);if(!['','/','/index.html'].includes(current.pathname)||!result.tauri||!result.platform.startsWith('Linux')||!result.ua.includes('AppleWebKit/'))throw Error('unknown native context');
  if(navigator.serviceWorker?.controller)throw Error('unexpected service worker');
  const loaded=[...document.querySelectorAll('script[type="module"]')];if(loaded.length!==1)throw Error('ambiguous loaded module');
  result.loadedLiteral=loaded[0].getAttribute('src');result.loadedURL=nativeURL(loaded[0].src,current).href;
  if(result.loadedLiteral!==contract.moduleLiteral)throw Error('loaded module literal');
  const indexURL=nativeURL('/index.html',current);result.indexURL=indexURL.href;
  const index=await bytes(indexURL,65536);result.indexBase64=encode(index);
  if(result.indexBase64!==contract.indexBase64)throw Error('embedded index bytes differ');
  const html=new TextDecoder('utf-8',{fatal:true}).decode(index),parsed=new DOMParser().parseFromString(html,'text/html');
  const scripts=[...parsed.querySelectorAll('script[type="module"]')];if(scripts.length!==1)throw Error('ambiguous index module');
  result.indexLiteral=scripts[0].getAttribute('src');if(result.indexLiteral!==contract.moduleLiteral)throw Error('index module literal');
  const moduleURL=nativeURL(result.indexLiteral,indexURL);if(moduleURL.href!==result.loadedURL)throw Error('DOM/index module identity');result.moduleURL=moduleURL.href;
  const module=await bytes(moduleURL,8*1024*1024);new TextDecoder('utf-8',{fatal:true}).decode(module);result.moduleBase64=encode(module);result.ok=true;
}catch(error){result.error=String(error);}finally{clearTimeout(timer);done(result);}})();
