/** Prepare only synthetic native input files; never launches an app or writes the clipboard. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {unzipSync,zipSync,strFromU8,strToU8} from 'fflate';
import {readDocument,TEXT} from './case.mjs';

const output=path.resolve(process.argv[2]??'.local/writer435-native-inputs-20261211');
await fs.mkdir(output,{recursive:true});
assert.equal((await fs.readdir(output)).length,0,'Refuse to replace an earlier fixture/output set');
const template=await fs.readFile('public/templates/nieuw.docx');
const base=unzipSync(template);
const original=strFromU8(base['word/document.xml']);
assert.equal((original.match(/<w:p\/>/g)??[]).length,1);
const paragraph='<w:p><w:r><w:rPr><w:b/><w:i w:val="0"/></w:rPr><w:t>BOLD</w:t></w:r><w:r><w:rPr><w:b w:val="0"/><w:i w:val="0"/></w:rPr><w:t xml:space="preserve"> </w:t></w:r><w:r><w:rPr><w:b w:val="0"/><w:i/></w:rPr><w:t>ITALIC</w:t></w:r><w:r><w:rPr><w:b w:val="0"/><w:i w:val="0"/></w:rPr><w:t xml:space="preserve"> tail</w:t></w:r></w:p>';
const source={...base,'word/document.xml':strToU8(original.replace('<w:p/>',paragraph))};
const rich=zipSync(source,{level:6});
const projection=readDocument(rich);
assert.equal(projection.length,1);assert.equal(projection[0].text,TEXT);
projection[0].chars.forEach((v,i)=>assert.deepEqual(v,{bold:i<4,italic:i>=5&&i<11}));
const hash=b=>createHash('sha256').update(b).digest('hex');
const externalHtml=strToU8('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Writer synthetic clipboard input</title></head><body><p><b>BOLD</b> <i>ITALIC</i> tail</p></body></html>');
const files=[['empty.docx',template],['rich-clipboard-source.docx',rich],['rich-clipboard-source.html',externalHtml]];
const manifest={purpose:'Synthetic native input only; not a package, clipboard or app acceptance result',generatedAt:new Date().toISOString(),template:'public/templates/nieuw.docx',templateSha256:hash(template),expectedRichText:TEXT,expectedRichProjection:projection,files:[]};
for(const [name,bytes] of files){await fs.writeFile(path.join(output,name),bytes,{flag:'wx'});manifest.files.push({name,bytes:bytes.length,sha256:hash(bytes)});}
await fs.writeFile(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({output,files:manifest.files}));
