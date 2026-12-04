import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

export function DocsKiezer({ bestanden, open, sluit }: {
  bestanden: { id: string; name: string; modified?: string }[];
  open: (id: string) => void;
  sluit: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useTranslation("common");
  useEffect(() => {
    const dialoog = ref.current!;
    dialoog.showModal();
    return () => dialoog.close();
  }, []);
  const namen = new Map<string, number>();
  for (const bestand of bestanden) namen.set(bestand.name, (namen.get(bestand.name) ?? 0) + 1);
  return <dialog ref={ref} className="office-dialoog" aria-label="Docs" onCancel={sluit}>
    <h2>Docs</h2>
    <ul>{bestanden.map(bestand => <li key={bestand.id}>
      <button onClick={() => open(bestand.id)}>{bestand.name}
        {namen.get(bestand.name)! > 1 && <small> · {bestand.id}</small>}
      </button>
    </li>)}</ul>
    <button onClick={sluit}>{t("cancel")}</button>
  </dialog>;
}
