import {mergeConfig,defineConfig} from 'vitest/config';
import base from '../vite.config.ts';
// Separate diagnostic entry: the intentionally red before-fix regression is not
// silently added to the standard test glob or product intake.
export default mergeConfig(base,defineConfig({test:{include:['scripts/bookmark-coordinate-adapter-20261130.probe.mjs']}}));
