import copy
import json
import pathlib
import unittest
from validate import check_disabled, authority_preview, utc

HERE = pathlib.Path(__file__).resolve().parent
R = json.loads((HERE / "recipe.json").read_bytes())
Q = json.loads((HERE / "request.disabled.json").read_bytes())


class RecipeContracts(unittest.TestCase):
    def test_disabled(self):
        check_disabled(R, Q)

    def test_each_live_field_is_rejected_when_disabled(self):
        for field in ["nonce","issuedAt","startNotAfter","researchSource","researchTree","harnessSource","harnessManifestSha256","observerReviewReceiptSha256","typecheckReceipt","package"]:
            q = copy.deepcopy(Q); q[field] = "unexpected"
            with self.subTest(field=field), self.assertRaises(AssertionError): check_disabled(R, q)

    def test_approval_is_not_inferred(self):
        q = copy.deepcopy(Q); q["executionApproved"] = True
        with self.assertRaises(AssertionError): check_disabled(R, q)

    def test_wrong_recipe_bytes_rejected(self):
        q = copy.deepcopy(Q); q["recipeSha256"] = "0" * 64
        with self.assertRaises(AssertionError): check_disabled(R, q)

    def test_wrong_overlay_bytes_rejected(self):
        r = copy.deepcopy(R); r["build"]["privateOverlaySha256"] = "0" * 64
        with self.assertRaises(AssertionError): check_disabled(r, Q)

    def test_two_arm_scope_is_fixed(self):
        r = copy.deepcopy(R); r["native"]["armCount"] = 24
        with self.assertRaises(AssertionError): check_disabled(r, Q)

    def test_no_other_apps(self):
        r = copy.deepcopy(R); r["build"]["count"] = 7
        with self.assertRaises(AssertionError): check_disabled(r, Q)

    def test_no_clock_reset(self):
        r = copy.deepcopy(R); r["sharedClock"]["resetAllowed"] = True
        with self.assertRaises(AssertionError): check_disabled(r, Q)

    def test_old_observer_pin_rejected(self):
        r = copy.deepcopy(R); r["observer"]["source"] = "43dd96fd49db3ba4b0923786930820c762839b3a"
        with self.assertRaises(AssertionError): check_disabled(r, Q)

    def live(self):
        q = copy.deepcopy(Q)
        q.update(executionApproved=True,reviewApproved=True,allocationApproved=True,nonce="0"*32,issuedAt="2026-12-04T08:00:00Z",startNotAfter="2026-12-04T13:25:00Z",researchSource="1"*40,researchTree="2"*40,harnessSource="3"*40,harnessManifestSha256="4"*64,observerReviewReceiptSha256="5"*64,typecheckReceipt={"status":"PASS","fullProject":True,"source":"1"*40,"tree":"2"*40,"receiptSha256":"6"*64})
        return q

    def test_original_clock_at_latest_start(self):
        clock = authority_preview(R,self.live(),utc("2026-12-04T13:25:00Z"),utc("2026-12-04T13:25:00Z"))
        self.assertEqual(clock,{"work":"2026-12-04T14:40:00Z","cleanup":"2026-12-04T14:50:00Z","upload":"2026-12-04T14:55:00Z"})

    def test_late_start_rejected(self):
        with self.assertRaises(AssertionError): authority_preview(R,self.live(),utc("2026-12-04T13:25:01Z"),utc("2026-12-04T13:25:01Z"))

    def test_future_authority_rejected(self):
        q=self.live();q["issuedAt"]="2026-12-04T09:00:01Z"
        with self.assertRaises(AssertionError): authority_preview(R,q,utc("2026-12-04T09:00:00Z"),utc("2026-12-04T09:00:00Z"))

    def test_missing_full_typecheck_rejected(self):
        for receipt in [None,{"status":"PASS","fullProject":False}]:
            q=self.live();q["typecheckReceipt"]=receipt
            with self.assertRaises(AssertionError): authority_preview(R,q,utc("2026-12-04T09:00:00Z"),utc("2026-12-04T09:00:00Z"))

    def test_typecheck_wrong_source_rejected(self):
        q=self.live();q["typecheckReceipt"]["source"]="7"*40
        with self.assertRaises(AssertionError): authority_preview(R,q,utc("2026-12-04T09:00:00Z"),utc("2026-12-04T09:00:00Z"))

    def test_disabled_template_cannot_preview_execution(self):
        with self.assertRaises(AssertionError): authority_preview(R,Q,utc("2026-12-04T09:00:00Z"),utc("2026-12-04T09:00:00Z"))


if __name__ == "__main__": unittest.main()
