"""Read-only semantic rejection checks using the retained exact original proof.

Argument: already-downloaded original-proof.zip. Never downloads or launches an app.
"""
import copy,importlib.util,json,sys,unittest
from pathlib import Path

here=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('qualified_joint',here/'qualified-failed-joint.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
pins=json.loads((here/'qualified-failed-joint.json').read_bytes())
material=module.load_original_proof(sys.argv.pop(1),pins)

class QualificationChecks(unittest.TestCase):
    def test_original_exact_proof_preserves_failure(self):
        result=module.qualify_material(copy.deepcopy(material),pins)
        self.assertTrue(result['verified'])
        self.assertEqual(result['originalOverallConclusion'],'failure')
        self.assertTrue(result['priorPrintXmlAuditPending'])

    def reject(self,change):
        altered=copy.deepcopy(material);change(altered)
        with self.assertRaises((ValueError,KeyError)):
            module.qualify_material(altered,pins)

    def test_missing_evidence(self):self.reject(lambda m:m.pop('frontend'))
    def test_failed_build(self):self.reject(lambda m:m['frontend'].update(exitCode=1))
    def test_changed_inventory(self):self.reject(lambda m:m['after']['files'].update({'index.html':'0'*64}))
    def test_unqualified_consumer_failure(self):self.reject(lambda m:m['counterReport']['failure'].update(message='Other error'))
    def test_changed_envelope(self):self.reject(lambda m:m['envelope'].update(receiptSha256='0'*64))
    def test_changed_receipt(self):self.reject(lambda m:m['receipt']['files'].pop('index.html'))
    def test_open_stage_tree(self):self.reject(lambda m:m['browserPrintStage'].update(ownedTreeClosed=False))
    def test_original_fail_cannot_become_pass(self):self.reject(lambda m:m['supervisor'].update(status='passed'))
    def test_wrong_source(self):self.reject(lambda m:m['clock'].update(source='0'*40))
    def test_changed_before_receipt(self):self.reject(lambda m:m['counterRequest']['build'].update(receiptSha256='0'*64))
    def test_cleanup_failure(self):self.reject(lambda m:m['counterReport']['cleanup'].update(server=False))

if __name__=='__main__':unittest.main()
