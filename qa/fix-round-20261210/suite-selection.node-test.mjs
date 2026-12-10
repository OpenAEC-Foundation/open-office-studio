import test from 'node:test';
import assert from 'node:assert/strict';
import { selectedSuites } from './run-browser-round.mjs';
test('default keeps all four suites and explicit remainder reuses Writer without rerunning it', () => {
  assert.deepEqual(selectedSuites(), ['writer433', 'dialogs', 'paste', 'presentation']);
  assert.deepEqual(selectedSuites('remaining-ui'), ['dialogs', 'paste', 'presentation']);
  assert.deepEqual(selectedSuites('dialogs-presentation'), ['dialogs', 'presentation']);
  assert.deepEqual(selectedSuites('presentation-only'), ['presentation']);
});
test('no arbitrary suite omission or unknown scope is accepted', () => {
  for (const scope of ['', 'writer-only', 'paste', 'remaining-ui,writer433', null]) assert.throws(() => selectedSuites(scope));
});
