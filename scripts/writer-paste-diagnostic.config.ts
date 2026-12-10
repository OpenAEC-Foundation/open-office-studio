import { defineConfig } from "vite";
import basis from "./app-performance.config";

// Research-only read bridge. This is never the application/release build.
export default defineConfig({
  ...basis,
  build: { ...basis.build, outDir: ".local/writer-paste-diagnostic", sourcemap: true },
});
