"""Synthetic command records only. No Apple/OS/real-certificate PASS."""
import copy,plistlib,unittest
from signature import classify
from contract import SIGNATURE_MODE

def sample():
    app='/own/installed/Open Office Studio.app';team='ABCDE12345';leaf='Developer ID Application: Synthetic Test Organization ('+team+')'
    display='\n'.join(['Identifier=org.openaec.office-studio','CodeDirectory v=20500 flags=0x10000(runtime) hashes=1+0',
      'Signature size=123','Authority='+leaf,'Authority=Developer ID Certification Authority','Authority=Apple Root CA',
      'TeamIdentifier='+team,'Info.plist entries=20','Sealed Resources version=2 rules=13 files=3',
      'CandidateCDHashFull sha256='+'c'*64,'CDHash='+'c'*40])
    return dict(app=app,identifier='org.openaec.office-studio',verify_code=0,display_code=0,display=display,
      assess_code=0,assessment=app+': accepted\nsource=Notarized Developer ID\norigin='+leaf+'\n',
      staple_code=0,ent_code=0,ent_out=plistlib.dumps({'com.apple.security.cs.allow-jit':True}),ent_err=b'',certificates=['a'*64,'b'*64])

class Signature(unittest.TestCase):
    def test_synthetic_valid_lane_never_means_native_or_release_approval(self):
        value=classify(**sample());self.assertEqual(value['signatureType'],SIGNATURE_MODE);self.assertTrue(value['signatureVerificationPassed']);self.assertTrue(value['notarized']);self.assertFalse(value['signedReleaseAcceptance'])
    def test_every_command_must_complete_normally_with_zero(self):
        for field in ['verify_code','display_code','assess_code','staple_code','ent_code']:
            for value in [None,True,1,-9]:
                s=sample();s[field]=value
                with self.subTest(field=field,value=value),self.assertRaises(ValueError):classify(**s)
    def test_ci_stub_unsigned_adhoc_unhardened_or_unsealed_never_qualify(self):
        for before,after in [('flags=0x10000(runtime)','flags=0x0(none)'),('flags=0x10000(runtime)','flags=0x10002(adhoc,runtime)'),('Signature size=123','Signature=adhoc'),('Info.plist entries=20','Info.plist=not bound'),('Sealed Resources version=2 rules=13 files=3','Sealed Resources=none'),('Identifier=org.openaec.office-studio','Identifier=open_office_studio')]:
            s=sample();s['display']=s['display'].replace(before,after)
            with self.subTest(before=before),self.assertRaises(ValueError):classify(**s)
    def test_team_and_actual_assessor_leaf_must_be_coherent(self):
        for field,before,after in [('display','TeamIdentifier=ABCDE12345','TeamIdentifier=not set'),('display','TeamIdentifier=ABCDE12345','TeamIdentifier='),('assessment','ABCDE12345','OTHER12345'),('assessment','source=Notarized Developer ID','source=Developer ID'),('assessment',': accepted',': rejected'),('app','/own/installed','/other')]:
            s=sample();s[field]=s[field].replace(before,after)
            with self.subTest(field=field,before=before),self.assertRaises(ValueError):classify(**s)
        s=sample();s['display']+='\nTeamIdentifier=ABCDE12345'
        with self.assertRaises(ValueError):classify(**s)
    def test_explicit_debug_grant_or_ambiguous_stderr_plist_blocks(self):
        for value in [True,1,'true']:
            s=sample();s['ent_out']=plistlib.dumps({'com.apple.security.get-task-allow':value})
            with self.subTest(value=value),self.assertRaises(ValueError):classify(**s)
        s=sample();s.update(ent_out=b'',ent_err=plistlib.dumps({'com.apple.security.get-task-allow':True}))
        with self.assertRaises(ValueError):classify(**s)
    def test_empty_entitlement_stdout_remains_limited_observation(self):
        s=sample();s.update(ent_out=b'',ent_err=b'Executable=/own/test')
        v=classify(**s);self.assertIsNone(v['parsedEntitlements']);self.assertIn('NO_UNIVERSAL_GRANT_ABSENCE',v['entitlementsObservation'])
    def test_full_code_directory_and_actual_certificates_are_required(self):
        s=sample();s['display']=s['display'].replace('c'*64,'d'*64)
        with self.assertRaises(ValueError):classify(**s)
        for certificates in [[],['wrong'],['a'*64]*9]:
            s=sample();s['certificates']=certificates
            with self.subTest(certificates=certificates),self.assertRaises(ValueError):classify(**s)

if __name__=='__main__':unittest.main()
