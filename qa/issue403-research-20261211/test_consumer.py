"""Pure source, fixture and guard checks. No SDK/native app/browser/provisioning."""
import ast
import base64
import copy
import hashlib
import json
import pathlib
import tempfile
import unittest
from zipfile import ZipFile, ZIP_DEFLATED
import native
from policy import read_after_terminal, profile_snapshot, validate_request
from frontend import validate

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]
FIXTURE = ROOT / "tests/fixtures/presentatie-403.pptx"
sha = lambda b: hashlib.sha256(b).hexdigest()


class Contracts(unittest.TestCase):
    def test_closed_request_stops_before_file_or_native_access(self):
        with self.assertRaisesRegex(AssertionError, "Closed authority"):
            validate_request(HERE / "request.disabled.json", None, None, None, None, None, 0)

    def test_disk_read_before_terminal_denied_even_for_missing_path(self):
        with self.assertRaisesRegex(AssertionError, "before qualified terminal"):
            read_after_terminal("not-a-real-file", False, "a" * 64)

    def test_postterminal_exact_single_read_and_mismatch(self):
        with tempfile.TemporaryDirectory() as d:
            p = pathlib.Path(d) / "fixture"; p.write_bytes(b"abc")
            data, receipt = read_after_terminal(p, True, sha(b"abc"))
            self.assertEqual(data, b"abc"); self.assertLessEqual(receipt["startedNs"], receipt["finishedNs"])
            with self.assertRaisesRegex(AssertionError, "never poll/retry"):
                read_after_terminal(p, True, sha(b"changed"))

    def test_profile_requires_no_owned_app_and_is_read_only(self):
        with tempfile.TemporaryDirectory() as d:
            p = pathlib.Path(d) / "fixture"; p.write_bytes(b"abc")
            with self.assertRaises(AssertionError): profile_snapshot(d, False)
            result = profile_snapshot(d, True)
            self.assertEqual(result["files"][0]["sha256"], sha(b"abc")); self.assertEqual(p.read_bytes(), b"abc")
            self.assertFalse(result["wholeProfileAtomicSnapshot"])

    def test_only_one_driver_spawn_outside_arm_loop(self):
        tree = ast.parse((HERE / "native.py").read_text())
        loops = [n for n in ast.walk(tree) if isinstance(n, ast.For) and isinstance(n.target, ast.Tuple) and [e.id for e in n.target.elts if isinstance(e, ast.Name)] == ["armname", "history"]]
        self.assertEqual(len(loops), 1)
        self.assertFalse(any(isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr in ("Popen", "terminate", "kill") for n in ast.walk(loops[0])))
        spawns = [n for n in ast.walk(tree) if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr == "Popen"]
        self.assertEqual(len(spawns), 1)

    def test_terminal_callback_never_reads_disk(self):
        tree = ast.parse((HERE / "native.py").read_text())
        terminal = next(n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef) and n.name == "terminal")
        self.assertFalse(any(isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr in ("read_bytes", "stat", "open") for n in ast.walk(terminal)))
        saved = next(n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef) and n.name == "saved")
        self.assertLess(ast.unparse(saved).index("wait(terminal"), ast.unparse(saved).index("read_after_terminal"))

    def test_identity_frontend_positive_and_wrong_resource_rejected(self):
        index, module = b"<html/>", b"// fixture only"
        c = {"moduleLiteral": "/assets/frozen.js", "indexSha256": sha(index), "moduleSha256": sha(module), "indexBase64": base64.b64encode(index).decode()}
        v = {"ok": True, "tauri": True, "platform": "Linux x86_64", "ua": "AppleWebKit/synthetic", "windowHref": "tauri://localhost/", "indexURL": "tauri://localhost/index.html", "loadedLiteral": c["moduleLiteral"], "indexLiteral": c["moduleLiteral"], "loadedURL": "tauri://localhost" + c["moduleLiteral"], "moduleURL": "tauri://localhost" + c["moduleLiteral"]}
        validate(v, index, module, c)
        for key, wrong in [("moduleURL", "https://example.test/foreign.js"), ("loadedLiteral", "/assets/old.js"), ("tauri", False)]:
            bad = copy.deepcopy(v); bad[key] = wrong
            with self.assertRaises(AssertionError): validate(bad, index, module, c)
        with self.assertRaises(AssertionError): validate(v, index + b" ", module, c)

    def test_fixture_oracle_rejects_nontext_style_and_control_changes(self):
        native.validate_document(FIXTURE, FIXTURE, sha(FIXTURE.read_bytes()), "Een mooi woord")
        with ZipFile(FIXTURE) as z: original = {n: z.read(n) for n in z.namelist()}
        with tempfile.TemporaryDirectory() as d:
            for kind in ("style", "break", "otherPart"):
                parts = dict(original)
                if kind == "otherPart": parts["ppt/presentation.xml"] += b" "
                else:
                    xml = parts["ppt/slides/slide1.xml"]
                    xml = xml.replace(b'<a:r>', b'<a:r><a:rPr b="1"/>', 1) if kind == "style" else xml.replace(b'<a:t>', b'<a:br/><a:t>', 1)
                    self.assertNotEqual(xml, parts["ppt/slides/slide1.xml"]); parts["ppt/slides/slide1.xml"] = xml
                p = pathlib.Path(d) / (kind + ".pptx")
                with ZipFile(p, "w", ZIP_DEFLATED) as z:
                    for n, data in parts.items(): z.writestr(n, data)
                with self.assertRaises(AssertionError): native.validate_document(p, FIXTURE, sha(p.read_bytes()), "Een mooi woord")

    def test_source_has_no_retry_and_four_real_lifetimes(self):
        s = (HERE / "native.py").read_text()
        self.assertIn("len(report['processes'])==len(report['normalExit'])==4", s)
        self.assertIn("Prior app must close normally", s)
        self.assertIn("First actual save error; stop without retry", s)
        self.assertIn("fingerprint['ua']==authority['host']['ua']", s)
        self.assertNotIn("__OPDS_APP__", s)

    def test_retained_B1_invocation_joins_and_foreign_handle_negative(self):
        for arm, count in [("ordinary", 2), ("history", 4)]:
            trace = json.loads((HERE / "retained" / (arm + "-B1-trace.json")).read_bytes())
            self.assertEqual(native.verify_trace(trace, count)["saveEntries"], count)
            bad = copy.deepcopy(trace)
            next(r for r in bad["rows"] if r["stage"] == "editor.ready")["fields"]["handle"] = "foreign"
            with self.assertRaises(AssertionError): native.verify_trace(bad, count)

    def test_synthetic_error_span_qualifies_only_full_lossless_owned_stack(self):
        trace = json.loads((HERE / "retained/ordinary-B1-trace.json").read_bytes())
        call = next(r for r in trace["rows"] if r["stage"] == "sdk.save.enter")
        trace["rows"] = [r for r in trace["rows"] if r["seq"] <= call["seq"]]
        trace["rows"].append({"seq": call["seq"] + 1, "at": call["at"] + 0.1, "stage": "sdk.save.error", "owner": call["owner"], "fields": {}, "error": {"name": "RuntimeError", "message": "synthetic unreachable", "stack": "SyntheticOnly: unreachable at pptxrenderer_saveBytes"}})
        self.assertTrue(native.qualified_error(trace))
        for change in ("missing-stack", "loss", "foreign-owner"):
            bad = copy.deepcopy(trace)
            if change == "missing-stack": bad["rows"][-1]["error"].pop("stack")
            elif change == "loss": bad["complete"] = False
            else: bad["rows"][-1]["owner"] = "foreign"
            self.assertFalse(native.qualified_error(bad))


if __name__ == "__main__": unittest.main()
