#!/usr/bin/env bash
set -euo pipefail
# This whole phase runs beneath budget.py's original-job +7min timeout.
test "$(. /etc/os-release; echo "$ID/$VERSION_ID")" = ubuntu/22.04
node -e 'if(Number(process.versions.node.split(".")[0])<20)process.exit(1)'
sudo apt-get update
sudo apt-get install -y --no-install-recommends xclip=0.13-2 xvfb dbus-x11
dbus-run-session -- xvfb-run -a node scripts/qa-linux-candidate-482/clipboard.mjs --precheck .local/clipboard-precheck.json
python3 -B scripts/qa-linux-candidate-482/intake.py
sudo apt-get install -y --no-install-recommends libwebkit2gtk-4.1-0 webkit2gtk-driver
cargo install tauri-driver --version 2.1.0 --locked --root "$OOS_DRIVER_INSTALL_ROOT"
echo "$OOS_DRIVER_INSTALL_ROOT/bin" >> "$GITHUB_PATH"
package=$(python3 -c 'import json;print(json.load(open(".local/linux-candidate-482-input/verified.json"))["package"])')
sudo apt-get install -y --no-install-recommends "$package"
chmod 755 scripts/qa-linux-candidate-482/launcher.py
