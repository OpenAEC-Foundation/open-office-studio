// A fresh Node/Vite process per shell avoids cross-server dev-loader state.
import { execFileSync } from 'node:child_process';
const variants = process.argv.slice(2);
for (const variant of variants.length ? variants : ['office', 'writer', 'spreadsheet', 'presentation', 'email', 'notition', 'database']) {
  if (!['office', 'writer', 'spreadsheet', 'presentation', 'email', 'notition', 'database'].includes(variant)) throw Error(`Unknown shell: ${variant}`);
  execFileSync(process.execPath, ['qa/feedback/browser.mjs', `.local/feedback-browser-${variant}`], { stdio: 'inherit', env: { ...process.env, FEEDBACK_VARIANTS: variant } });
}
