import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { targetKey, MANIFEST } from "./voorbereiden-kantoorruntime.mjs";
import { studioConfig } from "./studio-config.mjs";

describe("meegeleverde conversieruntime (#30)", () => {
  it("kiest bij crossbuilds de Tauri-doelarchitectuur in plaats van de host", () => {
    expect(
      targetKey(
        { TAURI_ENV_PLATFORM: "darwin", TAURI_ENV_ARCH: "x86_64" },
        "darwin",
        "arm64",
      ),
    ).toBe("darwin-x64");
    expect(
      targetKey(
        { TAURI_ENV_PLATFORM: "windows", TAURI_ENV_ARCH: "aarch64" },
        "win32",
        "x64",
      ),
    ).toBe("win32-arm64");
    expect(() => targetKey({}, "linux", "riscv64")).toThrow(
      "No pinned office runtime",
    );
  });

  it("pint alle distributies en bijbehorende bronnen op HTTPS en SHA-256", () => {
    for (const asset of [
      ...Object.values(MANIFEST.targets),
      ...MANIFEST.sourceArchives,
      MANIFEST.tools.lessmsi,
    ]) {
      expect(new URL(asset.url).protocol).toBe("https:");
      expect(asset.sha256).toMatch(/^[a-f0-9]{64}$/);
    }
    expect(Object.keys(MANIFEST.targets)).toEqual(
      expect.arrayContaining(["win32-x64", "linux-x64", "darwin-arm64"]),
    );
  });

  it("houdt de converter buiten alle standaardinstallers en bouwhooks", async () => {
    const lees = (pad) => JSON.parse(readFileSync(pad, "utf8"));
    const configs = [
      ...["", ".linux", ".windows", ".macos"].map(platform =>
        lees(`src-tauri/tauri${platform}.conf.json`)),
      lees("apps/database-studio/src-tauri/tauri.conf.json"),
    ];
    for (const platform of ["linux", "win32", "darwin"])
      for (const naam of ["writer", "spreadsheet", "presentation", "email", "notition"])
        configs.push(await studioConfig(naam, platform));
    for (const config of configs)
      expect(JSON.stringify(config)).not.toMatch(/kantoorruntime|libreoffice|soffice/i);
  });
});
