// Default: source checks only. Explicit --run and integration request required.
// No builds, downloads, CI dispatch, native input or clipboard operations.
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { inspectPreparation, validateSource, sha256, git, errorEvidence } from './contract.mjs';
import { resolveRuntimeTools, resourceLedger } from './module-contract.mjs';
import { validatePreludeSource } from './prelude.mjs';

export function parseCLI(args) {
  const allowed = ['--appRoot', '--dist', '--receipt', '--route', '--output', '--stopAtUTC', '--request'];
  if (!args.length) return { run: false };
  assert.equal(args[0], '--run', 'Execution requires explicit --run');
  const result = { run: true };
  for (let i = 1; i < args.length; i += 2) {
    assert(allowed.includes(args[i]) && args[i + 1] && !args[i + 1].startsWith('--'), 'Unknown/missing CLI argument');
    assert(!(args[i].slice(2) in result), 'Duplicate argument');
    result[args[i].slice(2)] = args[i + 1];
  }
  for (const key of allowed) assert(result[key.slice(2)], `Missing ${key}`);
  for (const key of ['appRoot', 'dist', 'receipt', 'output', 'request']) assert(isAbsolute(result[key]), `${key} must be absolute`);
  assert(['/', '/office/'].includes(result.route), 'Unsupported browser route');
  assert(/^2026-12-10T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(result.stopAtUTC), 'Explicit current-day UTC stop required');
  return result;
}

export function validateRunRequest(request, cli, now = Date.now()) {
  assert.equal(request.enabled, true);
  assert.equal(request.allowBrowser, true);
  for (const key of ['allowBuild', 'allowNative', 'allowMain', 'allowPublish']) assert.equal(request[key], false);
  assert.match(request.appCommit ?? '', /^[a-f0-9]{40}$/);
  assert.match(request.appTree ?? '', /^[a-f0-9]{40}$/);
  assert.match(request.qaCommit ?? '', /^[a-f0-9]{40}$/);
  for (const key of ['route', 'stopAtUTC', 'appRoot', 'dist', 'receipt', 'output']) assert.equal(request[key], cli[key]);
  assert.match(request.receiptSha256 ?? '', /^[a-f0-9]{64}$/);
  assert(Number.isInteger(request.maxDurationMs) && request.maxDurationMs >= 30000 && request.maxDurationMs <= 8 * 60000);
  assert(/^2026-12-10T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(request.stopAtUTC), 'Current-day UTC stop required at runtime');
  const stop = Date.parse(request.stopAtUTC);
  assert(Number.isFinite(stop) && stop <= Date.parse('2026-12-10T14:45:00Z'), 'Hard user stop is 15:45 CET');
  const remaining = Math.min(stop - now, request.maxDurationMs);
  assert(Number.isFinite(remaining) && remaining >= 30000, 'Expired/insufficient absolute work budget');
  return remaining;
}

async function main() {
  const cli = parseCLI(process.argv.slice(2));
  if (!cli.run) { console.log(JSON.stringify(await inspectPreparation(), null, 2)); return; }
  const started = Date.now();
  const requestBytes = await readFile(cli.request), request = JSON.parse(requestBytes);
  const budget = validateRunRequest(request, cli, started);
  await mkdir(cli.output, { recursive: false }); // Do not overwrite or reuse proof.
  const report = { status: 'FAIL', startedAt: new Date(started).toISOString(), requestSha256: sha256(requestBytes), cleanup: { browser: null, server: null }, resources: resourceLedger(), native: 'NOTRUN', caseExecution: 'NOT_STARTED' };
  let browser, server, deadline;
  const remaining = () => started + budget - 15000 - Date.now();
  try {
    assert.equal(sha256(await readFile(cli.receipt)), request.receiptSha256, 'Exact root-provided build receipt');
    assert.equal(git('status', '--porcelain').toString().trim(), '', 'QA source must be committed and clean');
    assert.equal(git('rev-parse', 'HEAD').toString().trim(), request.qaCommit, 'Exact reviewed QA source');
    const { verifyBuildReceipt } = await import(pathToFileURL(join(cli.appRoot, 'scripts/writer-proefbuild.mjs')));
    const options = { cwd: cli.appRoot, outDir: cli.dist, route: cli.route, receiptPath: cli.receipt };
    const build = await verifyBuildReceipt(options);
    assert.equal(build.source, request.appCommit);
    assert.equal(build.tree, request.appTree);
    const contract = JSON.parse(await readFile(new URL('./source-contract.json', import.meta.url)));
    validateSource(contract, path => execFileSync('git', ['show', `${build.source}:${path}`], { cwd: cli.appRoot }));
    const preludeSource = JSON.parse(await readFile(new URL('./prelude-source.json', import.meta.url)));
    validatePreludeSource(preludeSource, build, path => execFileSync('git', ['show', `${build.source}:${path}`], { cwd: cli.appRoot }));
    const require = createRequire(join(cli.appRoot, 'package.json'));
    const viteNamespace = await import(pathToFileURL(require.resolve('vite')));
    const playwrightNamespace = await import(process.env.OOS_PLAYWRIGHT_MODULE ? pathToFileURL(resolve(process.env.OOS_PLAYWRIGHT_MODULE)) : pathToFileURL(require.resolve('playwright')));
    const { preview, chromium, exportPaths } = resolveRuntimeTools(viteNamespace, playwrightNamespace);
    report.toolingExports = exportPaths; // Assert both functions before either start attempt.
    assert(remaining() > 0, 'Budget exhausted before launch');
    let expired = false;
    deadline = setTimeout(() => {
      expired = true;
      if (browser) {
        report.resources.browser.closeAttempted = true;
        void browser.close().then(() => { report.resources.browser.closed = true; }).catch(e => {
          report.resources.browser.closed = false; report.deadlineCloseError = String(e); report.deadlineCloseErrorDetail = errorEvidence(e);
        });
      }
    }, remaining());
    report.resources.server.attempted = true;
    server = await preview({ root: cli.appRoot, configFile: false, base: cli.route, build: { outDir: cli.dist }, preview: { host: '127.0.0.1', port: 0, open: false } });
    report.resources.server.created = true;
    assert(!expired && remaining() > 0);
    report.resources.browser.attempted = true;
    browser = await chromium.launch({ headless: true, timeout: Math.min(15000, remaining()) });
    report.resources.browser.created = true;
    assert(!expired && remaining() > 0);
    const binding = { appCommit: build.source, appTree: build.tree, qaCommit: git('rev-parse', 'HEAD').toString().trim(),
      productionInventoryVerified: true, productionInventorySha256: sha256(Buffer.from(JSON.stringify(build.files))),
      fixtures: Object.fromEntries(['docx', 'xlsx', 'pptx'].map(ext => [ext, contract.files.find(f => f.path === `public/templates/nieuw.${ext}`)])) };
    const { runDialogCases } = await import('./browser-cases.mjs');
    report.caseExecution = 'ATTEMPTED';
    report.cases = await runDialogCases({ browser, appRoot: cli.appRoot, baseURL: `http://127.0.0.1:${server.httpServer.address().port}${cli.route}`, outputDir: cli.output, binding });
    report.caseExecution = 'COMPLETED';
    assert(!expired && remaining() > 0, 'Absolute budget exhausted');
    await verifyBuildReceipt(options);
    assert(!expired && remaining() > 0, 'Budget exhausted during final build verification');
    report.status = 'PASS';
  } catch (error) { report.error = String(error); report.errorDetail = errorEvidence(error); process.exitCode = 1; }
  finally {
    clearTimeout(deadline);
    if (browser) { report.resources.browser.closeAttempted = true; try { await browser.close(); report.cleanup.browser = true; report.resources.browser.closed = true; } catch (e) { report.cleanup.browser = false; report.resources.browser.closed = false; report.cleanup.browserError = String(e); report.cleanup.browserErrorDetail = errorEvidence(e); process.exitCode = 1; } }
    if (server) { report.resources.server.closeAttempted = true; try { await server.close(); report.cleanup.server = true; report.resources.server.closed = true; } catch (e) { report.cleanup.server = false; report.resources.server.closed = false; report.cleanup.serverError = String(e); report.cleanup.serverErrorDetail = errorEvidence(e); process.exitCode = 1; } }
    if (Object.values(report.cleanup).includes(false)) report.status = 'FAIL';
    report.finishedAt = new Date().toISOString();
    await writeFile(join(cli.output, 'runner-report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
