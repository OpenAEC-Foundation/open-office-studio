/** Preserve the pinned Yrs input queue, held replay and deletion selection semantics. */
export function herstelWoordWissen(bron: string): string {
  const delen = [
    ['Se=useCallback(async(h,H)=>{', 'Se=useCallback(async(h,H,oosWoord=false)=>{'],
    ['if(!G.current&&Yt&&Wl(se)&&!f&&A){', 'if(!oosWoord&&!G.current&&Yt&&Wl(se)&&!f&&A){'],
    ['let at=jp(vn.text,me.offset),Zt=u.deleteRange(', 'let at=oosWoord?oosVorigWoord(vn.text,me.offset):jp(vn.text,me.offset),Zt=u.deleteRange('],
    ['ve=useCallback(h=>{if(Ee({kind:"delete",direction:h}))', 've=useCallback((h,oosWoord=false)=>{if(Ee({kind:"delete",direction:h,byWord:oosWoord}))'],
    ['W(()=>Se(h,1),"mutation")', 'W(()=>Se(h,1,oosWoord),"mutation")'],
    ['if(H?.direction===h){H.count+=1;', 'if(H?.direction===h&&H.byWord===oosWoord){H.count+=1;'],
    ['let z={direction:h,count:1};', 'let z={direction:h,count:1,byWord:oosWoord};'],
    ['await Se(z.direction,z.count);', 'await Se(z.direction,z.count,z.byWord);'],
    ['H.deleteDirection(h.direction)', 'H.deleteDirection(h.direction,h.byWord)'],
    ['H.inputType==="deleteContentBackward"?(h.preventDefault(),ve("backward"))', '(H.inputType==="deleteContentBackward"||H.inputType==="deleteWordBackward")?(h.preventDefault(),ve("backward",H.inputType==="deleteWordBackward"))'],
    ['h.key==="Backspace"?(h.preventDefault(),ve("backward"))', 'h.key==="Backspace"?(h.preventDefault(),ve("backward",oosWoordToets(h)))'],
  ];
  let uit = bron;
  for (const [van, naar] of delen) {
    if (uit.split(van).length !== 2)
      throw new Error("De Writer-invoer is gewijzigd; controleer de woordwisroute opnieuw.");
    uit = uit.replace(van, () => naar);
  }
  return 'import {vorigWoordBegin as oosVorigWoord,isWoordWissen as oosWoordToets} from "openaec-tekst-woordwissen";\n' + uit;
}
