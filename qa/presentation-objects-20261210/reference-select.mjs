import assert from 'node:assert/strict';

/** Exact existing fieldset/control contract; no fuzzy label or fallback selector. */
export async function selectSlideReference(dialog){
  const group=dialog.getByRole('group',{name:'Align and distribute',exact:true});
  assert.equal(await group.count(),1,'Expected unique Align and distribute group');
  const control=group.getByRole('combobox');
  assert.equal(await control.count(),1,'Expected unique reference combobox');
  const options=await control.locator('option').evaluateAll(nodes=>nodes.map(o=>({value:o.value,text:o.textContent})));
  assert.deepEqual(options,[{value:'selectie',text:'Selection'},{value:'dia',text:'Slide'}],'Unexpected reference options');
  const before=await control.inputValue();assert.equal(before,'selectie','Reference baseline must be Selection');
  const selected=await control.selectOption('dia');assert.deepEqual(selected,['dia'],'Unexpected UI selection result');
  const after=await control.inputValue();assert.equal(after,'dia','Slide reference readback failed');
  return {group:'Align and distribute',options,before,selected,after};
}
