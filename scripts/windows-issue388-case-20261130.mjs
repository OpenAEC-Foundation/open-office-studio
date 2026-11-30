/** #388 only: real native input, independent DOCX controls, normal process reopen. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { DOMParser } from '@xmldom/xmldom';
import { testNativeFindReplace } from './windows-find-replace-case-20261124.mjs';

export async function testIssue388(context) {
  const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const file=join(context.out,'Issue388 native.docx');
  async function structure() {
    const raw=await readFile(file);
    const doc=new DOMParser().parseFromString(strFromU8(unzipSync(raw)['word/document.xml']),'application/xml');
    const cells=[...doc.getElementsByTagNameNS(ns,'tc')];
    assert.equal(cells.length,9);assert.equal(doc.getElementsByTagNameNS(ns,'tr').length,3);
    const count=(node,name)=>node.getElementsByTagNameNS(ns,name).length;
    return {manualBreaks:count(cells[3],'br'),tabs:count(cells[3],'tab'),
      unrelatedTabCount:count(cells[4],'tab'),unrelatedParagraphCount:count(cells[5],'p')};
  }
  await testNativeFindReplace({...context,
    planPath:'docs/tests/windows-writer-388-native-20261130/plan.json',
    runCases:async c=>{
      assert.equal(context.report.identity.focusedCase,'issue388-20261130');
      assert.equal(context.report.issue388FixAncestorVerified,c.plan.requiredFixAncestor,'The selected build must contain the actual #388 fix');
      assert.notEqual(context.report.identity.applicationCommit,'b696ab86bd1c128729a079b68c0082e6df3d36a5','The known failing P5 package is not fixed-build acceptance');
      async function saved(expected,manualBreaks,tabs) {
        await c.page.waitForFunction(()=>document.activeElement?.matches('.paged-editor__yrs-input'));
        await c.page.keyboard.press('Control+s');
        const disk=await c.waitFor(async()=>{const s=await c.disk();return JSON.stringify(s.cells)===JSON.stringify(expected)?s:null;},'Exact saved #388 control-character text must match independent expectation');
        assert(disk.secondCellBold);const xml=await structure();
        assert.deepEqual(xml,{manualBreaks,tabs,unrelatedTabCount:1,unrelatedParagraphCount:2});
        return {disk,xml};
      }
      await c.textInput(c.query,'hard^lline');await c.results(1);
      await c.textInput(c.replacement,'hard^tline');
      await c.pane.locator('.tw-zoek-resultaten li button').first().click();
      await c.pane.getByRole('button',{name:'Replace',exact:true}).click();
      await c.visible(c.single);const single=await saved(c.single,0,1);
      await c.page.keyboard.press('Control+z');await c.visible(c.baseline);const undone=await saved(c.baseline,1,0);
      await c.page.keyboard.press('Control+y');await c.visible(c.single);const redone=await saved(c.single,0,1);
      await c.page.keyboard.press('Control+z');await c.visible(c.baseline);await saved(c.baseline,1,0);
      c.evidence.steps.push({name:'Single #388 replacement, document Undo/Redo with pane open, exact saved w:br to w:tab and unrelated controls',passed:true,single,undone,redone});
      await c.results(1);
      await c.pane.getByRole('button',{name:'Replace All',exact:true}).click();
      await c.visible(c.bulk);const bulk=await saved(c.bulk,0,1);
      const status=await c.pane.locator('.tw-zoek-telling').textContent();
      assert.match(status,/1 match replaced/);
      await c.page.keyboard.press('Control+z');await c.visible(c.baseline);await saved(c.baseline,1,0);
      await c.page.keyboard.press('Control+y');await c.visible(c.bulk);const final=await saved(c.bulk,0,1);
      c.evidence.steps.push({name:'Bulk #388 replacement reports one success; one-step Undo restores manual break and Redo restores tab',passed:true,status,bulk,final});
      c.evidence.controlStructureBeforeNormalQuit=await structure();
    }
  });
  const final=await structure();
  assert.deepEqual(final,{manualBreaks:0,tabs:1,unrelatedTabCount:1,unrelatedParagraphCount:2});
  context.report.issue388Case.finalClosedControlStructure=final;
  assert(context.report.issue388Case.processIds.length===3);
}
