"""Linux desktop MCP acceptance. Run inside a fresh dbus-run-session and Xvfb."""
import json
from pathlib import Path
import queue
import shutil
import subprocess
import sys
import tempfile
import threading
import time

def main():
    binary = Path(sys.argv[1]).resolve()
    root = Path(__file__).resolve().parents[1]
    manifest = json.loads((root / "public/mcp-tools.json").read_text())
    with tempfile.TemporaryDirectory() as work:
        source = Path(work) / "MCP.docx"
        shutil.copy(root / "public/templates/nieuw.docx", source)
        with subprocess.Popen([binary, "--mcp-stdio", source], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                              text=True, encoding="utf-8") as app:
            replies = queue.Queue()
            def read():
                for line in app.stdout:
                    replies.put(line)
                replies.put(None)
            threading.Thread(target=read, daemon=True).start()
            counter = 0
            def request(method, params=None):
                nonlocal counter
                counter += 1
                msg = {"jsonrpc": "2.0", "id": counter, "method": method, "params": params or {}}
                app.stdin.write(json.dumps(msg) + "\n")
                app.stdin.flush()
                line = replies.get(timeout=90)
                if line is None:
                    raise RuntimeError(f"Desktop stdio closed before {method}")
                result = json.loads(line)
                assert result["id"] == counter and "error" not in result, result
                return result["result"]
            def tool(name, args=None):
                result = request("tools/call", {"name": name, "arguments": args or {}})
                assert not result.get("isError"), result
                return json.loads(result["content"][0]["text"])
            try:
                assert request("initialize", {"protocolVersion": "2025-11-25"})["capabilities"]["tools"] == {}
                app.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
                app.stdin.flush()
                assert request("tools/list")["tools"] == manifest
                deadline = time.monotonic() + 60
                while time.monotonic() < deadline:
                    if tool("office_stand").get("alineas", 0):
                        break
                    time.sleep(.2)
                else:
                    raise RuntimeError("The active Writer document was not ready")
                tool("office_tekst_invoegen", {"tekst": "Desktop MCP proof"})
                assert "Desktop MCP proof" in json.dumps(tool("office_tekst_lezen"))
                assert tool("office_zoeken", {"zoek": "Desktop MCP proof"})["matches"]
                tool("office_undo")
                assert not tool("office_zoeken", {"zoek": "Desktop MCP proof"})["matches"]
                print("PASS native stdio manifest, actual Writer edit, search and undo")
            finally:
                app.stdin.close()
                try:
                    app.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    app.terminate()

if __name__ == "__main__":
    main()
