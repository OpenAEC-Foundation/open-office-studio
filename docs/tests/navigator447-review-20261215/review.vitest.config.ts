import base from "../../../vite.config";
import { mergeConfig } from "vitest/config";
export default mergeConfig(base, {
  cacheDir: ".local/navigator447-review/vite-cache",
  test: { cache: false, maxWorkers: 1 },
});
