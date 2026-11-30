import {inspectDocument,assertPresentationControls} from './windows-c2-combination-case-20261130.mjs';
import {spreadsheetSnapshot} from './windows-c2-extension-oracles-20261130.mjs';
export function inspectTemplateBytes(bytes,kind,oracle){
 if(kind==='xlsx')return spreadsheetSnapshot(bytes);
 const result=inspectDocument(bytes,kind,oracle);if(kind==='pptx')assertPresentationControls(result,oracle);return result;
}
