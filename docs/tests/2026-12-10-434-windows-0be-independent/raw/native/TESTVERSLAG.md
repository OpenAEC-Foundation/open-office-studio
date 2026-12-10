# Windows #434 — PR436 subset

Exact source `0be1dd258d75c10cc030fa4bc3d7ecc304bc0300`, producer 48531487600/a1, Windows job 149099758238.

Both large-metadata ODS/ODP cases passed within the copy-safety scope. Actual Open showed an editable untitled XLSX/PPTX copy and preservation warning. Actual Ctrl+S and native Save As wrote new files. Independent ZIP/XML checks found A1=42 and slide text “Preserve masters”. Both original SHA-256 values and mtimes remained unchanged. After normal exit, a new process reopened both outputs with the expected visible contents. Both owned process handles observed ExitCode 0.

Own test windows are absent and the Computer Use kernel was reset. Yellow-border disappearance was not independently confirmed. No master/chart-fidelity, clipboard, performance, other-platform or stable-release claim is made. Original timed-out process watch is retained beside the final successful exit observation.
