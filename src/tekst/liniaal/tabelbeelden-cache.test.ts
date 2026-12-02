import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createYrsPositionProjection, createYrsSession } from "@betteroffice/docx/yrs";
import type { DocxPluginGeometry } from "@betteroffice/docx-react";
import type { DisplayList } from "@betteroffice/docx/layout/render";
import { tabelBeelden } from "./geometrie";

type W = Parameters<typeof tabelBeelden>[0];
type S = Parameters<typeof tabelBeelden>[1];
function proef() {
  let versie = "v1";
  const primitive = (pos: number) => ({ kind: "text", text: "cel", x: 20, y: 20, w: 70, h: 20, fontSize: 12,
    docStart: pos, cell: { row: 0, col: 0, rowSpan: 1, colSpan: 1 }, table: { tableId: "t" },
    clipGroup: { clip: { x: 15, y: 15, w: 100, h: 40 } } });
  const lijst = { pages: [0, 1].map(pageIndex => ({ pageIndex, primitives: [primitive(10+pageIndex)] })) } as unknown as DisplayList;
  const versieLezen = vi.fn(() => versie);
  const s = { version: versieLezen, tablePayload: () => ({ grid: [1500], rows: [{ cells: [{ story: "body:t0:r0c0" }] }] }) } as unknown as S;
  const positie = vi.fn(() => ({ story: "body:t0:r0c0", paraId: "p", offset: 0 }));
  const w = { displayPositionToYrsLoc: positie } as unknown as W;
  const layout = { id: "frame1", version: "v1", previewVersion: 0, zoom: 1, pageCount: 2 };
  const queries = { displayList: lijst, isReady: () => true };
  const g = { layout, dom: { queries } } as unknown as DocxPluginGeometry;
  return { s, w, g, layout, queries, lijst, positie, versieLezen, versie: (v: string) => { versie=v; }, lees: (van=0, tot=0) => tabelBeelden(w,s,g,[],van,tot,versie) };
}

describe("tabelbeelden binnen hetzelfde bronmoment en getekende frame", () => {
  it("bewaart dezelfde echte enginegeometrie zonder de bronposities opnieuw op te vragen", () => {
    const p=proef(), a=p.lees(), aantal=p.positie.mock.calls.length;
    expect(a).toHaveLength(1); expect(aantal).toBeGreaterThan(0);
    expect(p.lees()).toEqual(a); expect(p.positie).toHaveBeenCalledTimes(aantal);
    // Een consument mag zijn uitkomst wijzigen; het volgende beeld blijft intact.
    const b=p.lees(); b[0].lijnen[0]+=100; b[0].raster[0]+=100; b[0].rijen[0].onder+=100; b[0].boven+=100;
    expect(p.lees()).toEqual(a);
  });

  it.each(["frame", "bron", "preview", "reserveringen", "zoom", "lijst", "paginatal"])("rekent opnieuw bij gewijzigde %s", soort => {
    const p=proef(), a=p.lees(), n=p.positie.mock.calls.length;
    if(soort==="frame") p.layout.id="frame2";
    if(soort==="bron") { p.versie("v2"); p.layout.version="v2"; }
    if(soort==="preview") p.layout.previewVersion++;
    if(soort==="reserveringen") Object.assign(p.layout,{reservationsVersion:"r2"});
    if(soort==="zoom") p.layout.zoom=1.25;
    if(soort==="lijst") p.queries.displayList={...p.lijst};
    if(soort==="paginatal") p.layout.pageCount++;
    expect(p.lees()).toEqual(a); expect(p.positie.mock.calls.length).toBeGreaterThan(n);
  });

  it("leest geen tabelposities uit een frame dat achterloopt op de bron en herstelt bij een vers frame", () => {
    const p=proef(), beeld=p.lees(), n=p.positie.mock.calls.length;
    p.versie("v2");
    expect(p.lees()).toEqual([]); expect(p.positie).toHaveBeenCalledTimes(n);
    p.layout.version="v2"; p.layout.id="frame2";
    expect(p.lees()).toEqual(beeld); expect(p.positie.mock.calls.length).toBeGreaterThan(n);
  });

  it("verwijdert ook een eerder passend cachebeeld bij een bekende versietegenstrijdigheid", () => {
    const p=proef(), beeld=p.lees(), n=p.positie.mock.calls.length;
    p.layout.version="ander";
    expect(p.lees()).toEqual([]); expect(p.positie).toHaveBeenCalledTimes(n);
    p.layout.version="v1";
    expect(p.lees()).toEqual(beeld); expect(p.positie.mock.calls.length).toBeGreaterThan(n);
  });

  it("verwerpt het bewaarde beeld zolang de displaylijst niet gereed is", () => {
    const p=proef();p.lees();const n=p.positie.mock.calls.length;
    p.queries.isReady=()=>false;expect(p.lees()).toEqual([]);
    p.queries.isReady=()=>true;expect(p.lees()).toHaveLength(1);expect(p.positie.mock.calls.length).toBeGreaterThan(n);
  });

  it("behoudt alle echte tabelbeelden en bronbytes bij herhaalde pagina- en framelezingen", async () => {
    const s=await createYrsSession({clientId:8119});
    try {
      s.openDocx(readFileSync("docs/tests/writer-rust-plakbatch/bron-128-tabellen.docx"),true);
      const font=s.registerFont(readFileSync("node_modules/@betteroffice/fonts/assets/Caladea-Regular.ttf"));
      const verzoek={bodyStory:"body",renderEnv:{},options:{pageGap:24},regions:{sections:[{pageSize:{w:800,h:1100},margins:{top:90,right:90,bottom:90,left:90}}]}};
      const fonts=JSON.parse(s.layoutFontRequirementsJson(JSON.stringify(verzoek))) as {key:string}[];
      const input={...verzoek,measurement:{fontChains:Object.fromEntries(fonts.map(r=>[r.key,[font]])),defaults:{fontSize:11,fontFamily:"Caladea"},authoritativeShaping:true}};
      const layoutJson=s.layoutDocumentWithRegionsJson(JSON.stringify(input)),lijst=JSON.parse(s.buildDisplayListJson(layoutJson)) as DisplayList;
      expect(lijst.pages).toHaveLength(65);
      const projectie=createYrsPositionProjection(s,"body")!,positie=vi.fn((n:number)=>projectie.targetAt(n));
      const w={displayPositionToYrsLoc:positie} as unknown as W,versie=s.version();
      const layout={id:"echt-frame1",version:versie,previewVersion:0,zoom:1,pageCount:65};
      const g={layout,dom:{queries:{displayList:lijst,isReady:()=>true}}} as unknown as DocxPluginGeometry;
      const voor=s.encodeState(),vector=s.encodeStateVector();
      for(const pagina of [0,32,64]) {
        const basis=tabelBeelden(w,s,{...g,layout:{...layout,id:""}},[],pagina,pagina,versie);
        const nieuw=tabelBeelden(w,s,g,[],pagina,pagina,versie),n=positie.mock.calls.length;
        expect(nieuw.length).toBeGreaterThan(0);expect(nieuw).toEqual(basis);
        expect(tabelBeelden(w,s,g,[],pagina,pagina,versie)).toEqual(basis);expect(positie).toHaveBeenCalledTimes(n);
      }
      layout.id="echt-frame2";expect(tabelBeelden(w,s,g,[],64,64,versie).length).toBeGreaterThan(0);
      expect(s.encodeState()).toEqual(voor);expect(s.encodeStateVector()).toEqual(vector);
    } finally {s.destroy();}
  },60_000);

  it("houdt verschillende paginabereiken apart zonder het eerste bereik te verliezen", () => {
    const p=proef(), a=p.lees(); expect(a[0].pagina).toBe(0);
    expect(p.lees(1,1)[0].pagina).toBe(1); const n=p.positie.mock.calls.length;
    expect(p.lees()).toEqual(a); expect(p.positie).toHaveBeenCalledTimes(n);
  });

  it("houdt een andere editor en een andere sessie met dezelfde versietekst apart", () => {
    const p=proef();p.lees();let n=p.positie.mock.calls.length;
    tabelBeelden({...p.w},p.s,p.g,[],0,0,"v1");expect(p.positie.mock.calls.length).toBeGreaterThan(n);n=p.positie.mock.calls.length;
    tabelBeelden(p.w,{...p.s},p.g,[],0,0,"v1");expect(p.positie.mock.calls.length).toBeGreaterThan(n);
  });

  it.each(["geen frame-id", "geen bronversie", "onbekende versie", "versie wijkt af"])("hergebruikt niet bij %s", soort => {
    const p=proef();
    if(soort==="geen frame-id")p.layout.id="";
    if(soort==="geen bronversie")p.layout.version="";
    if(soort==="onbekende versie")p.versieLezen.mockImplementation(()=>{throw Error("Onbekend")});
    if(soort==="versie wijkt af")p.versieLezen.mockReturnValue("ander");
    const a=p.lees(),n=p.positie.mock.calls.length;expect(p.lees()).toEqual(a);expect(p.positie.mock.calls.length).toBeGreaterThan(n);
  });

  it("bewaart geen berekening waarbij de bron tijdens de lezing verandert", () => {
    const p=proef();p.positie.mockImplementationOnce(()=>{p.versie("v2");return{story:"body:t0:r0c0",paraId:"p",offset:0}});
    const a=p.lees(),n=p.positie.mock.calls.length;
    expect(p.lees()).toEqual([]);expect(p.positie).toHaveBeenCalledTimes(n);
    p.layout.version="v2";
    expect(p.lees()).toEqual(a);expect(p.positie.mock.calls.length).toBeGreaterThan(n);
  });
});
