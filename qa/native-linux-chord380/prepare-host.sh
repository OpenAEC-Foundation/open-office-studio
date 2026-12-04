#!/usr/bin/env bash
set -euo pipefail
# Allocation/source/asset/whole-DEB verification must precede package installation.
test "$(. /etc/os-release; echo "$ID/$VERSION_ID")" = ubuntu/22.04
python3 -B qa/native-linux-chord380/intake.py
sudo apt-get update
sudo apt-get install -y --no-install-recommends libwebkit2gtk-4.1-0 webkit2gtk-driver xvfb dbus-x11
cargo install tauri-driver --version 2.1.0 --locked --root "$OOS_DRIVER_INSTALL_ROOT"
echo "$OOS_DRIVER_INSTALL_ROOT/bin" >> "$GITHUB_PATH"
package=$(python3 -c 'import json;print(json.load(open(".local/linux-chord380-input/verified.json"))["package"])')
sudo apt-get install -y --no-install-recommends "$package"
chmod 755 qa/native-linux-chord380/launcher.py
