import type { PresentationHandle, SlideSnapshot } from "@betteroffice/pptx";
import { diaTitel } from "../presentatie/diatitel";

type Lezer = Pick<PresentationHandle, "version" | "snapshot">;
const gemeld = new WeakMap<Lezer, { versie: string; titels: string[] }>();

/** De editor heeft deze snapshot al gelezen; de statusbalk hoeft dat niet te herhalen. */
export function noteerDias(
  bron: Lezer | null | undefined,
  dias: readonly SlideSnapshot[],
) {
  if (!bron) return;
  try {
    gemeld.set(bron, { versie: bron.version(), titels: dias.map(diaTitel) });
  } catch {
    /* Een vervangen editor kan intussen zijn opgeruimd. */
  }
}

/** Bewaar alleen korte titels, zonder de werkelijke diasnapshots vast te houden. */
export class DiaTelling {
  private versie: string | null = null;
  private titels: string[] = [];

  constructor(private readonly bron: Lezer) {}

  lees() {
    const versie = this.bron.version();
    const bekend = gemeld.get(this.bron);
    if (bekend?.versie === versie) {
      this.versie = versie;
      this.titels = bekend.titels;
    }
    if (versie !== this.versie) {
      this.titels = this.bron.snapshot().slides.map(diaTitel);
      this.versie = versie;
    }
    return this.titels.length;
  }

  titel(index: number) {
    return this.titels[index] ?? "";
  }
}
