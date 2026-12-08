import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import type { Plugin } from "vite";

// Gerichte aansluiting op de vastgezette hybride invoerroute van 0.5.1.
// De bewerking blijft in de invoerwachtrij van de engine, zodat snel typen,
// selectie en ongedaan maken dezelfde volgorde houden als gewone invoer.
// Bij een engine-update moet deze broncontrole opnieuw worden beoordeeld.
const CEL = 'Te=useCallback((h,H=true)=>{if(!u)return  false;let z=ke(),X=z?wa(z.head.story):null;';
const VERLAAT = 'let vn=Ea$1(u,{story:X.story,tableIndex:X.tableIndex});if(vn)return Tt(vn),true;u.insertRow(X,"below")';
const LINKTEKST = 'displayText:ge?.displayText??ft';
const LINKVERVANGING = '||wt)&&T.displayText){let un=';
const TABELPUNT = 'return U?resolveCanvasPoint(U,P,E,N,{clampToNearestPage:Z}):null},[P,x,t])';
const CELSELECTIE = [
  ['JSON.stringify([Kn.context,Kn.tableContext,Kn.range.story,Kn.startParagraphIndex,Kn.endParagraphIndex])', 'JSON.stringify([Kn.context,Kn.tableContext,Kn.range.story,Kn.startParagraphIndex,Kn.endParagraphIndex,re.cellSelection()])'],
  ['Kn=Wn?JSON.stringify([Wn.anchor,Wn.head]):`${T.anchor}:${T.head}`', 'Kn=JSON.stringify([Wn?.anchor??T.anchor,Wn?.head??T.head,re?.cellSelection()??null])'],
] as const;

/** Stop bij een andere kern, bronpatch of JS/WASM-interface. */
export function controleerNootKern(): void {
  const lees = (pad: string) => readFileSync(new URL(pad, import.meta.url));
  const som = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
  const meta = JSON.parse(lees("../patches/tekstengine-nootnummering.json").toString());
  if (som(lees("../patches/tekstengine-nootnummering.patch")) !== meta.patchSha256)
    throw new Error("De bronpatch wijkt af van de gecontroleerde versie.");
  const cache = JSON.parse(lees("../patches/tekstengine-digestcache.json").toString());
  const cacheActief = cache.actiefInProduct === true;
  if (cacheActief && (cache.bronCommit !== meta.commit
      || cache.bronarchiefSha256 !== meta.bronarchiefSha256
      || cache.nootpatchSha256 !== meta.patchSha256
      || cache.basisWasmSha256 !== meta.wasmSha256
      || som(lees("../patches/tekstengine-digestcache.patch")) !== cache.patchSha256))
    throw new Error("De digestcache wijkt af van de gecontroleerde bron en patch.");
  const basis = JSON.parse(lees("../patches/tekstengine-basistoestand.json").toString());
  const basisActief = basis.actiefInProduct === true;
  if (basisActief && (!cacheActief
      || basis.bronCommit !== meta.commit
      || basis.bronarchiefSha256 !== meta.bronarchiefSha256
      || basis.nootpatchSha256 !== meta.patchSha256
      || basis.digestcachePatchSha256 !== cache.patchSha256
      || basis.basisWasmSha256 !== cache.wasmSha256
      || som(lees("../patches/tekstengine-basistoestand.patch")) !== basis.patchSha256))
    throw new Error("De basistoestand wijkt af van de gecontroleerde bron en digestcachepatch.");
  const contract = (bytes: Uint8Array) => {
    const module = new WebAssembly.Module(Uint8Array.from(bytes));
    return JSON.stringify({
      imports: WebAssembly.Module.imports(module).map(r => `${r.module}:${r.name}:${r.kind}`).sort(),
      exports: WebAssembly.Module.exports(module).map(r => `${r.name}:${r.kind}`).sort(),
    });
  };
  for (const [soort, naam, nieuw, oud] of [
    ["edit", "docx_edit", basisActief ? basis.wasmSha256 : cacheActief ? cache.wasmSha256 : meta.wasmSha256, meta.oorspronkelijkWasmSha256],
    ["layout", "docx_layout", meta.layoutWasmSha256, meta.oorspronkelijkLayoutWasmSha256],
  ]) {
    const kern = lees(`../vendor/tekstengine/${naam}_bg.wasm`);
    const origineel = lees(`../node_modules/@betteroffice/docx/dist/generated/${soort}/${naam}_bg.wasm`);
    if (som(kern) !== nieuw || som(origineel) !== oud)
      throw new Error(`De ${soort}-kern of oorspronkelijke engine wijkt af van de gecontroleerde versie.`);
    if (contract(kern) !== contract(origineel))
      throw new Error(`De nieuwe ${soort}-kern heeft een andere JS/WASM-interface dan de vastgezette engine.`);
  }
}

/** Eén engine-instantie voor invoer én de later geladen opslagmodule (#135). */
export function herstelWorkerStart(bron: string): string {
  const ingang = 'new Worker(new URL("./docxWorker.mjs",import.meta.url),';
  if (bron.split(ingang).length !== 2)
    throw new Error("De tekstengine is gewijzigd; controleer eerst de aansluiting voor de workerstart.");
  return 'import { TekstWorker as Worker } from "openaec-tekst-workerstart";\n' + bron;
}

/** Laadt de gecontroleerde nootcorrectie met dezelfde JS/WASM-interface van 0.5.1. */
export function herstelNootKern(bron: string, soort: "edit" | "layout" = "edit"): string {
  const naam = soort === "edit" ? "docx_edit" : "docx_layout";
  const sleutel = soort === "edit" ? "tekstKernUrl" : "layoutKernUrl";
  const ingang = `assetUrl:()=>new URL("./generated/${soort}/${naam}_bg.wasm",import.meta.url)`;
  if (bron.split(ingang).length !== 2)
    throw new Error("De tekstengine is gewijzigd; controleer eerst de aansluiting van de nootkern.");
  return `import { ${sleutel} } from "openaec-tekst-nootkern";\n`
    + bron.replace(ingang, `assetUrl:()=>${sleutel}`);
}

/** Rasterstroken bepalen geen minimumaantal zichtbare cellen bij splitsen. */
export function herstelCelSplitsMinimum(bron: string): string {
  const ingang = 'function Dt(t,e){let o=t>1||e>1;return {minRows:t,minCols:e,initialRows:t,initialCols:o?e:e+1}}';
  if (bron.split(ingang).length !== 2)
    throw new Error("De tekstengine is gewijzigd; controleer eerst de cel-splitsdialoog.");
  return bron.replace(ingang, ingang.replace("minCols:e", "minCols:1"));
}

/** Bewaart alleen de werkelijk aanwezige voorkeursbreedte bij documentimport. */
export function herstelCelBreedteBron(bron: string): string {
  const ingang = 'i=n?.width?.value??r.gridWidth,l=n?.width?.type??(r.gridWidth!==void 0?"pct":null)';
  if (bron.split(ingang).length !== 2)
    throw new Error("De tekstengine is gewijzigd; controleer eerst de bron van celbreedtes.");
  return bron.replace(ingang, 'i=n?.width?.value,l=n?.width?.type??null');
}

/** Meldt een bevestigde versie direct; de dure Document-projectie blijft vertraagd. */
export function herstelDirecteVersiemelding(bron: string): string {
  const callback = 'vg=useCallback(()=>{!da$1(U.current)&&Et.session&&po(Et.session.version()),Va$1();},[po,Va$1,Et.session]);cn.current=';
  const timer = 'I&&(sn.current!==null&&clearTimeout(sn.current),sn.current=setTimeout(()=>{sn.current=null,Be.current?.();},100))';
  const versie = 'po=useCallback(M=>{if(uo.current===M)return;uo.current=M;let de={version:M};';
  const adoptie = 'Le=>L.current.adoptWorkerSaveUpdates(Le)';
  for (const stuk of [callback, timer, versie, adoptie]) {
    if (bron.split(stuk).length !== 2)
      throw new Error("De tekstengine is gewijzigd; controleer eerst de aansluiting voor directe versiemeldingen.");
  }
  // De worker publiceert bij opslaan alinea-identiteiten terug naar dezelfde
  // sessie. Bevestig die versie voor de latere projectiemelding, zonder een
  // nieuwe inhoudswijziging te melden. De markering geldt alleen tijdens deze
  // synchrone adoptie; echte invoer tijdens de asynchrone opslag blijft tellen.
  const meld = '!da$1(U.current)&&Et.session&&po(Et.session.version(),!!Et.session.oosBewaarUpdate)';
  return bron
    .replace(versie, 'po=useCallback((M,oosBewaard=false)=>{if(uo.current===M)return;uo.current=M;if(oosBewaard)return;let de={version:M};')
    .replace(callback, callback.replace('!da$1(U.current)&&Et.session&&po(Et.session.version())', meld)
      .replace(';cn.current=', `;vg.oosVersie=()=>{${meld}};cn.current=`))
    .replace(timer, 'I&&Be.current?.oosVersie?.(),' + timer)
    .replace(adoptie, 'Le=>{const oosVorige=ge.oosBewaarUpdate;ge.oosBewaarUpdate=true;try{L.current.adoptWorkerSaveUpdates(Le)}finally{ge.oosBewaarUpdate=oosVorige}}');
}

export function herstelBewaarProjectie(bron: string): string {
  const ingang = 'useEffect(()=>{let T=r.session;if(T)return T.onUpdate((I,ze)=>{ze==="remote"&&(!r.experimentalWorkerOpen||!H(T))&&wr(true,ze);})},[wr,r.session]);';
  if (bron.split(ingang).length !== 2)
    throw new Error("De tekstengine is gewijzigd; controleer eerst de aansluiting voor bewaarprojectie.");
  return 'import { useBewaarProjectie as oosBewaarProjectie } from "openaec-tekst-bewaarprojectie";\n'
    + bron.replace(ingang, 'oosBewaarProjectie(r.session,wr,r.experimentalWorkerOpen,H);');
}

export function herstelTabelKlik(bron: string): string {
  for (const stuk of [TABELPUNT, ...CELSELECTIE.map(([oud]) => oud)]) {
    if (bron.split(stuk).length !== 2)
      throw new Error("De tekstengine is gewijzigd; controleer eerst de aansluiting voor tabelklikken.");
  }
  let uit = bron.replace(TABELPUNT,
    'return U?oosTabelPunt(P,resolveCanvasPoint(U,P,E,N,{clampToNearestPage:Z}),!i&&!m?a(r):null):null},[P,x,t,i,m,a,r])');
  // Een ander celbereik verandert de tekstcursor niet. De meldingen aan
  // lint, statusbalk en overlays moeten dit bereik daarom apart volgen.
  for (const [oud, nieuw] of CELSELECTIE) uit = uit.replace(oud, nieuw);
  return 'import { herstelTabelPunt as oosTabelPunt } from "openaec-tekst-tabelpunt";\n' + uit;
}

/** De treffervlakken bevatten losse letters; de sessie kent de hele koppeling. */
export function herstelHyperlinkTekst(bron: string): string {
  for (const stuk of [LINKTEKST, LINKVERVANGING]) {
    if (bron.split(stuk).length !== 2)
      throw new Error("De tekstengine is gewijzigd; controleer eerst de aansluiting voor hyperlinktekst.");
  }
  return bron.replace(LINKTEKST, 'displayText:(o?ra$1(o,ft)?.text:null)??ge?.displayText??ft')
    // Alleen een adreswijziging mag de bestaande tekenopmaak niet herschrijven.
    .replace(LINKVERVANGING, '||wt)&&T.displayText&&(!wt||T.displayText!==wt.text)){let un=');
}

export function herstelTabelInvoer(bron: string): string {
  for (const stuk of [CEL, VERLAAT]) {
    if (bron.split(stuk).length !== 2)
      throw new Error("De tekstengine is gewijzigd; controleer eerst de aansluiting voor tabelinvoer.");
  }
  return 'import { actueleCel as oosActueleCel } from "openaec-tekst-cel";\n' + bron
    .replace(CEL, CEL.replace("wa(z.head.story)", "oosActueleCel(u,z.head.story)"))
    .replace(VERLAAT, 'u.insertRow(X,"below")');
}

/** Tabelverhalen behouden hun id na verplaatsen; de actuele tabelplek telt. */
export function herstelTabelContext(bron: string): string {
  const delen = [
    ['function j5(e,t){let o=e.selection(),n=o?Fi(o.head.story):null', 'function j5(e,t){let o=e.selection(),n=o?oosActueleCel(e,o.head.story):null'],
    ['let s=Fi(o.head.story);if(!(!s||Np(e,s)===o.head.story))', 'let s=oosActueleCel(e,o.head.story);if(!(!s||Np(e,s)===o.head.story))'],
    ['let i=t?e.redo():e.undo(),a=i?e.historyStories():[];', 'let i=t?e.redo():e.undo();i&&oosHerstelCel(e,o?.head.story);let a=i?e.historyStories():[];'],
    ['function xr(e){let t=e.selection();if(!t||!Fi(t.head.story))return null;let o;', 'function xr(e){let t=e.selection();if(!t||!Fi(t.head.story))return null;let n=oosActueleCel(e,t.head.story);if(!n)return null;let o;'],
    ['if(o&&Op(o.anchor,o.head)){let i=br(e,o.anchor)', 'if(o&&Op(o.anchor,o.head)&&o.anchor.story===n.story&&o.anchor.tableIndex===n.tableIndex){let i=br(e,o.anchor)'],
    ['let n=Fi(t.head.story);if(!n)return null;let r;return {target:{focused:n', 'let r;return {target:{focused:n'],
  ] as const;
  let uit = bron;
  for (const [oud, nieuw] of delen) {
    if (bron.split(oud).length !== 2)
      throw new Error("De tekstengine is gewijzigd; controleer eerst de aansluiting voor tabelcontext.");
    uit = uit.replace(oud, nieuw);
  }
  return 'import { actueleCel as oosActueleCel, herstelCelNaGeschiedenis as oosHerstelCel } from "openaec-tekst-cel";\n' + uit;
}

/** Geen oude tekenopvragingen voor verwijderde verhalen naar de worker sturen. */
export function herstelWorkerSnapshot(bron: string): string {
  const oud = 'renderInputs:[...f].map(([H,Ee])=>({story:H,env:structuredClone(Ee)}))';
  if (bron.split(oud).length !== 2)
    throw new Error("De tekstengine is gewijzigd; controleer eerst de aansluiting voor workersnapshots.");
  return 'import { bestaandeWorkerVerhalen as oosWorkerVerhalen } from "openaec-tekst-workerverhalen";\n'
    + bron.replace(oud, 'renderInputs:oosWorkerVerhalen(f,e$1.story_ids()).map(([H,Ee])=>({story:H,env:structuredClone(Ee)}))');
}

/** Een verdwenen tabel mag de tijdelijke celselectie niet onleesbaar maken. */
export function herstelVerdwenenCelSelectie(bron: string): string {
  const oud = 'cellSelection:()=>JSON.parse(e$1.cell_selection())';
  if (bron.split(oud).length !== 2)
    throw new Error("De tekstengine is gewijzigd; controleer eerst de aansluiting voor verdwenen celselecties.");
  return 'import { leesCelSelectie as oosLeesCelSelectie } from "openaec-tekst-cel";\n'
    + bron.replace(oud, 'cellSelection:()=>oosLeesCelSelectie(()=>JSON.parse(e$1.cell_selection()),()=>e$1.clear_cell_selection())');
}

/** Houdt gelijke kolommen in de bestaande native meet- en tekenroute. */
export function herstelKolommenWeergave(bron: string): string {
  const oud = 'regions:{sections:p(e$1),settings:';
  if (bron.split(oud).length !== 2)
    throw new Error("De tekstengine is gewijzigd; controleer eerst de aansluiting voor kolomweergave.");
  return 'import { kolommenVoorWeergave as oosKolomSecties } from "openaec-tekst-kolommen";\n'
    + bron.replace(oud, 'regions:{sections:oosKolomSecties(p(e$1)),settings:');
}

/** Beperk celvakken tot één pagina, met ankers uit alle vervolgpagina’s. */
export function herstelTabelPaginaVakken(bron: string): string {
  const anker = 'let l=n(s.docStart);if(l==null)continue;let u=r.get(s.table.tableId);(!u||s.docStart<u.docStartSample)&&r.set(s.table.tableId,{tableKey:l,docStartSample:s.docStart});';
  const pagina = 'let o=[],a=we(e,t,i);for(let s of e.pages){let l=Ze(s,i);';
  if (bron.split(anker).length !== 2 || bron.split(pagina).length !== 2)
    throw new Error("De tekstengine is gewijzigd; controleer eerst de aansluiting voor tabelpaginavakken.");
  // pageIndex is een optionele lokale uitbreiding op de bestaande regio.
  // De standaardroute behoudt haar uitlezingen. Bij een paginafilter mogen
  // reeds overtroffen geldige ankers worden overgeslagen; null blijft zoeken.
  return bron.replace(anker, 'let u=r.get(s.table.tableId);if(t.pageIndex!==undefined&&u&&s.docStart>=u.docStartSample)continue;let l=n(s.docStart);if(l==null)continue;(!u||s.docStart<u.docStartSample)&&r.set(s.table.tableId,{tableKey:l,docStartSample:s.docStart});')
    .replace(pagina, 'let o=[],a=we(e,t,i);for(let s of e.pages){if(i.pageIndex!==undefined&&s.pageIndex!==i.pageIndex)continue;let l=Ze(s,i);');
}

/** Herhaal de bodyprojectie alleen wanneer de workeromgeving dat nodig heeft. */
export function herstelBodySyncProjectie(bron: string): string {
  const sync = 'zr(e$1.snapshot,e$1.provisionalPages,e$1.layoutExtras!==void 0,true,e$1.layoutReply,e$1.headersFootersEpoch)';
  const functie = 'function zr(e,n,t=true,r=true,s,o,a,i=true){';
  if (bron.split(sync).length !== 2 || bron.split(functie).length !== 2)
    throw new Error("De tekstengine is gewijzigd; controleer eerst de aansluiting voor bodyprojectie.");
  // De oorspronkelijke module-identiteit blijft behouden, ook bij luie opslagimports.
  return 'import { BodyProjectie as OosBodyProjectie } from "openaec-tekst-bodyprojectie";\n'
    + 'const oosBodyProjectie = new OosBodyProjectie();\n'
    + bron.replace(sync, sync.replace('zr(e$1.snapshot', 'zr(oosBodyProjectie.kies(S,e$1.snapshot)'))
    + '\nconst oosVolledigeProjectie = zr; zr = function(...args) { try { const uit = oosVolledigeProjectie(...args); oosBodyProjectie.uitgevoerd(S,args[0]); return uit; } catch(fout) { if(S) oosBodyProjectie.mislukt(S); throw fout; } };\n';
}

/** Volg de actieve kop bij selecteren met navigatietoetsen in de hoofdtekst. */
export function herstelToetsselectie(bron: string): string {
  const navigatie = 'Ct=useCallback((h,H,z,X=false,se=false)=>{';
  const plaats = 'Tt=useCallback((h,H=h,z=true)=>{';
  const vastleggen = 'z&&(n||dt(),le?.(),Ne(false))';
  const volgen = 'if(At.current=null,H.anchor===H.head&&Wp(sn,Fn,n))';
  const geheugen = 'At=useRef(null),Ue=useRef(new Js)';
  const levensduur = 'useEffect(()=>{Ue.current.reset(),gt.current=null,At.current=null;},[u,d])';
  const begin = bron.indexOf(navigatie);
  const eind = bron.indexOf('},[p,W,ke,Ee,g,$,m,n,S,u,Tt])', begin);
  for (const anker of [navigatie, plaats, vastleggen, volgen, geheugen, levensduur]) {
    if (bron.split(anker).length !== 2)
      throw new Error("Controleer de aansluiting voor toetsenbordselectie na de engine-update.");
  }
  if (eind < begin || !bron.slice(begin, eind).includes('Tt(H?Xe.anchor:kn,kn)'))
    throw new Error("De navigatieroute voor toetsenbordselectie is gewijzigd.");

  // Alleen Ct kent de oorsprong. Muis, zoeken en herstellen delen dezelfde Tt.
  const route = bron.slice(begin, eind).replaceAll('Tt(', 'kies(').replace(navigatie, navigatie +
    'const kies=(anker,kop=anker)=>Tt(anker,kop,true,(H||z)&&kop.story==="body");');
  return 'import { Toetskop } from "openaec-tekst-toetskop";\n'
    + (bron.slice(0, begin) + route + bron.slice(eind))
      .replace(geheugen, 'toetskop=useMemo(()=>new Toetskop(),[]),' + geheugen)
      .replace(levensduur, levensduur.replace('At.current=null;', 'At.current=null;return ()=>toetskop.stop();'))
      .replace(plaats, 'Tt=useCallback((h,H=h,z=true,toets=false)=>{')
      .replace(vastleggen, 'z&&(n||dt(),toets&&At.current&&(At.current.toetskop=H),le?.(),Ne(false))')
      .replace(volgen, 'if(At.current=null,!toetskop.toon(kn,u,Zt?.head,_n,j.current,Mn,'
        + 'x.displayList?.pages[X.pageIndex]?.unbuilt===true,mt,mt+Xe,Ma$1)&&H.anchor===H.head&&Wp(sn,Fn,n))');

}

/** Aansluiting voor de synchrone editorroute van de vastgezette engine. */
export function tekstengineCompatibiliteit(): Plugin {
  return {
    name: "tekstengine-tabelinvoer",
    enforce: "pre",
    buildStart() { controleerNootKern(); },
    resolveId(id) {
      if (id === "openaec-tekst-toetskop")
        return fileURLToPath(new URL("../src/tekst/gedeeld/toetskop.ts", import.meta.url));
      if (id === "openaec-tekst-bodyprojectie")
        return fileURLToPath(new URL("../src/tekst/gedeeld/bodyProjectie.ts", import.meta.url));
      if (id === "openaec-tekst-bewaarprojectie")
        return fileURLToPath(new URL("../src/tekst/gedeeld/bewaarProjectie.ts", import.meta.url));
      if (id === "openaec-tekst-nootkern")
        return fileURLToPath(new URL("../src/tekst/gedeeld/nootKern.ts", import.meta.url));
      if (id === "openaec-tekst-workerstart")
        return fileURLToPath(new URL("../src/tekst/gedeeld/workerStart.ts", import.meta.url));
      if (id === "openaec-tekst-workerverhalen")
        return fileURLToPath(new URL("../src/tekst/gedeeld/workerVerhalen.ts", import.meta.url));
      if (id === "openaec-tekst-kolommen")
        return fileURLToPath(new URL("../src/tekst/pagina/kolommenWeergave.ts", import.meta.url));
      if (id === "openaec-tekst-cel")
        return fileURLToPath(new URL("../src/tekst/tabel/navigatie.ts", import.meta.url));
      if (id === "openaec-tekst-tabelpunt")
        return fileURLToPath(new URL("../src/tekst/tabel/klik.ts", import.meta.url));
    },
    transform(bron, id) {
      if (/\/@betteroffice\/docx\/dist\/yrs\/docxWorker\.mjs(?:\?.*)?$/.test(id))
        return { code: herstelBodySyncProjectie(bron), map: null };
      if (/\/@betteroffice\/docx\/dist\/chunk-EOFVNRML\.mjs(?:\?.*)?$/.test(id))
        return { code: herstelTabelPaginaVakken(bron), map: null };
      if (/\/@betteroffice\/docx\/dist\/utils\/index\.mjs(?:\?.*)?$/.test(id))
        return { code: herstelCelSplitsMinimum(bron), map: null };
      if (/\/@betteroffice\/docx\/dist\/chunk-WCH3MOFU\.mjs(?:\?.*)?$/.test(id))
        return { code: herstelNootKern(bron), map: null };
      if (/\/@betteroffice\/docx\/dist\/chunk-MGTUODRA\.mjs(?:\?.*)?$/.test(id))
        return { code: herstelNootKern(bron, "layout"), map: null };
      if (/\/@betteroffice\/docx\/dist\/chunk-6ZKYZDSZ\.mjs(?:\?.*)?$/.test(id))
        return { code: herstelWorkerStart(bron), map: null };
      if (/\/@betteroffice\/docx\/dist\/chunk-N5NWITJ6\.mjs(?:\?.*)?$/.test(id))
        return { code: herstelWorkerSnapshot(herstelVerdwenenCelSelectie(herstelCelBreedteBron(bron))), map: null };
      if (/\/@betteroffice\/docx\/dist\/chunk-7WWFGMMF\.mjs(?:\?.*)?$/.test(id))
        return { code: herstelKolommenWeergave(bron), map: null };
      if (/\/@betteroffice\/docx-react\/dist\/chunk-LZ2DPBZ6\.mjs(?:\?.*)?$/.test(id))
        return { code: herstelTabelContext(bron), map: null };
      if (!/\/@betteroffice\/docx-react\/dist\/index\.mjs(?:\?.*)?$/.test(id)) return;
      return { code: herstelTabelKlik(herstelHyperlinkTekst(herstelTabelInvoer(herstelBewaarProjectie(herstelDirecteVersiemelding(herstelToetsselectie(bron)))))), map: null };
    },
  };
}
