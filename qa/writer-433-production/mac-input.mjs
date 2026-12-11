/** Opt-in functional Chromium adapter, never a physical Mac-shortcut claim. */
import assert from 'node:assert/strict';
export const MAC_PLAIN_COMMAND='PasteAndMatchStyle';
export function macPlainPacket(type){
  assert(['rawKeyDown','keyUp'].includes(type));
  return {type,modifiers:12,code:'KeyV',key:'V',windowsVirtualKeyCode:86,...type==='rawKeyDown'?{commands:[MAC_PLAIN_COMMAND]}:{}};
}
export async function functionalMacPlain({page,session,budget,record,expectedPlainText}){
  assert.equal(process.platform,'darwin');assert(session);assert.equal(typeof expectedPlainText,'string');budget.check();
  const entry={route:'functional-cdp-edit-command',physicalShortcutClaim:false,command:MAC_PLAIN_COMMAND,startedAtMs:Date.now(),requests:[]};record.push(entry);
  async function bounded(action){let timer;try{budget.check();const ms=budget.timeout(1000);return await Promise.race([action(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Mac input/observation deadline')),ms);})]);}finally{clearTimeout(timer);}}
  let failure;
  try{
    // Keep Playwright's own modifier state aligned; there is no second keyboard manager.
    entry.requests.push({method:'keyboard.down',key:'Meta',atMs:Date.now()});await bounded(()=>page.keyboard.down('Meta'));
    entry.requests.push({method:'keyboard.down',key:'Shift',atMs:Date.now()});await bounded(()=>page.keyboard.down('Shift'));
    const packet=macPlainPacket('rawKeyDown');entry.requests.push({method:'Input.dispatchKeyEvent',packet,atMs:Date.now()});
    await bounded(()=>session.send('Input.dispatchKeyEvent',packet));entry.commandResponseAtMs=Date.now();
  }catch(e){failure=e;entry.error=String(e);}
  finally{
    // Key releases are cleanup, including when a command was rejected. No fallback/replay.
    for(const request of [{method:'Input.dispatchKeyEvent',packet:macPlainPacket('keyUp')},{method:'keyboard.up',key:'Shift'},{method:'keyboard.up',key:'Meta'}])try{entry.requests.push({...request,atMs:Date.now()});await bounded(()=>request.packet?session.send(request.method,request.packet):page.keyboard.up(request.key));}catch(e){failure??=e;(entry.releaseErrors??=[]).push(String(e));}
  }
  if(failure){failure.code='MAC_EDIT_COMMAND_FAILED';throw failure;}
  // Passive first-event acknowledgement only, not a document/model readiness poll.
  try{
    await page.waitForFunction(()=>window.__writer433Log.filter(e=>e.kind==='paste').length>=2,null,{timeout:budget.timeout(500)});
    entry.pasteAck=await bounded(()=>page.evaluate(()=>window.__writer433Log.filter(e=>e.kind==='paste')[1]));
    assert(entry.pasteAck.trusted);assert.deepEqual([...entry.pasteAck.types].sort(),['text/plain']);assert.equal(entry.pasteAck.html,'');
    assert.equal(entry.pasteAck.plainText,expectedPlainText);
    assert(entry.pasteAck.focus.editor&&entry.pasteAck.focus.story==='body'&&entry.pasteAck.target.editor);
    entry.ackAtMs=Date.now();budget.check();
  }catch(e){entry.error=String(e);e.code='MAC_PLAIN_DELIVERY_NOT_QUALIFIED';throw e;}
}
