"""Pure/synthetic rejection tests. No macOS, Swift, package download or UI acceptance."""
from pathlib import Path
from unittest.mock import patch
import copy,io,json,tempfile,unittest,warnings,zipfile
from types import SimpleNamespace
import contract
from contract import APP,TREE,REPO,pins,package_metadata,validate_request,sha
from package import signature_kind,directory
from oracles import exact
from cleanup import removable
from native import Session

def docx(text,duplicate=None):
    data=io.BytesIO()
    with zipfile.ZipFile(data,'w') as z:
        if duplicate is not None:
            with warnings.catch_warnings():
                warnings.simplefilter('ignore');z.writestr('word/document.xml',f'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:t>{duplicate}</w:t></w:document>')
        with warnings.catch_warnings():
            warnings.simplefilter('ignore');z.writestr('word/document.xml',f'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:t>{text}</w:t></w:document>')
    return data.getvalue()

def metadata():
    p=pins()['package'];t=lambda n:f'2026-11-30T10:{n:02d}:00Z'
    run=dict(id=p['runId'],run_attempt=1,head_sha=APP,path='.github/workflows/desktop.yml',event=p['event'],head_branch=p['branch'],repository={'full_name':REPO},head_repository={'full_name':REPO},status='in_progress')
    steps=[dict(name=n,conclusion='success',completed_at=t(51)) for n in ['macOS-pakket bouwen','Werkelijke macOS-bundelidentiteit en handtekening vastleggen','Bestandskoppelingen in de gebouwde macOS-app controleren','Bestanden native via macOS openen bij starten en in de draaiende app']]
    steps += [dict(name=n,conclusion='success',started_at=t(52),completed_at=t(55)) for n in ['Run actions/upload-artifact@v4','Pakketrapport bewaren']]
    job=dict(id=p['jobId'],run_id=p['runId'],run_attempt=1,head_sha=APP,status='completed',conclusion='success',steps=steps,completed_at=t(56))
    artifacts=[]
    for prefix,name in [('', 'open-office-studio-macOS'),('report','pakketcontrole-macOS')]:
        key=lambda tail:prefix+tail[0].upper()+tail[1:] if prefix else tail
        artifacts.append(dict(id=p[key('artifactId')],name=name,size_in_bytes=p[key('zipBytes')],digest='sha256:'+p[key('zipSha256')],expired=False,expires_at='2026-12-14T10:00:00Z',created_at=t(54),workflow_run={'id':p['runId'],'head_sha':APP}))
    return run,[job],artifacts,p

@unittest.skipUnless(pins()["packageReady"],"C3 package witness pending; no C3 package acceptance")
class Consumer(unittest.TestCase):
    def test_save_retains_exact_parsed_snapshot_even_if_original_replaced(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);document=root/'own.docx';document.write_bytes(docx('Een mooi woord'))
            expected=docx('Een mooi ');replacement=docx('later unrelated replacement')
            session=Session.__new__(Session);session.document=document;session.proof=root;session.kind='writer'
            def act(*args):document.write_bytes(expected);return {'after':{'nodes':[]}}
            session.act=act
            def parse_and_replace(raw,kind,text):
                record=exact(raw,kind,text);document.write_bytes(replacement);return record
            with patch('native.exact',side_effect=parse_and_replace):record=session.save('Een mooi ','race-fixture')
            retained=root/'saved/writer-race-fixture.docx'
            self.assertEqual(retained.read_bytes(),expected);self.assertEqual(contract.digest(retained),record['fileSha256'])
    def test_modified_planner_is_rejected_before_helper_process(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);helper=root/'helper';helper.write_bytes(b'not executable; synthetic only')
            commands=SimpleNamespace(run=lambda *a,**k:self.fail('No helper process may run'))
            a={'nonce':'a'*32,'filesManifestSha256':contract.digest(contract.HERE/'files.json')}
            session=Session(a,root,root,root,helper,{'executableSha256':'b'*64},commands,helper,helper)
            changed=root/'changed-policy.py';changed.write_bytes(b'changed after authenticated freeze')
            session.policy=changed
            with self.assertRaisesRegex(ValueError,'immutable manifest'):session.invoke('perform',request={})
    def test_signature_exact_completed_classes(self):
        self.assertEqual(signature_kind(0,0,'','Signature=adhoc'),'ad-hoc')
        self.assertEqual(signature_kind(0,0,'','Authority=Developer ID Application: X'),'developer-id')
        text='code object is not signed at all'
        self.assertEqual(signature_kind(1,1,text,text),'unsigned')
    def test_incomplete_or_ambiguous_signature_never_unsigned(self):
        text='code object is not signed at all'
        for verify,display,a,b in [(None,None,text,text),(-9,-9,text,text),(1,1,'',text),(1,1,text,''),(1,2,text,text),(True,True,text,text),(0,1,text,text)]:
            with self.subTest(verify=verify,display=display,a=a,b=b),self.assertRaises(ValueError):signature_kind(verify,display,a,b)
    def test_duplicate_saved_xml_cannot_pass(self):
        with self.assertRaisesRegex(ValueError,'Duplicate'):exact(docx('Een mooi ',duplicate='wrong'),'writer','Een mooi ')
    def test_exact_saved_whitespace(self):
        self.assertEqual(exact(docx('Een mooi '),'writer','Een mooi ')['text'],'Een mooi ')
        with self.assertRaises(ValueError):exact(docx('Een mooi'),'writer','Een mooi ')
    def test_pptx_subtitle_and_two_shapes_are_independent(self):
        def pptx(subtitle):
            data=io.BytesIO()
            xml=f'<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:sp><a:t>Een mooi </a:t></p:sp><p:sp><a:t>{subtitle}</a:t></p:sp></p:sld>'
            with zipfile.ZipFile(data,'w') as z:z.writestr('ppt/slides/slide1.xml',xml)
            return data.getvalue()
        exact(pptx('Voeg een ondertitel toe'),'presentation','Een mooi ')
        with self.assertRaises(ValueError):exact(pptx('changed'),'presentation','Een mooi ')
    def test_own_mac_success_does_not_wait_for_other_platforms(self):
        r,j,a,p=metadata();self.assertFalse(package_metadata(r,j,a,p,now=1796036400)['otherPlatformsRequired'])
    def test_artifact_registration_after_upload_end_stays_bound_to_own_job(self):
        r,j,a,p=metadata();a[1]['created_at']='2026-11-30T10:55:01Z'
        self.assertEqual(package_metadata(r,j,a,p,now=1796036400)['artifacts']['report']['id'],p['reportArtifactId'])
    def test_artifact_and_upload_must_follow_all_gates_within_own_job(self):
        for fault in ['before-upload','before-gates','after-job','upload-before-gates','upload-end-before-start','upload-after-job','wrong-upload','duplicate-upload']:
            r,j,a,p=metadata();step=j[0]['steps'][-1]
            if fault=='before-upload':a[1]['created_at']='2026-11-30T10:51:30Z'
            if fault=='before-gates':a[1]['created_at']='2026-11-30T10:50:59Z'
            if fault=='after-job':a[1]['created_at']='2026-11-30T10:56:01Z'
            if fault=='upload-before-gates':step['started_at']='2026-11-30T10:50:59Z'
            if fault=='upload-end-before-start':step['completed_at']='2026-11-30T10:51:59Z'
            if fault=='upload-after-job':step['completed_at']='2026-11-30T10:56:01Z'
            if fault=='wrong-upload':step['name']='Unrelated successful upload'
            if fault=='duplicate-upload':j[0]['steps'].append(copy.deepcopy(step))
            with self.subTest(fault=fault),self.assertRaises(ValueError):package_metadata(r,j,a,p,now=1796036400)
    def test_wrong_source_attempt_gate_digest_duplicate_and_time_rejected(self):
        for fault in ['head','attempt','gate','digest','duplicate','early','expired','job']:
            r,j,a,p=metadata()
            if fault=='head':r['head_sha']='0'*40
            if fault=='attempt':r['run_attempt']=2
            if fault=='gate':j[0]['steps'][0]['conclusion']='failure'
            if fault=='digest':a[0]['digest']='sha256:'+'0'*64
            if fault=='duplicate':a.append(copy.deepcopy(a[0]))
            if fault=='early':a[0]['created_at']='2026-11-30T10:50:00Z'
            if fault=='expired':a[0]['expired']=True
            if fault=='job':j[0]['id']+=1
            with self.subTest(fault=fault),self.assertRaises(ValueError):package_metadata(r,j,a,p,now=1796036400)
    def test_official_zip_names_must_be_unique_and_safe(self):
        for names in [['../escape'],['/absolute'],['a/../b'],['same','same']]:
            b=io.BytesIO()
            with warnings.catch_warnings():
                warnings.simplefilter('ignore')
                with zipfile.ZipFile(b,'w') as z:
                    for name in names:z.writestr(name,'x')
            with zipfile.ZipFile(io.BytesIO(b.getvalue())) as z,self.assertRaises(ValueError):directory(z)
        # Windows ZipInfo normalizes separators on both read and write. Explicit
        # Mac-like raw row preserves this negative independently of host platform.
        row=SimpleNamespace(filename='a\\b',external_attr=0,file_size=1,compress_size=1,CRC=0)
        with self.assertRaises(ValueError):directory(SimpleNamespace(infolist=lambda:[row]))
    def test_cleanup_refuses_outside_or_mounted_descendant(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);own=root/'own';own.mkdir();child=own/'mount';child.mkdir()
            self.assertEqual(removable(own,root),own)
            with self.assertRaises(ValueError):removable(root,root)
            with patch('cleanup.os.path.ismount',side_effect=lambda p:Path(p)==child):
                with self.assertRaisesRegex(ValueError,'mounted child'):removable(own,root)
    def test_disabled_default_and_deadline_remain_closed(self):
        request=json.loads((contract.HERE/'request.disabled.json').read_bytes())
        self.assertFalse(any(request[n] for n in ['approved','allowNative','allowHost','allowDownload','allowBuild','allowMain','allowPublish','allowRetry']))
        with self.assertRaisesRegex(ValueError,'Disabled'):validate_request(request,{},contract.HERE,now=1796036400,verify_git=False)

    def test_frozen_request_source_manifest_scope_and_lifetime(self):
        # Synthetic authority is used only as data to the pure validator. It is
        # never persisted, dispatched or installed into the process environment.
        root=contract.HERE.parents[1];now=contract.utc('2026-11-30T11:00:00Z')
        a=dict(packageQualificationMode=contract.PACKAGE_MODE,approved=True,stage='native',allowNative=True,allowHost=True,allowDownload=True,
               signatureQualificationMode=contract.CI_MODE,allowCIUnsealedFunctional=True,
               allowResign=False,allowQuarantineChange=False,allowPrivacyGrant=False,allowDirectAppExecutable=False,
               allowBuild=False,allowMain=False,allowPublish=False,allowRetry=False,allowFeedbackSubmit=False,
               appCommit=APP,appTree=TREE,version='2026.48.2',cases=contract.CASES,
               userConsent='SYNTHETIC UNIT TEST DATA ONLY; NO EXECUTION AUTHORITY',nonce='a'*32,
               issuedUTC='2026-11-30T10:59:00Z',expiresUTC='2026-11-30T11:59:00Z',
               producerCommit='1'*40,producerTree='2'*40,package=pins()['package'],
               filesManifestSha256=contract.digest(contract.HERE/'files.json'),workflowSha256=contract.digest(root/contract.WORKFLOW))
        env=dict(GITHUB_ACTIONS='true',GITHUB_REPOSITORY=REPO,GITHUB_ACTOR='jungle-diff',GITHUB_EVENT_NAME='workflow_dispatch',GITHUB_RUN_ATTEMPT='1',GITHUB_SHA='1'*40,GITHUB_WORKFLOW_SHA='1'*40,
                 GITHUB_REF='refs/heads/'+contract.BRANCH,GITHUB_WORKFLOW_REF=REPO+'/'+contract.WORKFLOW+'@refs/heads/'+contract.BRANCH)
        self.assertEqual(validate_request(a,env,root,now=now,verify_git=False)['appCommit'],APP)
        for field,value in [('signatureQualificationMode','ad-hoc'),('allowCIUnsealedFunctional',False),('allowPublish',True),('allowRetry',True),('appTree','0'*40),('cases',['writer-word-delete']),('nonce','bad'),('expiresUTC','2026-11-30T12:00:00Z'),('filesManifestSha256','0'*64),('workflowSha256','0'*64)]:
            bad=dict(a);bad[field]=value
            with self.subTest(field=field),self.assertRaises(ValueError):validate_request(bad,env,root,now=now,verify_git=False)
        for field,value in [('GITHUB_RUN_ATTEMPT','2'),('GITHUB_SHA','0'*40),('GITHUB_WORKFLOW_SHA','0'*40),('GITHUB_ACTOR','foreign'),('GITHUB_REF','refs/heads/main')]:
            bad=dict(env);bad[field]=value
            with self.subTest(field=field),self.assertRaises(ValueError):validate_request(a,bad,root,now=now,verify_git=False)

if __name__=='__main__':unittest.main()
