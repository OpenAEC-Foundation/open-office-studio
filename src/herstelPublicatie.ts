/** Bewaart alleen zolang de herstelstand nog bij het levende document hoort. */
export async function publiceerHerstel(
  geldig: () => boolean,
  bewaar: () => Promise<void>,
  verwijder: () => Promise<void>,
): Promise<boolean> {
  if (!geldig()) return false;
  await bewaar();
  // Tijdens de schijfopdracht kan het document zijn opgeslagen of gesloten.
  if (!geldig()) {
    await verwijder();
    return false;
  }
  return true;
}
