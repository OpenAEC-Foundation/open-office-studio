import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sequentialOrder, expectedNext } from './browser-cases.mjs';

const control = type => ({ tag: 'INPUT', type, tabIndex: 0, radio: null });
const radio = (checked, extra = {}) => ({ ...control('radio'), radio: { name: 'synthetic-format', checked, formOwner: -1, documentRoot: true, peersInsideDialog: true, peerCount: 8, peerCheckedCount: 1, checkedEligible: true, ...extra } });
const fixture = () => [control('text'), radio(true), ...Array.from({ length: 7 }, () => radio(false)), control('checkbox'), control('checkbox'), { ...control('button'), tag: 'BUTTON' }, { ...control('button'), tag: 'BUTTON' }];
test('modeled exact Q3 shape: preserve 13 raw controls; sequential checked-group index 1 then checkbox 9', () => {
  const nodes = fixture(), before = structuredClone(nodes), order = sequentialOrder(nodes, 'native-save-as-radios');
  assert.deepEqual(order, [0, 1, 9, 10, 11, 12]);
  assert.equal(order[expectedNext(order.length, 0, 1, false)], 1);
  assert.equal(order[expectedNext(order.length, 0, 2, false)], 9);
  assert.equal(order[expectedNext(order.length, 0, 1, true)], 12);
  assert.deepEqual(nodes, before, 'No raw observations changed');
});
test('custom explicit-controls policy preserves every raw candidate and rejects unknown policy', () => {
  assert.deepEqual(sequentialOrder(fixture(), 'explicit-controls'), Array.from({ length: 13 }, (_, i) => i));
  assert.throws(() => sequentialOrder(fixture(), 'guess'));
});
test('missing/ambiguous/ineligible selected radio or open/cross-tree group is never collapsed', () => {
  for (const extra of [{ name: '' }, { peerCheckedCount: 0 }, { peerCheckedCount: 2 }, { checkedEligible: false }, { peersInsideDialog: false }, { documentRoot: false }, { formOwner: NaN }, { peerCount: 0 }, { checked: 'true' }]) {
    const nodes = fixture(); nodes[1].radio = { ...nodes[1].radio, ...extra };
    assert.throws(() => sequentialOrder(nodes, 'native-save-as-radios'));
  }
  for (const checked of [false, true]) {
    const nodes = fixture(); nodes[checked ? 2 : 1].radio.checked = checked;
    assert.throws(() => sequentialOrder(nodes, 'native-save-as-radios'));
  }
});
test('different form ownership/name, inconsistent group count, positive tabindex and forged radio tag stop', () => {
  for (const change of [n => { n[1].radio.formOwner = 0; }, n => { n[1].radio.name = 'other'; }, n => { n[2].radio.peerCount = 99; }, n => { n[2].tabIndex = 1; }, n => { n[2].tag = 'BUTTON'; }]) {
    const nodes = fixture(); change(nodes); assert.throws(() => sequentialOrder(nodes, 'native-save-as-radios'));
  }
});
