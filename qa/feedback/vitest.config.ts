import { defineConfig } from "vitest/config";
export default defineConfig({
  cacheDir: ".local/feedback-unit-cache",
  test: { environment: "node", include: ["src/feedback/service.test.ts"], maxWorkers: 2 },
});
