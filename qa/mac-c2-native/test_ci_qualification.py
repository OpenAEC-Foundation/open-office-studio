"""Actual retained CI failure and synthetic negatives; no OS calls or input."""
from pathlib import Path
from unittest.mock import patch
import copy,json,tempfile,unittest
import contract
from ci_qualification import EXPECTED,scope,failed_stub,BINDING_READY
from package import signature_kind,quarantine,inventory
from native import same_identity

def observed():return json.loads((contract.HERE/'fixtures/c3-producer-signature.json').read_bytes())
def classify(f):return failed_stub(f['verifyExit'],f['displayExit'],f['verification'],f['display'],f['app'],f['exe'])
def binding(p=None,actual='9'*64):
    p=contract.pins()['package'] if p is None else p
    return {'bindingMode':contract.PACKAGE_MODE,'parentSha256':p['zipSha256'],'parentBytes':p['zipBytes'],
      'officeMembersSha256':p['officeMembersSha256'],'exactMember':p['dmgMember'],'memberBytes':p['dmgBytes'],
      'memberCRC32':p['dmgCRC32'],'actualDmgSha256':actual,'originalParentFullyVerifiedBeforeEmission':True,
      'completeFrozenMemberListVerified':True,'innerHashDerivedBeforeAttach':True}

def request():
    return dict(packageQualificationMode=contract.PACKAGE_MODE,signatureQualificationMode=contract.CI_MODE,allowCIUnsealedFunctional=True,
      appCommit=contract.APP,appTree=contract.TREE,version='2026.48.2',package=contract.pins()['package'])

@unittest.skipUnless(BINDING_READY,"C3 signature witness pending; no old C2 phenotype borrowing")
class CIQualification(unittest.TestCase):
    def test_complete_inventory_detects_changed_file_at_bundle_root(self):
        with tempfile.TemporaryDirectory() as temp:
            app=Path(temp)/'own.app';(app/'Contents').mkdir(parents=True);file=app/'root-extra'
            file.write_bytes(b'before');before=inventory(app);file.write_bytes(b'changed')
            self.assertNotEqual(before['sha256'],inventory(app)['sha256'])
    def test_complete_inventory_includes_empty_directory_changes(self):
        with tempfile.TemporaryDirectory() as temp:
            app=Path(temp)/'own.app';(app/'Contents').mkdir(parents=True)
            before=inventory(app);(app/'Contents/changed-empty-directory').mkdir();after=inventory(app)
            self.assertNotEqual(before['sha256'],after['sha256'])
    def test_real_failure_stays_failure_not_valid_adhoc(self):
        f=observed();result=classify(f)
        self.assertEqual(result['signatureType'],contract.CI_MODE)
        self.assertFalse(result['signatureVerificationPassed']);self.assertFalse(result['validAdhocBundle']);self.assertFalse(result['signedReleaseAcceptance'])
        with self.assertRaises(ValueError):signature_kind(f['verifyExit'],f['displayExit'],f['verification'],f['display'])
    def test_exact_artifact_and_explicit_mode_only(self):
        a=request();scope(a,a['package'],'9'*64,binding())
        for field,value in [('signatureQualificationMode','ad-hoc'),('allowCIUnsealedFunctional',False),('appCommit','0'*40),('appTree','0'*40),('version','2026.48.1')]:
            bad=copy.deepcopy(a);bad[field]=value
            with self.subTest(field=field),self.assertRaises(ValueError):scope(bad,bad['package'],'9'*64,binding())
        for field,value in [('artifactId',1),('runId',1),('jobId',1),('attempt',2),('attempt',True),('zipSha256','0'*64),('dmgSha256','0'*64),('infoPlistSha256','0'*64),('reportZipSha256','0'*64)]:
            bad=copy.deepcopy(a);bad['package'][field]=value
            with self.subTest(field=field),self.assertRaises(ValueError):scope(bad,bad['package'],'9'*64,binding())
        with self.assertRaises(ValueError):scope(a,a['package'],'0'*64,binding())
    def test_normal_status_and_exact_phenotype_not_general_fallback(self):
        for field,value in [('verifyExit',None),('verifyExit',-9),('verifyExit',True),('verifyExit',0),('displayExit',1),('displayExit',None),('verification','some different signing failure')]:
            f=observed();f[field]=value
            with self.subTest(field=field),self.assertRaises(ValueError):classify(f)
        for old,new in [('Signature=adhoc','Signature=valid'),('flags=0x20002','flags=0x20003'),('Info.plist=not bound','Info.plist=bound'),('Sealed Resources=none','Sealed Resources=sealed'),('f714e9924099901f','0000000000000000')]:
            f=observed();f['display']=f['display'].replace(old,new)
            with self.subTest(field=old),self.assertRaises(ValueError):classify(f)
        for extra in ['Authority=Developer ID Application: someone','Unexpected warning','Signature=adhoc']:
            f=observed();f['display']+='\n'+extra+'\n'
            with self.subTest(extra=extra),self.assertRaises(ValueError):classify(f)
    def test_only_owned_path_may_match_original_error(self):
        f=observed();f['app']='/other.app'
        with self.assertRaises(ValueError):classify(f)
        f=observed();f['exe']='/other/executable'
        with self.assertRaises(ValueError):classify(f)
    def test_quarantine_read_is_observation_never_mutation(self):
        with tempfile.TemporaryDirectory() as temp:
            app=Path(temp)/'own.app';app.mkdir();file=app/'content';file.write_bytes(b'own')
            with patch('package.DarwinXattrReader') as fake:
                fake.return_value.read_quarantine.return_value=b'own synthetic quarantine'
                result=quarantine(app)
            self.assertTrue(result['complete']);self.assertFalse(result['attributesModified']);self.assertEqual(result['visitedPaths'],2)
            self.assertEqual(file.read_bytes(),b'own')
            with patch('package.DarwinXattrReader') as fake:
                fake.return_value.read_quarantine.side_effect=PermissionError('unreadable')
                with self.assertRaises(PermissionError):quarantine(app)
    def test_copy_and_posttrial_cannot_change_binary_or_quarantine(self):
        before=dict(identifier='org.openaec.office-studio',version='2026.48.2',infoSha256='a'*64,executableSha256='b'*64,inventorySha256='c'*64,quarantineSha256='d'*64,signatureType=contract.CI_MODE,signatureVerificationPassed=False,validAdhocBundle=False,actualArchitecture='arm64',producerInventorySha256='e'*64,producerInventoryEntries=10,completeProducerModeLinkFileJoin=True,producerWitnessSha256='f'*64)
        same_identity(before,dict(before))
        for field,value in [('executableSha256','0'*64),('inventorySha256','0'*64),('quarantineSha256','0'*64),('signatureVerificationPassed',True)]:
            after=dict(before);after[field]=value
            with self.subTest(field=field),self.assertRaises(ValueError):same_identity(before,after)

    def test_exact_parent_member_receipt_required_for_derived_inner_hash(self):
        a=request()
        for key,value in [('parentSha256','0'*64),('exactMember','other.dmg'),('memberCRC32',1),('completeFrozenMemberListVerified',False),('innerHashDerivedBeforeAttach',False),('originalParentFullyVerifiedBeforeEmission',False)]:
            b=binding();b[key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):scope(a,a['package'],'9'*64,b)
        with self.assertRaises(ValueError):scope(a,a['package'],'9'*64,None)

if __name__=='__main__' :unittest.main()
