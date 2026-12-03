import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { maakAppTools } from "./appTools";

export async function verbindDesktopAssistent() {
  const tools = maakAppTools();
  await listen<{ nummer: number; naam: string; args: Record<string, unknown> }>("office-mcp-call", async ({ payload }) => {
    let resultaat;
    try {
      resultaat = { value: await tools.run(payload.naam, payload.args) };
    } catch (e) {
      resultaat = { error: e instanceof Error ? e.message : String(e) };
    }
    await invoke("mcp_antwoord", { nummer: payload.nummer, resultaat });
  });
  await invoke("mcp_gereed");
}
