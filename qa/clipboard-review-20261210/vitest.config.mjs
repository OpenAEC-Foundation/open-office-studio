// Explicit review-only RED reproducer. No root configuration/criteria changes.
import { mergeConfig } from 'vitest/config';
import sourceConfig from '../../vite.config.ts';
export default mergeConfig(sourceConfig, {
  test: { include: ['qa/clipboard-review-20261210/*.repro.ts'] },
});
