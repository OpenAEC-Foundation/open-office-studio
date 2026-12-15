import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const app = 'e482327ef97da7eded8a8ae98698a02f729b9abe';
const git = (...args) => execFileSync('git', ['-c', `safe.directory=${root}`, ...args], { encoding: 'utf8' }).trim();
const gitBytes = path => execFileSync('git', ['-c', `safe.directory=${root}`, 'show', `${app}:${path}`]);
const output = '.local/performance-audit-20261215';
mkdirSync(output, { recursive: true });
const installedRoot = process.env.OOS_AUDIT_DEPENDENCIES ?? root; // Reuse a frozen install; this script never installs dependencies.
const require = createRequire(`${installedRoot}/package.json`);
const ts = require('typescript');
const { unzipSync, zipSync, strFromU8, strToU8 } = require('fflate');
const sha = b => createHash('sha256').update(b).digest('hex');
const sourcePath = 'src/tekst/navigator/engine.ts';
const candidateCommit = 'f8687bf94a09c60413b452e642af52d51a36728a';
const baselineSource = gitBytes(sourcePath).toString();
const source = execFileSync('git', ['-c', `safe.directory=${root}`, 'show', `${candidateCommit}:${sourcePath}`]).toString();
assert.equal(sha(Buffer.from(readFileSync(sourcePath, 'utf8').replaceAll('\r\n', '\n'))), sha(Buffer.from(source.replaceAll('\r\n', '\n'))), 'Worktree Navigator source differs from candidate');
function compileLookup(text) {
  const ast = ts.createSourceFile(sourcePath, text, ts.ScriptTarget.Latest, true);
  const declaration = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'kopBijAlinea');
  assert.ok(declaration);
  const isolatedFunction = declaration.getText(ast);
  const javascript = ts.transpileModule(isolatedFunction, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const context = { exports: {}, engine: ref => ({ sessie: ref.session }) };
  vm.runInNewContext(javascript, context, { timeout: 1000 });
  assert.equal(typeof context.exports.kopBijAlinea, 'function');
  return { lookup: context.exports.kopBijAlinea, isolatedFunctionSha256: sha(Buffer.from(isolatedFunction)) };
}
const methods = { baseline: compileLookup(baselineSource), candidate: compileLookup(source) };

const dist = `${installedRoot}/node_modules/@betteroffice/docx/dist`;
const { preloadEditWasm } = await import(pathToFileURL(`${dist}/wasm-edit.mjs`).href);
const wasmPath = 'vendor/tekstengine/docx_edit_bg.wasm';
const wasm = readFileSync(wasmPath);
assert.equal(git('hash-object', wasmPath), git('rev-parse', `${app}:${wasmPath}`));
assert.equal(sha(readFileSync('public/templates/nieuw.docx')), sha(gitBytes('public/templates/nieuw.docx')));
await preloadEditWasm(await WebAssembly.compile(wasm));
const { createYrsSession } = await import(pathToFileURL(`${dist}/yrs/index.mjs`).href);
const packageMetadata = JSON.parse(readFileSync(`${dist}/../package.json`));
assert.equal(packageMetadata.version, '0.5.1');

const template = readFileSync('public/templates/nieuw.docx');
const results = [];
for (const count of [600, 3000]) {
  const zip = unzipSync(template);
  const xml = strFromU8(zip['word/document.xml']);
  const section = xml.match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/)?.[0] ?? '';
  const paragraph = i => `<w:p><w:r><w:t>Paragraph ${i}. ${'Fixed synthetic audit text. '.repeat(12)}</w:t></w:r></w:p>`;
  zip['word/document.xml'] = strToU8(xml.replace(/<w:body>[\s\S]*<\/w:body>/,
    `<w:body>${Array.from({ length: count }, (_, i) => paragraph(i)).join('')}${section}</w:body>`));
  const bytes = zipSync(zip, { mtime: new Date('2000-01-01T00:00:00Z') });
  writeFileSync(`${output}/synthetic-${count}.docx`, bytes);
  const session = await createYrsSession();
  try {
    session.openDocx(bytes, true);
    const versionBeforeReads = session.version();
    const paragraphs = session.paragraphs('body');
    assert.equal(paragraphs.length, count);
    const headings = paragraphs.filter((_, i) => i % 100 === 0).map(p => ({ paraId: p.paraId }));
    const spans = session.paragraphSpans('body');
    assert.deepEqual(spans.map(p => p.paraId), paragraphs.map(p => p.paraId));
    let paragraphReads = 0, spanReads = 0, paragraphRecords = 0, spanRecords = 0;
    const wrapped = new Proxy(session, {
      get(target, key) {
        if (key === 'paragraphs') return (...args) => { const rows = target.paragraphs(...args); paragraphReads++; paragraphRecords += rows.length; return rows; };
        if (key === 'paragraphSpans') return (...args) => { const rows = target.paragraphSpans(...args); spanReads++; spanRecords += rows.length; return rows; };
        const value = Reflect.get(target, key, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    const ref = { session: wrapped };
    const target = paragraphs.at(-1).paraId;
    for (const [runIndex, method] of ['baseline','candidate','candidate','baseline'].entries()) {
      const { lookup } = methods[method];
      for (let i = 0; i < 3; i++) assert.equal(lookup(ref, target, headings), headings.at(-1).paraId);
      paragraphReads = spanReads = paragraphRecords = spanRecords = 0;
      const samples = [];
      for (let i = 0; i < 30; i++) {
        const start = performance.now();
        assert.equal(lookup(ref, target, headings), headings.at(-1).paraId);
        samples.push(performance.now() - start);
      }
      assert.equal(paragraphReads, method === 'baseline' ? 30 : 0);
      assert.equal(spanReads, method === 'candidate' ? 30 : 0);
      const ordered = [...samples].sort((a, b) => a - b);
      results.push({ method, runIndex, paragraphs: count, fixtureBytes: bytes.length, fixtureSha256: sha(bytes),
        nativeParagraphCalls: paragraphReads, nativeSpanCalls: spanReads, lookups: 30,
        paragraphRecordsReturned: paragraphRecords, spanRecordsReturned: spanRecords,
        p50Ms: ordered[14], p95Ms: ordered[28], maxMs: ordered.at(-1), totalMs: samples.reduce((a,b) => a+b, 0),
        samplesMs: samples, headingResultExact: true, paragraphSpanOrderMatchesThisFixture: true,
        versionBeforeReads, versionAfterReads: session.version() });
      assert.equal(session.version(), versionBeforeReads);
    }
  } finally { session.destroy(); }
}
const result = {
  kind: 'ISOLATED_WRITER_NAVIGATOR_ABBA_COMPARISON', source: app, tree: git('rev-parse', `${app}^{tree}`), candidateCommit, candidateTree: git('rev-parse', `${candidateCommit}^{tree}`), checkoutHead: git('rev-parse', 'HEAD'),
  sourcePath, baselineSourceSha256: sha(Buffer.from(baselineSource)), candidateSourceSha256: sha(Buffer.from(source)), functions: Object.fromEntries(Object.entries(methods).map(([name,value]) => [name, {isolatedFunctionSha256: value.isolatedFunctionSha256}])), lockfileSha256: sha(readFileSync('pnpm-lock.yaml')),
  wasmPath, wasmSha256: sha(wasm), sdkVersion: packageMetadata.version, sdkPath: dist,
  sdkEntrySha256: sha(readFileSync(`${dist}/yrs/index.mjs`)),
  sdkSupportingFiles: ['wasm-edit.mjs'].map(path => ({ path, sha256: sha(readFileSync(`${dist}/${path}`)) })),
  node: process.version, platform: process.platform,
  generator: 'Synthetic one-story DOCX; every 100th paragraph ID supplied as heading to lookup; no UI/real files',
  results, limitations: ['Isolated exact source function with real current vendor edit-WASM; not a full app or platform acceptance',
    'No real key events, native GUI, throttled CPU, weak-PC or overall responsiveness measurement',
    'No cache is introduced; ID-order assertions cover these fixtures plus separately recorded real-engine regressions',
    'Only the selected lookup is compared; no claim that Navigator is the dominant whole-app cost'],
};
writeFileSync('.local/performance-audit-20261215/comparison-result.json', JSON.stringify(result, null, 2)+'\n');
console.log(JSON.stringify({ kind: result.kind, source: result.source, results: results.map(({samplesMs,...r}) => r) }));
