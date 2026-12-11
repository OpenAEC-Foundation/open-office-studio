/** Actual effect and guard; only host DOM/events/store/native-editor boundaries are adapted. */
import {readFileSync} from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import {expect,it,vi} from 'vitest';
import {past} from '../../lint/sneltoetsen';
import {leesPlakTekst,platteTekst,tabelUitKlembord} from './plakopties';

function writer({holdFormatting=false}={}){
  const file=process.env.WRITER433_SOURCE_FILE??'src/tekst/bewerken/TekstBewerken.tsx';
  const source=ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),effects:ts.ArrowFunction[]=[];
  let initial:string|undefined,modeIndex=-1,validIndex=-1;
  function visit(n:ts.Node){
    if(ts.isVariableDeclaration(n)&&n.name.getText(source)==='plakAlsTekst'&&n.initializer&&ts.isCallExpression(n.initializer))initial=n.initializer.arguments[0]?.getText(source);
    if(ts.isCallExpression(n)&&n.expression.getText(source)==='useEffect'&&ts.isArrowFunction(n.arguments[0])&&n.arguments[0].getText(source).includes('plakAlsTekst.current'))effects.push(n.arguments[0]);
    if(ts.isFunctionDeclaration(n)&&n.name?.text==='naPlakken'){modeIndex=n.parameters.findIndex(p=>p.name.getText(source)==='alsTekst');validIndex=n.parameters.findIndex(p=>p.name.getText(source)==='geldig');}
    ts.forEachChild(n,visit);
  }visit(source);expect(effects).toHaveLength(1);expect(['0','null']).toContain(initial);expect(modeIndex).toBeGreaterThanOrEqual(0);
  const listeners=()=>new Map<string,Set<(e:any)=>unknown>>(),win=listeners(),doc=listeners(),storeListeners=new Set<()=>void>(),nativeListeners=new Set<(...a:any[])=>void>();
  const add=(m:ReturnType<typeof listeners>,type:string,cb:(e:any)=>unknown)=>{if(!m.has(type))m.set(type,new Set());m.get(type)!.add(cb);};
  const remove=(m:ReturnType<typeof listeners>,type:string,cb:(e:any)=>unknown)=>m.get(type)?.delete(cb);
  const emit=(m:ReturnType<typeof listeners>,type:string,e:any)=>{for(const cb of [...m.get(type)??[]])cb(e);};
  let now=10000,ready=true,mode='editing',nativeText='',version=0,offset=0;
  const recent={current:{zichtbaar:true,bewerkbaar:true}},pending=new Map<number,()=>unknown>(),dispatched:Paste[]=[];
  let nextTimer=0,finish!:()=>void;const held=new Promise<void>(resolve=>{finish=resolve;});
  class Input extends EventTarget {
    readOnly=false;disabled=false;isConnected=true;parentElement:Input|null=null;
    classes=new Set<string>();
    constructor(public editor=true,public tagName='INPUT',public role:string|null=null){super();}
    classList={contains:(name:string)=>this.classes.has(name)||(this.editor&&name==='paged-editor__yrs-input')};
    getAttribute(name:string){if(name==='data-yrs-story')return this.editor?'body':null;if(name==='role')return this.role;return null;}
    contains(other:Input|null){for(let n=other;n;n=n.parentElement)if(n===this)return true;return false;}
    closest(selector:string):Input|null{
      for(let n:Input|null=this;n;n=n.parentElement){
        if(selector==='.paged-editor__yrs-input'&&n.editor)return n;
        if(selector==='[role="dialog"]'&&n.role==='dialog')return n;
      }return null;
    }
    dispatchEvent(event:Event){expect(event).toBeInstanceOf(Paste);const e=event as Paste;e.target=this;dispatched.push(e);deliver(e);return !e.defaultPrevented;}
  }
  class Textarea extends Input{constructor(editor=true){super(editor,'TEXTAREA');}}
  const body=new Textarea(),filename=new Input(false),dialog=new Input(false,'SECTION','dialog'),dropdown=new Input(false,'SELECT');
  dialog.classes.add('office-dialoog');dialog.classes.add('opslaanals');filename.parentElement=dialog;dropdown.parentElement=dialog;
  const foreign=new Input(false),unqualifiedDropdown=new Input(false,'BUTTON'),find=new Input(false),nested=new Input(false);
  const findDialog=new Input(false,'SECTION','dialog'),nestedDialog=new Input(false,'SECTION','dialog');
  findDialog.classes.add('office-dialoog');find.parentElement=findDialog;
  nestedDialog.classes.add('office-dialoog');nestedDialog.parentElement=dialog;nested.parentElement=nestedDialog;
  const document={activeElement:body as Input,addEventListener:(k:string,f:(e:any)=>unknown)=>add(doc,k,f),removeEventListener:(k:string,f:(e:any)=>unknown)=>remove(doc,k,f)};
  class HostEvent extends Event{target:Input|null=null;stopped=false;stopImmediatePropagation(){this.stopped=true;super.stopImmediatePropagation();}}
  class HostInputEvent extends HostEvent{constructor(type:string,public inputType:string){super(type,{cancelable:true,bubbles:true});}}
  class Transfer{data=new Map<string,string>();getData(mime:string){return this.data.get(mime)??'';}setData(mime:string,value:string){this.data.set(mime,value);}}
  class Paste extends HostEvent{clipboardData:Transfer;constructor(type:string,options:{clipboardData:Transfer}){super(type,{cancelable:true,bubbles:true});this.clipboardData=options.clipboardData;}}
  const loc=()=>({story:'body',paraId:'p1',offset});
  const session={selection:()=>({anchor:loc(),head:loc()}),paragraphSpans:()=>[{paraId:'p1',length:nativeText.length}],version:()=>String(version),encodeStickyPosition:()=>new Uint8Array([offset]),onUpdate:(cb:(...a:any[])=>void)=>{nativeListeners.add(cb);return()=>nativeListeners.delete(cb);}};
  const editor={getYrsSession:()=>session,isFocused:()=>document.activeElement===body},ref={getEditorRef:()=>editor};
  // Load actual product modules from beside the selected immutable effect source.
  // No alternative/mock PlakBewaking is installed if a candidate module is missing.
  const modules=new Map<string,Record<string,any>>();
  function product(name:string):Record<string,any>{
    const full=path.resolve(path.dirname(file),name+'.ts');if(modules.has(full))return modules.get(full)!;
    const exports:Record<string,any>={};modules.set(full,exports);
    const code=ts.transpileModule(readFileSync(full,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.CommonJS}}).outputText;
    vm.runInNewContext(code,{exports,require:(specifier:string)=>{expect(specifier.startsWith('./')).toBe(true);return product(specifier.slice(2));},Event:HostEvent});return exports;
  }
  const hasGuard=effects[0].getText(source).includes('new PlakBewaking('),guard=hasGuard?product('plakBewaking'):{},range=hasGuard?product('plakBereik'):{};
  const naPlakken=vi.fn((..._args:unknown[])=>holdFormatting?held:Promise.resolve());
  const sandbox:any={zichtbaar:true,bewerkbaar:true,recent,plakAlsTekst:{current:initial==='0'?0:null},Date:{now:()=>now},HTMLElement:Input,HTMLTextAreaElement:Textarea,Element:Input,Event:HostEvent,InputEvent:HostInputEvent,ErrorEvent:class extends HostEvent{},DataTransfer:Transfer,ClipboardEvent:Paste,past,
    window:{addEventListener:(k:string,f:(e:any)=>unknown)=>add(win,k,f),removeEventListener:(k:string,f:(e:any)=>unknown)=>remove(win,k,f)},document,
    store:{getState:()=>({value:mode}),subscribe:(cb:()=>void)=>{storeListeners.add(cb);return()=>storeListeners.delete(cb);}},
    api:()=>ready?ref:null,huidigBereik:()=>ready?{range:{story:'body',start:loc(),end:loc()}}:null,
    ...guard,...range,leesPlakTekst,platteTekst,tabelUitKlembord,klembordBestanden:()=>[],plakbareBeelden:()=>null,leesContext:()=>null,naPlakken,
    setTimeout:(f:()=>unknown)=>{const id=++nextTimer;pending.set(id,f);return id;},clearTimeout:(id:number)=>pending.delete(id),
  };
  const js=ts.transpileModule('('+effects[0].getText(source)+')',{compilerOptions:{target:ts.ScriptTarget.ESNext}}).outputText,effect=vm.runInNewContext(js,sandbox) as()=>undefined|(()=>void);
  let cleanup=effect();
  function deliver(e:Paste){
    emit(doc,'paste',e);
    // Explicit native SDK boundary: handles accepted body text before window bubble.
    if(!e.stopped){if(e.target?.editor&&ready){nativeText+=e.clipboardData.getData('text/plain');offset=nativeText.length;version++;e.preventDefault();}emit(win,'paste',e);}
  }
  async function flush(){for(const [id,cb]of [...pending]){pending.delete(id);await cb();}}
  function keyEvent(key:string,target:Input,ctrlKey=false,metaKey=false,shiftKey=false){document.activeElement=target;emit(win,'keydown',{target,key,code:key==='v'?'KeyV':key,ctrlKey,metaKey,shiftKey,altKey:false});}
  const rich={'text/plain':'Rich text','text/html':'<b>Rich text</b>'};
  return {
    key(plain=false,editor=true,meta=false,insert=false){keyEvent(insert?'Insert':'v',editor?body:foreign,!meta&&!insert,meta,plain||insert);},
    async paste(data:Record<string,string>=rich,editor:boolean|'filename'=true){const t=new Transfer();for(const [k,v]of Object.entries(data))t.setData(k,v);const e=new Paste('paste',{clipboardData:t});e.target=editor==='filename'?filename:editor?body:foreign;document.activeElement=e.target;deliver(e);await flush();},
    time:(value:number)=>{now=value;},ready:(value:boolean)=>{ready=value;},editable:(value:boolean)=>{recent.current.bewerkbaar=value;},
    visible(value:boolean){cleanup?.();recent.current.zichtbaar=sandbox.zichtbaar=value;cleanup=effect();},
    modes:()=>naPlakken.mock.calls.map(args=>args[modeIndex]),dispatches:()=>dispatched.length,
    pendingValid(){expect(hasGuard,'Selected candidate must have the actual product guard').toBe(true);expect(validIndex).toBeGreaterThanOrEqual(0);const check=naPlakken.mock.calls.at(-1)?.[validIndex];expect(typeof check).toBe('function');return(check as()=>boolean)();},
    activity(type:string,target:'body'|'filename'|'dropdown'|'foreign'|'unqualifiedDropdown'|'find'|'nested',value='insertText'){
      const owner={body,filename,dropdown,foreign,unqualifiedDropdown,find,nested}[target];document.activeElement=owner;
      if(type==='keydown')keyEvent(value,owner,value==='s');
      else if(type==='beforeinput'||type==='input'){const e=new HostInputEvent(type,value);e.target=owner;emit(doc,type,e);}
      else{const e=new HostEvent(type);e.target=owner;emit(win,type,e);}
    },
    mode(value:string){mode=value;for(const cb of storeListeners)cb();},remote(){for(const cb of nativeListeners)cb({},'remote');},
    finish(){finish();cleanup?.();},
  };
}

it("keeps an ordinary rich paste ordinary without a plain-paste command", async () => {
  const w = writer(); await w.paste(); expect(w.modes()).toEqual([false]);
});
it("restores rich Ctrl+V immediately after consuming plain paste (314ms control)", async () => {
  const w = writer(); w.key(true); await w.paste(); w.time(10314); w.key(); await w.paste(); expect(w.modes()).toEqual([true, false]);
});
it("consumes plain intent once even if the next paste has no keyboard event", async () => {
  const w = writer(); w.key(true); await w.paste(); w.time(10200); await w.paste(); expect(w.modes()).toEqual([true, false]);
});
it.each([false, true])("cancels unconsumed plain intent on ordinary paste shortcut (Shift+Insert: %s)", async insert => {
  const w = writer(); w.key(true); w.time(10200); w.key(false, true, false, insert); await w.paste(); expect(w.modes()).toEqual([false]);
});
it("preserves Command-modifier plain paste and the following ordinary paste", async () => {
  const w = writer(); w.key(true, true, true); await w.paste(); w.key(false, true, true); await w.paste(); expect(w.modes()).toEqual([true, false]);
});
it("allows two explicitly requested plain pastes", async () => {
  const w = writer(); w.key(true); await w.paste(); w.time(10200); w.key(true); await w.paste(); expect(w.modes()).toEqual([true, true]);
});
it("expires an unconsumed plain-paste command", async () => {
  const w = writer(); w.key(true); w.time(11601); await w.paste(); expect(w.modes()).toEqual([false]);
});
it.each([
  { "text/html": "<b>Rich text</b>" },
  { "application/rtf": String.raw`{\rtf1\ansi {\b Rich} text}` },
] as Record<string, string>[])("preserves one-shot intent through rich-only MIME normalization (%j)", async data => {
  const w = writer(); w.key(true); await w.paste(data); expect(w.dispatches()).toBe(1); await w.paste(); expect(w.modes()).toEqual([true, false]);
});
it("does not plant Writer intent from another input field", async () => {
  const w = writer(); w.key(true, false); await w.paste(); expect(w.modes()).toEqual([false]);
});
it("does not retain an armed intent when the paste targets another input", async () => {
  const w = writer(); w.key(true); await w.paste(undefined, false); await w.paste(); expect(w.modes()).toEqual([false]);
});
it("clears pending intent when Writer is hidden and shown again", async () => {
  const w = writer(); w.key(true); w.visible(false); w.visible(true); await w.paste(); expect(w.modes()).toEqual([false]);
});
it("does not arm plain intent in a read-only Writer", async () => {
  const w = writer(); w.editable(false); w.key(true); w.editable(true); await w.paste(); expect(w.modes()).toEqual([false]);
});
it("consumes an empty paste without affecting the next ordinary paste", async () => {
  const w = writer(); w.key(true); await w.paste({}); await w.paste(); expect(w.modes()).toEqual([false]);
});
it("discards intent if the editor is no longer ready for that paste", async () => {
  const w = writer(); w.key(true); w.ready(false); await w.paste(); w.ready(true); await w.paste(); expect(w.modes()).toEqual([false]);
});

// The formatter is held pending. The predicate below is from the actual effect
// and actual product PlakBewaking, not a substituted guard or expected result.
it.each([
  ['keydown','filename','X'],
  ['beforeinput','filename','insertText'],
  ['input','filename','insertText'],
  ['pointerdown','filename',''],
  ['mousedown','filename',''],
  ['keydown','dropdown','ArrowDown'],
  ['pointerdown','dropdown',''],
] as const)('keeps pending body paste through non-document %s on %s',async(type,target,value)=>{
  const w=writer({holdFormatting:true});try{await w.paste();expect(w.pendingValid()).toBe(true);w.activity(type,target,value);expect(w.pendingValid()).toBe(true);}finally{w.finish();}
});
it('keeps pending body paste through the Save shortcut itself',async()=>{
  const w=writer({holdFormatting:true});try{await w.paste();expect(w.pendingValid()).toBe(true);w.activity('keydown','body','s');expect(w.pendingValid()).toBe(true);}finally{w.finish();}
});
it.each([
  ['keydown','X'],['keydown','ArrowLeft'],['beforeinput','insertText'],
  ['input','deleteContentBackward'],['pointerdown',''],['mousedown',''],
] as const)('stops pending formatting on actual subsequent Writer %s (%s)',async(type,value)=>{
  const w=writer({holdFormatting:true});try{await w.paste();expect(w.pendingValid()).toBe(true);w.activity(type,'body',value);expect(w.pendingValid()).toBe(false);}finally{w.finish();}
});
it.each(['viewing','suggesting'])('stops pending formatting when editing context switches to %s',async mode=>{
  const w=writer({holdFormatting:true});try{await w.paste();expect(w.pendingValid()).toBe(true);w.mode(mode);expect(w.pendingValid()).toBe(false);}finally{w.finish();}
});
it('stops pending formatting when Writer is hidden/unmounted',async()=>{
  const w=writer({holdFormatting:true});try{await w.paste();expect(w.pendingValid()).toBe(true);w.visible(false);expect(w.pendingValid()).toBe(false);}finally{w.finish();}
});
it('stops pending formatting on a remote document update',async()=>{
  const w=writer({holdFormatting:true});try{await w.paste();expect(w.pendingValid()).toBe(true);w.remote();expect(w.pendingValid()).toBe(false);}finally{w.finish();}
});
it.each([
  ['keydown','foreign','X'],['beforeinput','foreign','insertText'],['input','foreign','insertText'],
  ['pointerdown','foreign',''],['mousedown','foreign',''],
  ['keydown','unqualifiedDropdown','ArrowDown'],['pointerdown','unqualifiedDropdown',''],
  ['keydown','find','X'],['beforeinput','nested','insertText'],
] as const)('still stops pending formatting on unqualified/other-dialog %s (%s)',async(type,target,value)=>{
  const w=writer({holdFormatting:true});try{await w.paste();expect(w.pendingValid()).toBe(true);w.activity(type,target,value);expect(w.pendingValid()).toBe(false);}finally{w.finish();}
});
it.each(['keydown','paste'] as const)('Save As field %s clears unconsumed plain intent without cancelling a separate pending body formatter',async action=>{
  const armed=writer(),pending=writer({holdFormatting:true});
  try{
    await pending.paste();expect(pending.pendingValid()).toBe(true);
    if(action==='keydown')pending.activity('keydown','filename','X');else await pending.paste(undefined,'filename');
    expect(pending.pendingValid()).toBe(true);
    armed.key(true); // Arm in Writer, deliberately do not deliver this plain paste.
    if(action==='keydown')armed.activity('keydown','filename','X');else await armed.paste(undefined,'filename');
    await armed.paste(); // Ordinary context-menu paste: no keyboard shortcut to reset intent.
    expect(armed.modes()).toEqual([false]);
  }finally{armed.finish();pending.finish();}
});
