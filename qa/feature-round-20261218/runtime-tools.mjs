import assert from 'node:assert/strict';

function exportValue(namespace, name) {
  const named = namespace?.[name], fallback = namespace?.default?.[name];
  assert(!(named != null && fallback != null && named !== fallback), `Ambiguous tooling export ${name}`);
  return named != null ? { value: named, path: name } : { value: fallback, path: `default.${name}` };
}

// Resolving exports is passive: no preview server or browser is started here.
export function resolveRuntimeTools(viteNamespace, playwrightNamespace) {
  const preview = exportValue(viteNamespace, 'preview');
  const chromium = exportValue(playwrightNamespace, 'chromium');
  assert.equal(typeof preview.value, 'function', 'Vite preview must be an actual function');
  assert(chromium.value && typeof chromium.value.launch === 'function', 'Playwright chromium.launch must be an actual function');
  return { preview: preview.value, chromium: chromium.value, exportPaths: { vite: preview.path, playwright: chromium.path } };
}

export function resourceLedger() {
  return Object.fromEntries(['browser', 'server'].map(name => [name, {
    attempted: false, created: false, closeAttempted: false, closed: null,
  }]));
}

/** Same named/default export qualification, without importing or starting Vite. */
export function resolveControlChromium(playwrightNamespace){const chromium=exportValue(playwrightNamespace,'chromium');assert(chromium.value&&typeof chromium.value.launch==='function','Playwright chromium.launch must be an actual function');return{chromium:chromium.value,exportPath:chromium.path};}
