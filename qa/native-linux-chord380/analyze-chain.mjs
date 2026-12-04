/** Read-only AST/string-transform analysis; no product import/render/model/host. */
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {dirname,join} from 'node:path';
const require=createRequire(import.meta.url),ts=require(process.env.OOS_ANALYSIS_TYPESCRIPT);
const vendorPath=process.env.OOS_ANALYSIS_VENDOR,raw=await readFile(vendorPath),vendor=raw.toString();
const hash=b=>createHash('sha256').update(b).digest('hex'),git=path=>execFileSync('git',['show','460c5dd9fb22db337cbfcb00f49d68a88cb253d1:'+path]);
assert.equal(hash(raw),'4084beb8e5db4ba05e8b023c4ddbcb2a3cf7713bfbbe2864356aff1c32c4eaae');
const pkg=JSON.parse(await readFile(join(dirname(vendorPath),'../package.json')));assert.equal(pkg.version,'0.5.1');
const compat=git('scripts/rekenbladengine-compatibiliteit.ts'),source=ts.createSourceFile('compat.ts',compat.toString(),ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
const functions=source.statements.filter(n=>ts.isFunctionDeclaration(n)&&['herstelBladtabs','herstelToegankelijkRaster'].includes(n.name?.text)).map(n=>n.getText(source));assert.equal(functions.length,2);
const js=ts.transpileModule(functions.join('\n'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,context={exports:{},createHash};vm.runInNewContext(js,context);
// Execute only the exact pinned pure text transforms. Never execute the vendor app.
const tabs=context.exports.herstelBladtabs(vendor),transformed=context.exports.herstelToegankelijkRaster(tabs);
assert.equal(hash(tabs),'6776afcb596c48dd4d386423158b5cef433848ad118738398b816b6fd461f33d');
assert.equal(hash(transformed),'767d8a1180398f531cf6ec98147cd9de32fb1e99aa4c4628679929658302df98');
const ast=ts.createSourceFile('transformed.js',transformed,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
const property=(o,key)=>o?.properties?.find(n=>n.name?.text===key)?.initializer;
const literal=n=>!n?null:ts.isStringLiteral(n)?n.text:ts.isNumericLiteral(n)?Number(n.text):n.getText();
function tree(node,depth=0){
 if(ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.AmpersandAmpersandToken){const child=tree(node.right,depth);return {...child,condition:node.left.getText()};}
 if(!ts.isCallExpression(node)||!['jsx','jsxs'].includes(node.expression.getText()))return {opaqueExpression:node.getText().slice(0,120)};
 const o=node.arguments[1],kids=property(o,'children'),style=property(o,'style');
 return {tag:literal(node.arguments[0]),testid:literal(property(o,'data-testid')),role:literal(property(o,'role')),handlers:Object.fromEntries(['onKeyDown','onMouseDown','onClick','onDoubleClick'].filter(k=>property(o,k)).map(k=>[k,literal(property(o,k))])),offset:node.getStart(ast),style:style&&ts.isObjectLiteralExpression(style)?Object.fromEntries(style.properties.filter(ts.isPropertyAssignment).map(p=>[p.name.text,literal(p.initializer)])):null,children:depth>=4?[]:kids?(ts.isArrayLiteralExpression(kids)?kids.elements:[kids]).map(k=>tree(k,depth+1)):[]};
}
const grids=[];function walk(n){if(ts.isCallExpression(n)&&literal(property(n.arguments[1],'data-testid'))==='xlsx-scroll'){let owner=n.parent;while(owner&&!ts.isFunctionDeclaration(owner))owner=owner.parent;grids.push({owner:owner?.name?.text??null,...tree(n)});}ts.forEachChild(n,walk);}walk(ast);assert.equal(grids.length,3);assert.equal(grids.filter(g=>g.role==='grid').length,1);
const original=ts.createSourceFile('original.js',vendor,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),routes={};for(const n of original.statements)if(ts.isFunctionDeclaration(n)&&['Pa','Ra'].includes(n.name?.text))routes[n.name.text]=n.getText(original);
const chunk=await readFile(join(dirname(vendorPath),'chunk-OADYDRKQ.js'));assert.equal(hash(chunk),'16e36a7514b3d53d89c3552d0c016394cc0810a18f37940e103703f5fd2d04a7');assert(chunk.includes('var Ll="legacySyncApi";')&&chunk.includes('Ll as Ua'));
const editorBytes=git('src/editors.tsx'),editorAst=ts.createSourceFile('editors.tsx',editorBytes.toString(),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let legacy=0,experimental=0;
function inspect(n){if((ts.isJsxSelfClosingElement(n)||ts.isJsxOpeningElement(n))&&n.tagName.getText(editorAst)==='XlsxEditor'){legacy+=n.attributes.properties.filter(p=>p.name?.text==='legacySyncApi'&&!p.initializer).length;experimental+=n.attributes.properties.filter(p=>p.name?.text==='experimentalWorkerOpen').length;}ts.forEachChild(n,inspect);}inspect(editorAst);assert.equal(legacy,1);assert.equal(experimental,0);
const portalBytes=git('src/rekenblad/TekenobjectLaag.tsx');assert.equal(hash(portalBytes),'26f42a37fe8f50486e5910a0ec83557f12e53dc0ebfe6f162dfe2637caa7a714');
const portalAst=ts.createSourceFile('TekenobjectLaag.tsx',portalBytes.toString(),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),portals=[];
function inspectPortal(n){
 if(ts.isCallExpression(n)&&n.expression.getText(portalAst)==='createPortal'&&ts.isJsxSelfClosingElement(n.arguments[0])){
  const el=n.arguments[0],attrs=Object.fromEntries(el.attributes.properties.filter(ts.isJsxAttribute).filter(p=>p.initializer&&ts.isStringLiteral(p.initializer)).map(p=>[p.name.text,p.initializer.text]));
  if(attrs['data-testid']==='xlsx-object-extent'){
   let owner=n.parent;while(owner&&!ts.isFunctionDeclaration(owner))owner=owner.parent;
   const style=el.attributes.properties.find(p=>p.name?.text==='style').initializer.expression;
   portals.push({owner:owner.name.text,tag:el.tagName.getText(portalAst),attrs,target:n.arguments[1].getText(portalAst),condition:n.parent.left.getText(portalAst).replace(/\s+/g,''),style:Object.fromEntries(style.properties.map(p=>[p.name.text,literal(p.initializer)])),childCount:0});
  }
 }ts.forEachChild(n,inspectPortal);
}inspectPortal(portalAst);assert.equal(portals.length,1);
const fixtureRaw=git('qa/sxc-chord-render/fixtures/calcshapes-converted.xlsx');assert.equal(hash(fixtureRaw),'7b3410fa3b5cb0897bf6a4caf61390e65199aa5e9f5c1f95f3025c49932c1196');
const fixtureContract=JSON.parse(execFileSync(process.env.OOS_ANALYSIS_PYTHON||'python3',['-c',`import sys,io,zipfile,json,hashlib,posixpath
from xml.etree import ElementTree as E
b=sys.stdin.buffer.read();z=zipfile.ZipFile(io.BytesIO(b));S='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}';R='{http://schemas.openxmlformats.org/officeDocument/2006/relationships}';A='{http://schemas.openxmlformats.org/drawingml/2006/main}'
refs=[n.get(R+'id')for n in E.fromstring(z.read('xl/worksheets/sheet1.xml')).iter(S+'drawing')];rels={n.get('Id'):n.get('Target')for n in E.fromstring(z.read('xl/worksheets/_rels/sheet1.xml.rels'))};paths=[posixpath.normpath(posixpath.join('xl/worksheets',rels[r]))for r in refs]
assert paths==['xl/drawings/drawing1.xml'];drawing=E.fromstring(z.read(paths[0]));chords=[n for n in drawing.iter(A+'prstGeom')if n.get('prst')=='chord'];assert len(chords)==1
print(json.dumps({'sourceSha256':hashlib.sha256(b).hexdigest(),'hasDrawing':True,'drawingParts':{p:hashlib.sha256(z.read(p)).hexdigest()for p in paths},'drawingAnchors':len(drawing),'chordCount':len(chords)}))`],{input:fixtureRaw,encoding:'utf8'}));
const output={status:'INTEGRATED_SOURCE_ONLY_NOT_NATIVE_OBSERVED',source:'460c5dd9fb22db337cbfcb00f49d68a88cb253d1',vendor:{package:'@betteroffice/xlsx-react',version:pkg.version,bytes:raw.length,sha256:hash(raw),chunkSha256:hash(chunk)},compatSha256:hash(compat),editorsSha256:hash(editorBytes),tabsTransformSha256:hash(tabs),finalTransformSha256:hash(transformed),parser:{name:'TypeScript',version:ts.version},routes,legacySyncProp:true,experimentalWorkerOpenProp:false,grids,appPortal:{sourcePath:'src/rekenblad/TekenobjectLaag.tsx',sourceSha256:hash(portalBytes),nearestGridSelector:'[data-testid="xlsx-scroll"]',...portals[0]},fixtureContract,actualRuntimeDirectChildren:'NOT_OBSERVED in47319795685; count3 alone does not qualify portal identity; old FAIL retained'};
await writeFile(new URL('./source-chain-model.json',import.meta.url),JSON.stringify(output,null,2)+'\n');console.log(JSON.stringify({status:output.status,grids:grids.map(g=>({owner:g.owner,role:g.role,children:g.children.map(c=>({tag:c.tag,position:c.style?.position,children:c.children?.map(x=>({tag:x.tag,role:x.role,testid:x.testid}))}))})),transformedSha256:hash(transformed)}));
