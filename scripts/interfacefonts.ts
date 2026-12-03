import type { Plugin } from "vite";

/** De ondersteunde webviews laden WOFF2. Laat een losse WOFF-bron ongemoeid. */
export function interfacefonts(): Plugin {
  return {
    name: "interfacefonts-woff2",
    enforce: "pre",
    transform(code, id) {
      if (!/\/@fontsource\/(inter|space-grotesk)\/[^/]+\.css$/.test(id)) return;
      return code.replace(
        /(url\((\.\/files\/[\w-]+)\.woff2\) format\('woff2'\)),\s*url\(\2\.woff\) format\('woff'\)/g,
        "$1",
      );
    },
  };
}
