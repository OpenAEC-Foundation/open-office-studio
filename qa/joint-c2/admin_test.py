"""Contract-only tests. No checkout/install/build/app/browser/CI operations."""
import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec=importlib.util.spec_from_file_location('admin',Path(__file__).with_name('admin.py'))
admin=importlib.util.module_from_spec(spec);spec.loader.exec_module(admin)

class AdminContracts(unittest.TestCase):
    def request(self):
        r=admin.read(Path(__file__).with_name('request.disabled.json'))
        r.update(executionApproved=True,reviewApproved=True,nonce='a'*32,reference='synthetic root review')
        for role in ['application','producer','consumer','admin']:
            r[role]['source']=r[role]['source'] or 'd'*40;r[role]['tree']=r[role]['tree'] or 'e'*40
        r['admin'].update(reviewReceiptPath='qa/joint-c2/root-review.json',reviewReceiptSha256='f'*64,filesSha256='f'*64)
        r['cache'].update(reviewApproved=True,key='exact-no-prefix-restore',manifestSha256='a'*64)
        return r
    def clock(self,r):
        return dict(schema='chord380-absolute-budget-v2',profile='joint20',phaseCapsMs=admin.CAPS,startedAtMs=1000,workStopAtMs=1021000,cleanupStopAtMs=1141000,uploadStopAtMs=1201000,source=r['application']['source'],tree=r['application']['tree'],harnessSource=r['producer']['source'],harnessTree=r['producer']['tree'],runId='123',attempt='1')
    def test_disabled_template_rejects(self):
        with self.assertRaisesRegex(ValueError,'Disabled'):admin.validate_request(admin.read(Path(__file__).with_name('request.disabled.json')))
    def test_complete_synthetic_request(self):admin.validate_request(self.request())
    def test_each_role_wrong_source_rejects(self):
        for role in ['application','producer','consumer']:
            r=self.request();r[role]['source']='0'*40
            with self.subTest(role=role),self.assertRaisesRegex(ValueError,'source changed'):admin.validate_request(r)
    def test_no_cache_approval(self):
        r=self.request();r['cache']['reviewApproved']=False
        with self.assertRaisesRegex(ValueError,'cache allocation'):admin.validate_request(r)
    def test_no_review_file_escape(self):
        r=self.request();r['admin']['reviewReceiptPath']='../outside.json'
        with self.assertRaisesRegex(ValueError,'review receipt'):admin.validate_request(r)
    def test_original_clock_accepts(self):
        r=self.request();c=self.clock(r);r['expiresAtEpochMs']=c['uploadStopAtMs']
        admin.validate_clock(c,r,{'GITHUB_RUN_ID':'123','GITHUB_RUN_ATTEMPT':'1'},1001)
    def test_clock_reset_caps_attempt_or_expiry_reject(self):
        r=self.request();c=self.clock(r);r['expiresAtEpochMs']=c['uploadStopAtMs']
        for key,value in [('workStopAtMs',c['workStopAtMs']+1),('profile','solo15'),('attempt','2'),('phaseCapsMs',{})]:
            wrong=copy.deepcopy(c);wrong[key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):admin.validate_clock(wrong,r,{'GITHUB_RUN_ID':'123','GITHUB_RUN_ATTEMPT':'1'},1001)
        r['expiresAtEpochMs']+=1
        with self.assertRaises(ValueError):admin.validate_clock(c,r,{'GITHUB_RUN_ID':'123','GITHUB_RUN_ATTEMPT':'1'},1001)
    def test_setup_includes_time_before_adapter(self):
        r=self.request();c=self.clock(r);r['expiresAtEpochMs']=c['uploadStopAtMs']
        with self.assertRaisesRegex(ValueError,'setup deadline'):admin.validate_clock(c,r,{'GITHUB_RUN_ID':'123','GITHUB_RUN_ATTEMPT':'1'},361000)
    def test_shallow_only_expected_fetch(self):
        before=['git','-c','credential.helper=','fetch','--no-tags','origin',admin.C2]
        self.assertEqual(admin.provision_command(before,'app-fetch'),before[:5]+['--depth=1']+before[5:])
        self.assertNotIn('--depth=1',before)
        with self.assertRaises(ValueError):admin.provision_command(before+['main'],'app-fetch')
    def test_chromium_os_dependencies_exact_command(self):
        self.assertEqual(admin.provision_command(['pnpm','exec','playwright','install','chromium'],'chromium'),['pnpm','exec','playwright','install','--with-deps','chromium'])
        with self.assertRaises(ValueError):admin.provision_command(['pnpm','install'],'chromium')
    def test_other_commands_bytepreserved(self):
        command=['node','existing-builder','same-output']
        self.assertEqual(admin.provision_command(command,'frontend'),command)
    def make_cache(self,base):
        cache=base/'cache';files=cache/'files'
        for path in ['.local/lettertypen-cache/font.ttf','.local/woordenboeken-cache/dict','.local/spelling-wasm/hash/oos_spelling.wasm']:
            p=files/path;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b'synthetic bytes, not valid resource proof')
        manifest=dict(schema='joint-c2-prerequisite-cache-v1',files=admin.inventory(files));raw=json.dumps(manifest).encode();(cache/'manifest.json').write_bytes(raw)
        return cache,admin.digest(raw)
    def test_cache_full_inventory_restore(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);cache,sha=self.make_cache(root);app=root/'app';app.mkdir();m=admin.restore_cache(cache,app,sha)
            for name,value in m['files'].items():self.assertEqual(admin.digest((app/name).read_bytes()),value['sha256'])
            with self.assertRaisesRegex(ValueError,'Fresh'):admin.restore_cache(cache,app,sha)
    def test_cache_extra_or_changed_blocks_before_copy(self):
        for mutation in ['extra','changed','digest']:
            with self.subTest(mutation=mutation),tempfile.TemporaryDirectory() as folder:
                root=Path(folder);cache,sha=self.make_cache(root);app=root/'app';app.mkdir()
                if mutation=='extra':(cache/'files/other').write_text('x')
                if mutation=='changed':(cache/'files/.local/woordenboeken-cache/dict').write_text('bad')
                if mutation=='digest':sha='0'*64
                with self.assertRaises(ValueError):admin.restore_cache(cache,app,sha)
                self.assertEqual(list(app.iterdir()),[])
    def test_manifest_does_not_allow_unrelated_cache_path(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);cache,sha=self.make_cache(root);(cache/'files/unrelated.js').write_text('x')
            manifest=dict(schema='joint-c2-prerequisite-cache-v1',files=admin.inventory(cache/'files'));raw=json.dumps(manifest).encode();(cache/'manifest.json').write_bytes(raw)
            app=root/'app';app.mkdir()
            with self.assertRaisesRegex(ValueError,'Unapproved'):admin.restore_cache(cache,app,admin.digest(raw))
    def test_workflow_closed_and_no_second_suite_builder(self):
        root=Path(__file__).resolve().parents[2]
        text=(root/'.github/workflows/joint-c2-browser-admin.yml').read_text()
        self.assertIn('if: ${{ false }}',text);self.assertIn('timeout-minutes: 20',text)
        self.assertEqual(text.count('fetch-depth: 1'),3)
        self.assertIn('node-version: 22',text);self.assertIn('version: 11.25.0',text)
        self.assertNotIn('restore-keys:',text);self.assertIn('fail-on-cache-miss: true',text)
        self.assertNotIn('pnpm install',text);self.assertNotIn('cargo ',text)
        self.assertLess(text.index('FIRST process'),text.index('actions/checkout'))
        source=(Path(__file__).with_name('admin.py')).read_text()
        self.assertIn("'counter27-consumer',phase='consumers'",source)
        self.assertIn("module.main(counter27_stage=consumer_callback)",source)
    def test_counter_request_binds_actual_shared_output_and_clock(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);app=root/'application';producer=root/'producer';consumer=root/'consumer'
            for path in [app/'.local',app/'scripts',producer/'qa/sxc-chord-render/optimized',consumer]:path.mkdir(parents=True)
            wrapper=producer/'qa/sxc-chord-render/optimized/build-app.mjs';wrapper.write_bytes(b'reviewed producer wrapper')
            review=producer/'qa/sxc-chord-render/optimized/review-manifest.json';review.write_bytes(b'reviewed manifest')
            (app/'scripts/writer-proefbuild.mjs').write_bytes(b'canonical existing builder')
            (app/'.local/chord380-approved.json').write_bytes(b'original allocation')
            receipt=app/'.local/chord380-optimized-office.build.json';receipt.write_bytes(b'actual suite receipt')
            clockpath=root/'absolute-clock.json';clockpath.write_bytes(b'original clock bytes')
            r=self.request();clock=self.clock(r)
            env=dict(GITHUB_SHA='1'*40,GITHUB_WORKFLOW_REF='repo/workflow@ref',GITHUB_JOB='joint',CHORD380_BUDGET=str(clockpath))
            envelope=dict(schema='chord380-optimized-office-build-v2',variant='office',route='/office/',source=r['application']['source'],tree=r['application']['tree'],producer={k:r['producer'][k] for k in ['source','tree']},execution=dict(runId='123',attempt='1',workflowHead=env['GITHUB_SHA'],workflowRef=env['GITHUB_WORKFLOW_REF'],jobName='joint'),allocationSha256=admin.digest((app/'.local/chord380-approved.json').read_bytes()),budgetSha256=admin.digest(clockpath.read_bytes()),receiptSha256=admin.digest(receipt.read_bytes()),wrapperSha256=admin.digest(wrapper.read_bytes()),builderSha256=admin.digest((app/'scripts/writer-proefbuild.mjs').read_bytes()),scope='Separate reviewed QA producer; exact C2 Suite frontend only')
            envelope_path=app/'.local/chord380-optimized-office.office-envelope.json';envelope_path.write_text(json.dumps(envelope))
            # Original retained consumer request is copied only for these pure contracts.
            template=dict(allocation={},qa={},producer={},build={},output={},deadlines={},supervision=dict(wrapperPath='qa/sxc-chord-render/optimized/supervisor.py',budgetModulePath='qa/sxc-chord-render/optimized/budget.mjs'))
            for name in ['supervisor.py','budget.mjs']:(producer/'qa/sxc-chord-render/optimized'/name).write_text('exact '+name)
            with patch.dict(admin.os.environ,env):
                q=admin.counter_request(template,r,clock,(app,producer,consumer))
                self.assertEqual(q['build']['appRoot'],str(app));self.assertEqual(q['build']['expectedEnvelope'],envelope)
                self.assertEqual(q['deadlines']['workDeadlineEpochMs'],clock['workStopAtMs']);self.assertEqual(q['supervision']['budgetSha256'],admin.digest(clockpath.read_bytes()))
                self.assertEqual(q['allocation']['expiresAt'],'1970-01-01T00:20:01.000Z')
                self.assertEqual(template['allocation'],{})
                envelope['source']='0'*40;envelope_path.write_text(json.dumps(envelope))
                with self.assertRaisesRegex(ValueError,'complete contract'):admin.counter_request(template,r,clock,(app,producer,consumer))

if __name__=='__main__':unittest.main(verbosity=2)
