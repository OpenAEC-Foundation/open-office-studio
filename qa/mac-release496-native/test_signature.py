"""Real retained field replay and synthetic rejection cases; no OS/native pass."""
import base64,copy,json,plistlib,unittest
from unittest.mock import patch
from signature import classify,known_leaf
from contract import SIGNATURE_MODE,HERE,pins,sha


def sample():
    value=json.loads((HERE/'fixtures/observed-signature-47303924574.json').read_bytes())['arguments']
    value['ent_out']=base64.b64decode(value.pop('ent_out_base64'));value['ent_err']=base64.b64decode(value.pop('ent_err_base64'))
    value['leaf_der']=(HERE/'fixtures/released496-leaf.der').read_bytes()
    return value

class Signature(unittest.TestCase):
    def test_retained_real_output_replay_only_does_not_relabel_old_native_failure(self):
        value=classify(**sample());self.assertEqual(value['signatureType'],SIGNATURE_MODE);self.assertTrue(value['signatureVerificationPassed']);self.assertTrue(value['notarized']);self.assertFalse(value['signedReleaseAcceptance'])
        self.assertFalse(value['assessorOriginDisplayPresent']);self.assertIsNone(value['assessorOrigin']);self.assertFalse(value['assessorTeamDirectlyDisplayed'])
        self.assertEqual(value['leafSubjectOrganizationalUnit'],'7KFV4QY98M');self.assertTrue(value['leafDerByteIdenticalToReference'])
    def test_every_command_must_complete_normally_with_zero(self):
        for field in ['verify_code','display_code','assess_code','staple_code','ent_code']:
            for value in [None,True,1,-9]:
                s=sample();s[field]=value
                with self.subTest(field=field,value=value),self.assertRaises(ValueError):classify(**s)
    def test_ci_stub_unsigned_adhoc_unhardened_or_unsealed_never_qualify(self):
        for before,after in [('flags=0x10000(runtime)','flags=0x0(none)'),('flags=0x10000(runtime)','flags=0x10002(adhoc,runtime)'),('Signature size=9063','Signature=adhoc'),('Info.plist entries=19','Info.plist=not bound'),('Sealed Resources version=2 rules=13 files=1','Sealed Resources=none'),('Identifier=org.openaec.office-studio','Identifier=open_office_studio')]:
            s=sample();s['display']=s['display'].replace(before,after)
            with self.subTest(before=before),self.assertRaises(ValueError):classify(**s)
    def test_real_team_and_der_authority_coherence(self):
        for before,after in [('TeamIdentifier=7KFV4QY98M','TeamIdentifier=not set'),('TeamIdentifier=7KFV4QY98M','TeamIdentifier='),('7KFV4QY98M','OTHER12345'),('Maarten Vroegindeweij','Other Organization')]:
            s=sample();s['display']=s['display'].replace(before,after)
            with self.subTest(before=before),self.assertRaises(ValueError):classify(**s)
        s=sample();s['display']+='\nTeamIdentifier=7KFV4QY98M'
        with self.assertRaises(ValueError):classify(**s)
    def test_present_origin_is_unique_nonempty_and_exact_der_leaf(self):
        s=sample();cn='Developer ID Application: Maarten Vroegindeweij (7KFV4QY98M)';s['assessment']+='origin='+cn+'\n'
        v=classify(**s);self.assertTrue(v['assessorOriginDisplayPresent']);self.assertEqual(v['assessorOrigin'],cn)
        for tail in ['origin=Other\n','origin=\n','origin='+cn+'\norigin='+cn+'\n','origin='+cn+'\nsource=Notarized Developer ID\n','origin='+cn+'\nunknown=warning\n']:
            s=sample();s['assessment']+=tail
            with self.subTest(tail=tail),self.assertRaises(ValueError):classify(**s)
    def test_absent_origin_only_exact_observed_two_line_shape(self):
        s=sample();base=s['assessment']
        for bad in [base+'\n',base.rstrip('\n'),' '+base,base+'unknown=warning\n',base+'source=Notarized Developer ID\n',base.replace('source=Notarized Developer ID','source=Developer ID'),base.replace(': accepted',': rejected'),base.replace(s['app'],'/other.app')]:
            s=sample();s['assessment']=bad
            with self.subTest(bad=bad),self.assertRaises(ValueError):classify(**s)
    def test_exact_der_bytes_and_certificate_hash_are_both_required(self):
        for bad in [None,b'',sample()['leaf_der'][:-1],bytes([sample()['leaf_der'][0]^1])+sample()['leaf_der'][1:]]:
            s=sample();s['leaf_der']=bad
            with self.subTest(length=None if bad is None else len(bad)),self.assertRaises(ValueError):classify(**s)
        s=sample();bad=s['leaf_der'][:-1]+bytes([s['leaf_der'][-1]^1]);s['leaf_der']=bad;s['certificates'][0]=sha(bad)
        with self.assertRaises(ValueError):classify(**s)
    def test_wrong_asset_or_changed_reference_cannot_use_no_origin_path(self):
        for fault in ['asset','reference']:
            p=copy.deepcopy(pins())
            if fault=='asset':p['package']['sha256']='0'*64
            else:p['signerReference']['sha256']='0'*64
            with self.subTest(fault=fault),patch('signature.pins',return_value=p),self.assertRaises(ValueError):classify(**sample())
    def test_decoded_reference_cn_ou_uid_each_must_join_actual_codesign(self):
        s=sample();subject=known_leaf(s['leaf_der'],s['certificates'])
        for field in ['leafSubjectCommonName','leafSubjectOrganizationalUnit','leafSubjectUserId']:
            bad=dict(subject);bad[field]='different'
            with self.subTest(field=field),patch('signature.known_leaf',return_value=bad),self.assertRaises(ValueError):classify(**s)
    def test_explicit_debug_grant_or_ambiguous_stderr_plist_blocks(self):
        for value in [True,1,'true']:
            s=sample();s['ent_out']=plistlib.dumps({'com.apple.security.get-task-allow':value})
            with self.subTest(value=value),self.assertRaises(ValueError):classify(**s)
        s=sample();s.update(ent_out=b'',ent_err=plistlib.dumps({'com.apple.security.get-task-allow':True}))
        with self.assertRaises(ValueError):classify(**s)
    def test_empty_entitlement_stdout_remains_limited_observation(self):
        v=classify(**sample());self.assertIsNone(v['parsedEntitlements']);self.assertIn('NO_UNIVERSAL_GRANT_ABSENCE',v['entitlementsObservation'])
    def test_full_code_directory_and_actual_certificates_are_required(self):
        s=sample();s['display']=s['display'].replace('eba5b1106e7390380be2720ad7ee7fae65ecc9ef970881a1e737ba37fa2419d9','d'*64)
        with self.assertRaises(ValueError):classify(**s)
        for certificates in [[],['wrong'],['a'*64]*9]:
            s=sample();s['certificates']=certificates
            with self.subTest(certificates=certificates),self.assertRaises(ValueError):classify(**s)

if __name__=='__main__':unittest.main()
