import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
assert(process.argv[2], 'Explicit canonical consumer path required');
const canonical=fs.readFileSync(process.argv[2]);
assert.equal(createHash('sha256').update(canonical).digest('hex'),'307e51608670650fa4aae35882441aaeb1ceca9140303bb7c9221891ae33e262');
const {observeNavigator447}=await import(pathToFileURL(process.argv[2]).href);
const dom = () => {
  const document = { body: {} };
  const node = (props = {}) => ({
    isConnected: true, ownerDocument: document, tagName: "DIV",
    style: { display: "block", visibility: "visible" },
    getClientRects() { return this.rects ?? [{}]; },
    closest() { return this.hidden ? {} : null; },
    getAttribute(name) { return this.attrs?.[name] ?? null; },
    classList: { contains() { return false; } }, ...props,
  });
  const input = node({ tagName: "TEXTAREA", parentElement: document.body,
    readOnly: false, disabled: false, attrs: {
      "data-testid": "yrs-input", "data-yrs-story": "body", "aria-label": "Document input",
    } });
  const canvas = node(), tab = node({ textContent: "fixture.docx" });
  const label = node({ textContent: "NAV447 BRAVO" });
  const nav = node({ querySelectorAll: () => [label] });
  const writer = node({ querySelectorAll: () => [canvas] });
  const lists = new Map([
    [".tw-navigator", [nav]], [".office-tekst", [writer]],
    ['.office-tab[aria-selected="true"]', [tab]],
    [".paged-editor__yrs-input", [input]], ['[role="dialog"]', []],
  ]);
  document.querySelectorAll = selector => { assert.ok(lists.has(selector), selector); return lists.get(selector); };
  document.activeElement = input;
  return { document, input, canvas, tab, nav, writer, lists, node };
};
const observe = (d, waitForFocus = false, documentName = "fixture.docx") => vm.runInNewContext(
  `(${observeNavigator447.toString()})(${JSON.stringify({ documentName, waitForFocus })})`,
  { document: d.document, getComputedStyle: n => n.style, Date },
);

const records=JSON.parse(fs.readFileSync(new URL('./audit-rows.json',import.meta.url)));
const result=[];
for(const record of records){const actual=record.lastObservedPhase,d=dom();d.tab.textContent=actual.focus.activeDocument;d.tab.classList={contains:n=>n==='is-gewijzigd'};d.input.closest=()=>null;d.document.activeElement=d.input;const clean=observe(d,true,actual.focus.activeDocument);const wrong=observe(d,true,actual.focus.expectedDocument);assert.equal(clean,true);assert.equal(wrong,false);result.push({platform:record.platform,actualRecordedActiveInput:actual.focus.actualActiveInput,actualRecordedDirtyTab:actual.focus.activeDocument,modelUsesSameOneVisibleWriterAndInput:true,actualObserverWithExactCurrentFullTabLabel:clean,actualObserverWithUnchangedBareFileName:wrong});}
console.log(JSON.stringify({status:'REPRODUCED_READONLY_OBSERVER_DOCUMENT_LABEL_MISMATCH',source:'d711e0ad364a7e4d57687c6b4bf403d09f337f2a',records:result,notLiveFocusOrUndoProof:true},null,2));
