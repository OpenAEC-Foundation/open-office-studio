import assert from 'node:assert/strict';
/** Passive DOM-only observation of the exact legacySyncApi stage used by editors.tsx. */
export function legacyTextFocus({readyOnly=false}={}){
  const active=document.activeElement,canvas=document.querySelector('[data-testid="pptx-slide-canvas"]'),stage=canvas?.closest('[role="application"]'),frame=canvas?.parentElement,box=canvas?.getBoundingClientRect();
  const outlines=[...(frame?.children??[])].filter(e=>e.style?.borderStyle==='dashed').map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};});
  const expected=box?{x:box.x+box.width*600000/12191999,y:box.y+box.height*500000/6858000,width:box.width*2000000/12191999,height:box.height*900000/6858000}:null;
  const targetOutline=!!expected&&outlines.some(r=>['x','y','width','height'].every(k=>Math.abs(r[k]-expected[k])<=2));
  const qualified=!!canvas&&!!stage&&active===stage&&active.tagName==='DIV'&&active.getAttribute('role')==='application'&&!!active.closest('.office-presentatie')&&!active.closest('[role="dialog"]')&&targetOutline;
  if(readyOnly)return qualified;
  return {qualified,active:{tag:active?.tagName??null,role:active?.getAttribute('role')??null,label:active?.getAttribute('aria-label')??null,testid:active?.getAttribute('data-testid')??null,tabIndex:active?.tabIndex??null},ownedStageFocused:active===stage,expectedShapeA:expected,textOutlines:outlines,targetOutline};
}
export function textSelectionKeys(mode,keys){
  if(mode==='end'){assert.equal(typeof keys.storyEnd,'string');assert(!keys.storyEnd.includes('Shift'));return [keys.storyEnd];}
  assert.equal(mode,'all','Unknown text selection mode');return [keys.storyStart,keys.storySelectionEnd];
}
