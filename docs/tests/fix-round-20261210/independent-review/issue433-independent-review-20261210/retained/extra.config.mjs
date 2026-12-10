import {defineConfig} from 'vitest/config';
export default defineConfig({cacheDir:'.local/review-433/vite-cache',test:{maxWorkers:1,fileParallelism:false,cache:false,setupFiles:['src/i18n/testopzet.ts'],include:['src/tekst/bewerken/plakintentie.test.ts','src/lint/sneltoetsen.test.ts','.local/review-433/additional.test.ts']}});
