/** Controleer de echte bouwguard op tijdelijke bestanden; vendor en npm blijven intact. */
import { mkdtempSync, mkdirSync, copyFileSync, symlinkSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import ts from 'typescript';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const proef = mkdtempSync(join(tmpdir(), 'office-tekstkern-'));
const groepen = [];
try {
  for (const map of ['scripts', 'patches', 'vendor/tekstengine']) mkdirSync(join(proef, map), { recursive: true });
  symlinkSync(join(repo, 'node_modules'), join(proef, 'node_modules'), 'dir');
  for (const naam of ['nootnummering', 'digestcache', 'basistoestand']) {
    for (const ext of ['json', 'patch']) copyFileSync(join(repo, `patches/tekstengine-${naam}.${ext}`), join(proef, `patches/tekstengine-${naam}.${ext}`));
  }
  for (const kern of ['docx_edit', 'docx_layout']) symlinkSync(join(repo, `vendor/tekstengine/${kern}_bg.wasm`), join(proef, `vendor/tekstengine/${kern}_bg.wasm`));
  const bron = readFileSync(join(repo, 'scripts/tekstengine-compatibiliteit.ts'), 'utf8');
  const uitvoer = ts.transpileModule(bron, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
  const ingang = join(proef, 'scripts/guard.mjs');
  writeFileSync(ingang, uitvoer);
  const { controleerNootKern: controleer } = await import(pathToFileURL(ingang).href);
  controleer(); groepen.push('actieve bronketen, kernen en interfaces');
  function afwijking(laag, sleutel, waarde, fout) {
    const pad = join(proef, `patches/tekstengine-${laag}.json`);
    const origineel = readFileSync(pad);
    try {
      writeFileSync(pad, JSON.stringify({ ...JSON.parse(origineel), [sleutel]: waarde }));
      assert.throws(controleer, fout, `${laag}: ${sleutel}`);
      groepen.push(`${laag}: ${sleutel} geweigerd`);
    } finally { writeFileSync(pad, origineel); }
  }
  for (const laag of ['digestcache', 'basistoestand']) {
    const fout = laag === 'digestcache' ? /digestcache wijkt af/ : /basistoestand wijkt af/;
    const sleutels = ['bronCommit', 'bronarchiefSha256', 'nootpatchSha256', 'basisWasmSha256', 'patchSha256'];
    if (laag === 'basistoestand') sleutels.push('digestcachePatchSha256');
    for (const sleutel of sleutels) afwijking(laag, sleutel, 'afwijkend', fout);
    const pad = join(proef, `patches/tekstengine-${laag}.patch`);
    const origineel = readFileSync(pad);
    try { writeFileSync(pad, Buffer.concat([origineel, Buffer.from('\n')])); assert.throws(controleer, fout); }
    finally { writeFileSync(pad, origineel); }
    groepen.push(`${laag}: gewijzigde patchbytes geweigerd`);
  }
  afwijking('digestcache', 'wasmSha256', 'afwijkend', /basistoestand wijkt af/);
  afwijking('digestcache', 'actiefInProduct', false, /basistoestand wijkt af/);
  afwijking('basistoestand', 'wasmSha256', 'afwijkend', /kern of oorspronkelijke engine wijkt af/);
  afwijking('basistoestand', 'actiefInProduct', false, /kern of oorspronkelijke engine wijkt af/);
  controleer();
  console.log(JSON.stringify({ geslaagd: true, groepen }, null, 2));
} finally { rmSync(proef, { recursive: true, force: true }); }
