"""Pure real planner tests on synthetic snapshots. No Swift/Mac/UI pass implied."""
import copy
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest
from policy import plan, SOURCE, TREE, PACKAGE_SHA, MARKER, CI_MODE


def node(index, role, parent=None, **extra):
    return dict(index=index, role=role, parent=parent, discriminatorsComplete=True, title="", description="", identifier="",
                subrole="", enabled=True, hidden=False, secure=False, **extra)


def fixture(context="writer", action="option-backspace"):
    window = dict(x=0, y=31, width=1024, height=677)
    request = dict(approved=True, allowInput=True, source=SOURCE, tree=TREE, nonce="1"*32,
                   issued=990, expires=1500, pid=123, birth=900.5, executable="/owned/exe",
                   executableSha256="a"*64, packageSha256=PACKAGE_SHA, packageGatesVerified=True,
                   windowTitle="C1", context=context, action=action)
    request.update(signatureQualificationMode=CI_MODE,signatureVerificationPassed=False,signedReleaseAcceptance=False)
    label = "Document input" if context == "writer" else "Slide text"
    nodes = [node(0, "AXWindow"), node(1, "AXTextArea", 0)]
    nodes[1]["description"] = label
    observation = dict(pid=123, birth=900.5, frontmostPid=123, active=True, trusted=True,
                       posting=True, capture=True, unsafeModifiers=[], bundleIdentifier="org.openaec.office-studio",
                       version="2026.48.2", executable="/owned/exe", executableSha256="a"*64,
                       ownRootVerified=True, documentOwned=True, at=999.5, onscreen=True,
                       screen=dict(x=0, y=0, width=1024, height=768), window=window,
                       windowTitle="C1", windowId=8, treeComplete=True, nodes=nodes, focus=1,
                       proofImageSha256="b"*64, proofPathOwned=True)
    request["proof"] = dict(pid=123, windowId=8, kind="writer-body" if context=="writer" else "slide-body",
                            source="Vision OCR on untouched no-shadow native capture", confidence=1,
                            text="Een mooi woord", at=998, imageSha256="b"*64, window=window.copy(),
                            body=dict(x=200, y=300, width=700, height=300), x=400, y=400)
    if context == "feedback":
        dialog = node(1, "AXDialog", 0)
        dialog.update(title="Send feedback", frame=dict(x=200, y=200, width=560, height=450))
        title = node(2, "AXTextField", 1)
        title.update(title="Title", value=MARKER, frame=dict(x=220,y=260,width=400,height=30))
        cancel = node(3, "AXButton", 1)
        cancel.update(title="Cancel", frame=dict(x=500,y=580,width=80,height=30))
        send = node(4, "AXButton", 1)
        send.update(title="Send feedback", frame=dict(x=600,y=580,width=120,height=30))
        observation.update(nodes=[node(0,"AXWindow"),dialog,title,cancel,send], focus=2)
    return request, observation


@unittest.skipUnless(isinstance(PACKAGE_SHA,str) and len(PACKAGE_SHA)==64,"C3 parent binding pending; historical C2 results are separate")
class Guards(unittest.TestCase):
    def test_signature_failure_mode_cannot_be_hidden_or_called_release_pass(self):
        for key,value in [('signatureQualificationMode','ad-hoc'),('signatureQualificationMode',None),('signatureVerificationPassed',True),('signatureVerificationPassed',None),('signedReleaseAcceptance',True)]:
            r,o=fixture();r[key]=value;self.rejects(r,o)
    def rejects(self, request, observation):
        with self.assertRaises((ValueError, KeyError, TypeError, IndexError)):
            plan(request, observation, now=1000)

    def test_exact_key_plans(self):
        expected = {"backspace": (51, []), "option-backspace": (51, [58]), "line-end": (124, [55]),
                    "undo": (6, [55]), "redo": (6, [55,56]), "save":(1,[55]), "quit":(12,[55])}
        for context in ["writer","presentation"]:
            for action,(code,mods) in expected.items():
                with self.subTest(context=context,action=action):
                    r,o=fixture(context,action);self.assertEqual(plan(r,o,1000),dict(kind="key",targetIndex=1,code=code,modifiers=mods))

    def test_body_focus_real_click_count(self):
        for context,count in [("writer",1),("presentation",2)]:
            r,o=fixture(context,"focus-body");self.assertEqual(plan(r,o,1000)["count"],count)

    def test_focused_input_proxy_not_visual_body_proof(self):
        r,o=fixture();del r["proof"];self.rejects(r,o)

    def test_disabled_requests(self):
        for key in ["approved","allowInput"]:
            r,o=fixture();r[key]=False;self.rejects(r,o)

    def test_source_and_package_binding(self):
        for key in ["source","tree","packageSha256","executableSha256"]:
            r,o=fixture();r[key]="0"*64;self.rejects(r,o)
        r,o=fixture();r["packageGatesVerified"]=False;self.rejects(r,o)

    def test_request_time_guards(self):
        for issued,expires in [(1001,1200),(990,1000),(0,3601),(0,float("inf"))]:
            r,o=fixture();r.update(issued=issued,expires=expires);self.rejects(r,o)

    def test_nonce(self):
        r,o=fixture();r["nonce"]="../../user";self.rejects(r,o)

    def test_pid_birth_frontmost_and_image_owner(self):
        for key,value in [("pid",124),("birth",901),("frontmostPid",124)]:
            r,o=fixture();o[key]=value;self.rejects(r,o)
        r,o=fixture();r["proof"]["pid"]=124;self.rejects(r,o)

    def test_missing_capabilities_no_grants(self):
        for key in ["active","trusted","posting","capture"]:
            r,o=fixture();o[key]=False;self.rejects(r,o)

    def test_preexisting_fn_or_other_physical_modifier(self):
        for value in [["fn"],["option"],["command"],None]:
            r,o=fixture();o["unsafeModifiers"]=value;self.rejects(r,o)

    def test_foreign_bundle_or_wrong_version(self):
        for key,value in [("bundleIdentifier","other"),("version","2026.48.101"),("executable","/foreign")]:
            r,o=fixture();o[key]=value;self.rejects(r,o)

    def test_owned_paths_required(self):
        for key in ["ownRootVerified","documentOwned","proofPathOwned"]:
            r,o=fixture();o[key]=False;self.rejects(r,o)

    def test_stale_native_or_ocr(self):
        r,o=fixture();o["at"]=997;self.rejects(r,o)
        r,o=fixture();r["proof"]["at"]=989;self.rejects(r,o)

    def test_no_offscreen_or_other_window(self):
        r,o=fixture();o["window"]["x"]=-20;self.rejects(r,o)
        r,o=fixture();o["windowTitle"]="other";self.rejects(r,o)
        r,o=fixture();r["proof"]["windowId"]=9;self.rejects(r,o)

    def test_tree_truncation_and_missing_focus(self):
        r,o=fixture();o["treeComplete"]=False;self.rejects(r,o)
        r,o=fixture();o["focus"]=None;self.rejects(r,o)

    def test_unreadable_modal_discriminator_never_means_no_modal(self):
        for key,value in [("role",""),("role","  "),("discriminatorsComplete",False)]:
            r,o=fixture();o["nodes"][0][key]=value;self.rejects(r,o)

    def test_ancestry_cycle_and_foreign_root(self):
        r,o=fixture();o["nodes"][1]["parent"]=1;self.rejects(r,o)
        r,o=fixture();o["nodes"][0]["role"]="AXApplication";self.rejects(r,o)

    def test_unknown_modal_blocks_document(self):
        r,o=fixture();o["nodes"].append(node(2,"AXDialog",0));self.rejects(r,o)

    def test_outline_is_not_slide_body(self):
        r,o=fixture("presentation");o["nodes"][1]["description"]="Slide 1, paragraph 1";self.rejects(r,o)

    def test_duplicate_semantic_input(self):
        r,o=fixture();n=node(2,"AXTextArea",0);n["description"]="Document input";o["nodes"].append(n);self.rejects(r,o)

    def test_disabled_or_secure_input(self):
        for key,value in [("enabled",False),("secure",True)]:
            r,o=fixture();o["nodes"][1][key]=value;self.rejects(r,o)

    def test_secure_subrole_cannot_be_hidden_by_false_secure_flag(self):
        for context,action in [("writer","option-backspace"),("presentation","undo"),("feedback","focus-feedback"),("feedback","cancel-feedback")]:
            r,o=fixture(context,action);index=2 if context=="feedback" else 1
            o["nodes"][index].update(subrole="AXSecureTextField",secure=False)
            self.rejects(r,o)

    def test_nonoriginal_low_confidence_or_wrong_route(self):
        for key,value in [("source","AX hidden mirror"),("confidence",.79),("kind","outline"),("text","other"),("imageSha256","c"*64)]:
            r,o=fixture();r["proof"][key]=value;self.rejects(r,o)

    def test_point_must_be_inside_owned_body(self):
        r,o=fixture();r["proof"]["x"]=30;self.rejects(r,o)

    def test_confidence_must_be_a_finite_probability(self):
        for value in [True,float("inf"),float("nan"),1.1]:
            r,o=fixture();r["proof"]["confidence"]=value;self.rejects(r,o)

    def test_depth_limit(self):
        r,o=fixture()
        for i in range(2,52):o["nodes"].append(node(i,"AXGroup",i-1))
        self.rejects(r,o)

    def test_no_arbitrary_keys_or_text(self):
        for action in ["enter","return","cmd-s","cmd-q","send","type","escape"]:
            r,o=fixture(action=action);self.rejects(r,o)

    def test_feedback_supported_bounded_actions(self):
        for action,kind in [("focus-feedback","click"),("cancel-feedback","click"),("option-backspace","key")]:
            r,o=fixture("feedback",action);self.assertEqual(plan(r,o,1000)["kind"],kind)
        r,o=fixture("feedback","type-feedback");o["nodes"][2]["value"]="";self.assertEqual(plan(r,o,1000)["text"],MARKER)

    def test_feedback_no_send_enter_save_undo(self):
        for action in ["send","enter","cmd-s","undo","redo","backspace","focus-body","save","quit","open-feedback"]:
            r,o=fixture("feedback",action);self.rejects(r,o)

    def test_feedback_nearest_unknown_modal(self):
        r,o=fixture("feedback");o["nodes"].append(node(5,"AXDialog",0));self.rejects(r,o)

    def test_known_feedback_behind_focused_unknown_modal(self):
        r,o=fixture("feedback","cancel-feedback");o["nodes"].append(node(5,"AXSheet",0));o["focus"]=5;self.rejects(r,o)

    def test_feedback_background_focus(self):
        r,o=fixture("feedback");o["focus"]=0;self.rejects(r,o)

    def test_feedback_duplicate_title_or_cancel(self):
        for index,action in [(2,"focus-feedback"),(3,"cancel-feedback")]:
            r,o=fixture("feedback",action);n=copy.deepcopy(o["nodes"][index]);n["index"]=5;o["nodes"].append(n);self.rejects(r,o)

    def test_feedback_label_role_and_geometry(self):
        for key,value in [("title","Description"),("role","AXTextArea"),("hidden",True),("secure",True),("enabled",False)]:
            r,o=fixture("feedback");o["nodes"][2][key]=value;self.rejects(r,o)
        r,o=fixture("feedback");o["nodes"][2]["frame"]["x"]=0;self.rejects(r,o)

    def test_no_replayed_feedback_type_or_delete(self):
        r,o=fixture("feedback","type-feedback");self.rejects(r,o)
        r,o=fixture("feedback");o["nodes"][2]["value"]="C1 feedback ";self.rejects(r,o)

    def test_disabled_cli_returns_denial(self):
        r,o=fixture();r["approved"]=False
        p=subprocess.run([sys.executable,str(Path(__file__).with_name("policy.py"))],input=json.dumps(dict(request=r,observation=o)).encode(),capture_output=True)
        self.assertEqual(p.returncode,3);self.assertFalse(json.loads(p.stdout)["allowed"])

    def test_unique_native_feedback_opener(self):
        r,o=fixture(action='open-feedback');n=node(2,'AXButton',0);n.update(title='Send feedback',frame=dict(x=600,y=100,width=120,height=30));o['nodes'].append(n)
        self.assertEqual(plan(r,o,1000),dict(kind='click',targetIndex=2,count=1,x=660,y=115))
        n=copy.deepcopy(n);n['index']=3;o['nodes'].append(n);self.rejects(r,o)

    def test_feedback_opener_is_not_submit_or_hidden_background(self):
        for change in [('role','AXTextField'),('hidden',True),('enabled',False),('secure',True)]:
            r,o=fixture(action='open-feedback');n=node(2,'AXButton',0);n.update(title='Send feedback',frame=dict(x=600,y=100,width=120,height=30));n[change[0]]=change[1];o['nodes'].append(n);self.rejects(r,o)
        r,o=fixture('feedback','open-feedback');self.rejects(r,o)
        r,o=fixture(action='open-feedback');o['nodes'].append(node(2,'AXDialog',0));self.rejects(r,o)

    def test_actual_planner_accepts_regular_file_stdin(self):
        r,o=fixture();now=time.time();r.update(issued=now-1,expires=now+60)
        o["at"]=now;r["proof"]["at"]=now
        with tempfile.TemporaryFile() as f:
            f.write(json.dumps(dict(request=r,observation=o)).encode());f.seek(0)
            p=subprocess.run([sys.executable,"-I","-S",str(Path(__file__).with_name("policy.py"))],stdin=f,capture_output=True,timeout=5)
        self.assertEqual(p.returncode,0);self.assertTrue(json.loads(p.stdout)["allowed"])


if __name__ == "__main__": unittest.main()
