"""Retained public metadata + synthetic request data; no HTTP, host or app."""
from pathlib import Path
from unittest.mock import patch
import copy,json,tempfile,unittest
import contract
from contract import *
from cleanup import removable
from package import full_inventory,same_identity,IDENTITY_FIELDS,certificate_command

def values():
    base=HERE.parent/'mac-release496-qualification/evidence'
    names={'release':'release-49.6','tag':'release-tag-ref','annotated':'annotated-release-tag','asset':'office-dmg-asset','run':'producer-run','jobs':'producer-jobs','artifacts':'producer-artifacts'}
    return {k:json.loads((base/(v+'.json')).read_bytes()) for k,v in names.items()}

def authority():
    root=HERE.parents[1];now=utc('2026-12-04T10:00:00Z')
    a=json.loads((HERE/'request.disabled.json').read_bytes())
    a.update(approved=True,stage='native',allowNative=True,allowHost=True,allowDownload=True,
      userConsent='SYNTHETIC PURE TEST DATA ONLY; NO EXECUTION AUTHORITY',nonce='a'*32,
      issuedUTC='2026-12-04T09:59:00Z',expiresUTC='2026-12-04T10:50:00Z',producerCommit='1'*40,producerTree='2'*40,
      workflowSha256=digest(root/WORKFLOW),filesManifestSha256=digest(HERE/'files.json'))
    env=dict(GITHUB_ACTIONS='true',GITHUB_REPOSITORY=REPO,GITHUB_ACTOR='jungle-diff',GITHUB_EVENT_NAME='workflow_dispatch',GITHUB_RUN_ATTEMPT='1',GITHUB_SHA='1'*40,GITHUB_WORKFLOW_SHA='1'*40,GITHUB_REF='refs/heads/'+BRANCH,GITHUB_WORKFLOW_REF=REPO+'/'+WORKFLOW+'@refs/heads/'+BRANCH)
    return a,env,root,now

class Contract(unittest.TestCase):
    def test_exact_native_job_selector_matches_workflow_display_name(self):
        import re
        workflow=(HERE.parents[1]/WORKFLOW).read_text(encoding='utf-8')
        match=re.search(r'^  native:\n    name: (.+)$',workflow,re.M)
        self.assertIsNotNone(match);self.assertEqual(match[1],NATIVE_JOB_NAME)
        self.assertIn("j['name']==NATIVE_JOB_NAME",(HERE/'gate.py').read_text(encoding='utf-8'))
    def test_strict_swift_basename_guard_matches_driver_fixture_roles(self):
        import re
        swift=(HERE/'input/NativeInput.swift').read_text(encoding='utf-8')
        match=re.search(r'let expectedName = "([^"]+)"',swift)
        self.assertIsNotNone(match)
        self.assertEqual({'writer':match[1]},pins()['caseBasenames'])
        self.assertEqual(CASES,['writer-word-delete']);self.assertEqual(pins()['implementedCases'],CASES)
        self.assertEqual([r['role'] for r in pins()['fixtures']],['writer'])
        self.assertIn('request["context"] as? String == "writer"',swift)
        self.assertNotIn('"C1 Writer.docx"',swift);self.assertNotIn('"C1 Presentation.pptx"',swift)
    def test_certificate_export_uses_unambiguous_single_option_value(self):
        prefix=Path('/own path/certificates/mounted-before/certificate');app=Path('/own app/Open Office Studio.app')
        args=certificate_command(prefix,app)
        self.assertEqual(args,['/usr/bin/codesign','--display','--extract-certificates='+str(prefix),app])
        self.assertNotIn('--extract-certificates',args);self.assertNotIn(prefix,args)
    def test_original_current_metadata_qualifies_without_network_or_package_read(self):
        result=release_metadata(values());self.assertFalse(result['nativeUIAcceptance']);self.assertFalse(result['wholePackageRead'])
    def test_source_public_asset_tag_and_unsigned_producer_negatives(self):
        for fault in ['source','tag','assetsha','assetid','assetbytes','duplicate','attempt','gate','unsigned','parent']:
            v=values()
            if fault=='source':v['run']['head_sha']='0'*40
            if fault=='tag':v['annotated']['object']['sha']='0'*40
            if fault=='assetsha':v['asset']['digest']='sha256:'+'0'*64
            if fault=='assetid':v['asset']['id']+=1
            if fault=='assetbytes':v['asset']['size']+=1
            if fault=='duplicate':v['release']['assets'].append(copy.deepcopy(v['asset']))
            if fault=='attempt':v['run']['run_attempt']=True
            job=next(j for j in v['jobs']['jobs'] if j['id']==144837109283)
            if fault=='gate':next(s for s in job['steps'] if s['name']=='DMG-inhoud en ondertekening controleren (macOS)')['conclusion']='failure'
            if fault=='unsigned':next(s for s in job['steps'] if s['name']=='Pakket bouwen (onondertekend)')['conclusion']='success'
            if fault=='parent':next(a for a in v['artifacts']['artifacts'] if a['name']=='uitgave-macOS')['workflow_run']['head_sha']='0'*40
            with self.subTest(fault=fault),self.assertRaises(ValueError):release_metadata(v)
    def test_default_request_closed(self):
        a=json.loads((HERE/'request.disabled.json').read_bytes());self.assertFalse(a['approved'])
        with self.assertRaisesRegex(ValueError,'Disabled'):validate_request(a,{},HERE,verify_git=False)
    def test_synthetic_request_and_every_authority_axis(self):
        a,env,root,now=authority();self.assertEqual(validate_request(a,env,root,now=now,verify_git=False)['version'],VERSION)
        for field,value in [(k,True) for k in FORBIDDEN]+[('appCommit','9a9bdbab5692ea444030a2e8e5ba7a9be7e58280'),('signatureQualificationMode','UNSEALED_BUNDLE_SIGNATURE_FAIL_CI_AS_IS_FUNCTIONAL_ONLY'),('cases',['writer-word-delete','presentation-word-delete','spreadsheet']),('expiresUTC','2026-12-04T15:00:00Z'),('issuedUTC','2026-11-30T10:00:00Z'),('filesManifestSha256','0'*64)]:
            bad=copy.deepcopy(a);bad[field]=value
            with self.subTest(field=field),self.assertRaises(ValueError):validate_request(bad,env,root,now=now,verify_git=False)
        for field,value in [('GITHUB_ACTOR','other'),('GITHUB_RUN_ATTEMPT','2'),('GITHUB_EVENT_NAME','push'),('GITHUB_REF','refs/heads/main'),('GITHUB_SHA','0'*40)]:
            bad=dict(env);bad[field]=value
            with self.subTest(field=field),self.assertRaises(ValueError):validate_request(a,bad,root,now=now,verify_git=False)
    def test_no_late_slot_even_if_request_not_yet_expired(self):
        a,env,root,now=authority();a.update(issuedUTC='2026-12-04T14:00:00Z',expiresUTC='2026-12-04T14:40:00Z')
        with self.assertRaisesRegex(ValueError,'slot'):validate_request(a,env,root,now=utc('2026-12-04T14:20:01Z'),verify_git=False)
    def test_identity_change_cannot_be_accepted_after_copy_or_trial(self):
        before={k:('synthetic-'+k) for k in IDENTITY_FIELDS};same_identity(before,dict(before))
        for k in IDENTITY_FIELDS:
            after=dict(before);after[k]='changed'
            with self.subTest(field=k),self.assertRaises(ValueError):same_identity(before,after)
    def test_actual_local_inventory_root_file_change_and_deadline(self):
        import time
        with tempfile.TemporaryDirectory() as temp:
            app=Path(temp)/'own.app';app.mkdir();f=app/'own';f.write_bytes(b'before')
            before=full_inventory(app,time.monotonic()+2);self.assertEqual(before['entries'][0]['path'],'.')
            f.write_bytes(b'changed');self.assertNotEqual(before['sha256'],full_inventory(app,time.monotonic()+2)['sha256'])
            with self.assertRaises(TimeoutError):full_inventory(app,time.monotonic()-1)
    def test_cleanup_refuses_known_mounted_child(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);own=root/'own';own.mkdir();child=own/'mount';child.mkdir()
            with patch('cleanup.os.path.ismount',side_effect=lambda p:Path(p)==child):
                with self.assertRaisesRegex(ValueError,'mounted child'):removable(own,root)

if __name__=='__main__':unittest.main()
