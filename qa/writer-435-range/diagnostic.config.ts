import { defineConfig } from "vite";
import basis from "../../vite.config";
import { observeExistingPasteReads } from "./observe.mjs";

// Separate research build. Normal production/release config does not import this file.
export default defineConfig({
  ...basis,
  plugins: [
    ...(basis.plugins ?? []),
    {
      name: "writer-435-existing-read-observer",
      enforce: "pre",
      transform(code, id) {
        if (id.replaceAll("\\", "/").endsWith("/src/tekst/bewerken/TekstBewerken.tsx"))
          return observeExistingPasteReads(code);
      },
    },
  ],
  build: { ...basis.build, outDir: ".local/dist-435-diagnostic", sourcemap: true },
});
