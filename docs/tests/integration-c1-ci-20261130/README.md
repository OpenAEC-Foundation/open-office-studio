# C1 CI result, 30 November 2026

All three workflows completed successfully on exact application commit `7d34e682694dd5c9f4afaf525abd1627863e9883`: Desktop (Windows/Linux/macOS), Database (Windows/Linux/macOS), and Voorbeeld. This is build/CI evidence; it does not replace the separate functional native tests.

The small package-report ZIPs were read and checked against official archive digests. Large Office archives were not downloaded by the coordinator: their retained central directories are range-only metadata, and consumers must verify the whole official ZIP and selected installer before input. Linux and macOS archives include Python vendor EXE data; consumers select only the allocated DEB or DMG.

The integration application commit stays frozen. This documentation branch does not change C1 or main. New #380, #27, and #401 fixes remain outside C1. No main write, tag, release, or publication is authorized. Native and remaining Database-browser results will be appended as separate evidence when available.
