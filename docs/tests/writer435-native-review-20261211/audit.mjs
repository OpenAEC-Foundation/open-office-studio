import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

// Pure independent oracle audit, never the native entry/clipboard helper.
assert(process.argv[2], 'Supply the frozen checkout containing contracts.mjs');
const modulePath = path.resolve(process.argv[2], 'qa/writer435-native-windows/contracts.mjs');
const {projection, assertCanonical} = await import(pathToFileURL(modulePath).href);
let failures = 0;
for (const name of ['valid', 'extra-tab', 'extra-break', 'inherited-bold']) {
  let accepted = false;
  try {
    assertCanonical(projection(fs.readFileSync(new URL(`./${name}.docx`, import.meta.url))));
    accepted = true;
  } catch {}
  const expected = name === 'valid';
  console.log(JSON.stringify({name, accepted, expected, passed: accepted === expected}));
  if (accepted !== expected) failures++;
}
process.exitCode = failures ? 1 : 0;
