import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { voegNootIn } from '../../src/tekst/pagina/noten';
import { WREL } from '../../src/tekst/pagina/ooxml';
import { assertFootnote } from './oracle.mjs';

const sha=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
const source='fe4796f778524115e3769fcb88059b0588684d52';
function actualHelperOutput(){
  // Qualify the actual production helper/contract, not a duplicate test URI.
  for(const file of ['src/tekst/pagina/noten.ts','src/tekst/pagina/ooxml.ts']){
    const git=execFileSync('git',['show',`${source}:${file}`],{encoding:'utf8'});
    expect(sha(readFileSync(file,'utf8').replaceAll('\r\n','\n'))).toBe(sha(git.replaceAll('\r\n','\n')));
  }
  const z=unzipSync(readFileSync('public/templates/nieuw.docx'));
  z['word/document.xml']=strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>FN_BODY_C2FOOTNOTE_TEST_CURSOR</w:t></w:r></w:p></w:body></w:document>');
  return voegNootIn(zipSync(z),'FOOTNOTE_TEST_CURSOR','voetnoot','FN_NOTE_C2').bytes;
}
it('qualifies the footnote checker against actual exact-C2 package-helper output',()=>{
  expect(WREL.footnotes).toBe('http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes');
  expect(assertFootnote(actualHelperOutput(),{body:'FN_BODY_C2',note:true}).noteId).toBe('1');
});
it('rejects the former package-namespace Type corruption in actual helper output',()=>{
  const z=unzipSync(actualHelperOutput()),part='word/_rels/document.xml.rels',xml=strFromU8(z[part]);
  expect(xml).toContain(WREL.footnotes);
  z[part]=strToU8(xml.replace(WREL.footnotes,'http://schemas.openxmlformats.org/package/2006/relationships/footnotes'));
  expect(()=>assertFootnote(zipSync(z),{body:'FN_BODY_C2',note:true})).toThrow();
});
