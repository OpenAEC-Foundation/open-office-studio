"""Contract-only tests. No checkout/install/build/app/browser/CI operations."""
import copy
import ast
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import zipfile
from unittest.mock import patch

spec=importlib.util.spec_from_file_location('admin',Path(__file__).with_name('admin.py'))
admin=importlib.util.module_from_spec(spec);spec.loader.exec_module(admin)

class AdminContracts(unittest.TestCase):
    def request(self):
        r=admin.read(Path(__file__).with_name('request.disabled.json'))
        r.update(executionApproved=True,reviewApproved=True,nonce='a'*32,reference='synthetic root review')
        for role in ['application','producer','consumer','admin']:
            r[role]['source']=r[role]['source'] or 'd'*40;r[role]['tree']=r[role]['tree'] or 'e'*40
        r['admin'].update(reviewReceiptPath='qa/joint-c3/root-review.json',reviewReceiptSha256='f'*64,filesSha256='f'*64)
        r['cache'].update(reviewApproved=True,derivationReviewed=True,manifestSha256='a'*64)
        r['authority']=dict(issuedAtEpochMs=0,startNotAfterEpochMs=99999999)
        return r
    def clock(self,r):
        return dict(schema='chord380-absolute-budget-v2',profile='joint20',phaseCapsMs=admin.CAPS,startedAtMs=1000,workStopAtMs=1021000,cleanupStopAtMs=1141000,uploadStopAtMs=1201000,source=r['application']['source'],tree=r['application']['tree'],harnessSource=r['producer']['source'],harnessTree=r['producer']['tree'],runId='123',attempt='1')
    def test_disabled_template_rejects(self):
        with self.assertRaisesRegex(ValueError,'Disabled'):admin.validate_request(admin.read(Path(__file__).with_name('request.disabled.json')))
    def test_complete_synthetic_request(self):admin.validate_request(self.request())
    def test_unknown_producer_stays_closed_before_clock_or_checkout(self):
        r=self.request()
        with patch.object(admin,'PRODUCER',None):
            with self.assertRaisesRegex(ValueError,'producer pending'):admin.validate_request(r)
            with self.assertRaisesRegex(ValueError,'producer pending'):admin.start_gate(r,self.gate_env(r),1000)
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
        before=['git','-c','credential.helper=','fetch','--no-tags','origin',admin.APP]
        self.assertEqual(admin.provision_command(before,'app-fetch'),before[:5]+['--depth=1']+before[5:])
        self.assertNotIn('--depth=1',before)
        with self.assertRaises(ValueError):admin.provision_command(before+['main'],'app-fetch')
    def test_original_chromium_command_no_sudo_or_os_installer(self):
        self.assertEqual(admin.provision_command(['pnpm','exec','playwright','install','chromium'],'chromium'),['pnpm','exec','playwright','install','chromium'])
        with self.assertRaises(ValueError):admin.provision_command(['pnpm','exec','playwright','install','--with-deps','chromium'],'chromium')
        with self.assertRaises(ValueError):admin.provision_command(['sudo','apt-get','install','chromium'],'chromium')
        with self.assertRaises(ValueError):admin.provision_command(['pnpm','install'],'chromium')
    def test_other_commands_bytepreserved(self):
        command=['node','existing-builder','same-output']
        self.assertEqual(admin.provision_command(command,'frontend'),command)
    def test_workflow_closed_and_no_second_suite_builder(self):
        root=Path(__file__).resolve().parents[2]
        text=(root/'.github/workflows/joint-c3-browser-admin.yml').read_text()
        self.assertIn('if: ${{ false }}',text);self.assertIn('timeout-minutes: 20',text)
        self.assertEqual(text.count('fetch-depth: 1'),4)
        self.assertIn('node-version: 22',text);self.assertIn('version: 11.25.0',text)
        self.assertNotIn('restore-keys:',text);self.assertIn('sparse-checkout: qa',text)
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
            envelope=dict(schema='chord380-optimized-office-build-v2',variant='office',route='/office/',source=r['application']['source'],tree=r['application']['tree'],producer={k:r['producer'][k] for k in ['source','tree']},execution=dict(runId='123',attempt='1',workflowHead=env['GITHUB_SHA'],workflowRef=env['GITHUB_WORKFLOW_REF'],jobName='joint'),allocationSha256=admin.digest((app/'.local/chord380-approved.json').read_bytes()),budgetSha256=admin.digest(clockpath.read_bytes()),receiptSha256=admin.digest(receipt.read_bytes()),wrapperSha256=admin.digest(wrapper.read_bytes()),builderSha256=admin.digest((app/'scripts/writer-proefbuild.mjs').read_bytes()),scope='Separate reviewed QA producer; exact C3 Suite frontend only')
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
    def make_provider_bundle(self,root):
        provider=root/'provider';base=provider/'qa/cache';base.mkdir(parents=True)
        payload={'.local/lettertypen-cache/font.ttf':b'font','.local/woordenboeken-cache/dict':b'dict','.local/spelling-wasm/663989181ec0cd4b/oos_spelling.wasm':b'wasm'}
        external=dict(schema='joint-c2-prerequisite-cache-v1',files={k:dict(size=len(v),sha256=admin.digest(v)) for k,v in payload.items()})
        (base/'manifest.json').write_text(json.dumps(external));(base/'eol.json').write_text('synthetic reviewed receipt; NOT real EOL/cache acceptance')
        with zipfile.ZipFile(base/'resources.zip','w') as z:
            z.writestr('CACHE-MANIFEST.json',b'original provenance metadata')
            for name,data in payload.items():z.writestr(name,data)
        contract=self.request()['cache'];p=contract['provider'];p.update(archivePath='qa/cache/resources.zip',manifestPath='qa/cache/manifest.json',derivationReceiptPath='qa/cache/eol.json',archiveBytes=(base/'resources.zip').stat().st_size,archiveSha256=admin.digest((base/'resources.zip').read_bytes()),embeddedManifestSha256=admin.digest(b'original provenance metadata'),derivationReceiptSha256=admin.digest((base/'eol.json').read_bytes()))
        contract['manifestSha256']=admin.digest((base/'manifest.json').read_bytes())
        return provider,contract
    def test_provider_zip_exact_payloads_no_alias(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);provider,contract=self.make_provider_bundle(root);app=root/'app';app.mkdir()
            result=admin.restore_bundle(provider,app,contract)
            self.assertFalse(result['aliasCreated']);self.assertFalse(result['cargo']);self.assertEqual(result['payloadCount'],3)
            self.assertFalse((app/'.local/spelling-wasm/f3518dadbbf2a045').exists())
    def test_provider_unknown_member_blocks_before_app_write(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);provider,contract=self.make_provider_bundle(root);app=root/'app';app.mkdir();path=provider/'qa/cache/resources.zip'
            with zipfile.ZipFile(path,'a') as z:z.writestr('../escape',b'x')
            contract['provider'].update(archiveBytes=path.stat().st_size,archiveSha256=admin.digest(path.read_bytes()))
            with self.assertRaisesRegex(ValueError,'entryset'):admin.restore_bundle(provider,app,contract)
            self.assertEqual(list(app.iterdir()),[])
    def test_eol_review_and_provider_pin_required(self):
        for mutation in ['review','pin','wrongpin','receipt']:
            r=self.request()
            if mutation=='review':r['cache']['derivationReviewed']=False
            if mutation=='pin':r['cache']['provider']['source']=None
            if mutation=='wrongpin':r['cache']['provider']['source']='0'*40
            if mutation=='receipt':r['cache']['provider']['derivationReceiptSha256']=None
            with self.subTest(mutation=mutation),self.assertRaises(ValueError):admin.validate_request(r)
    def test_provider_digests_reject_before_app_write(self):
        for key in ['archiveSha256','embeddedManifestSha256','derivationReceiptSha256']:
            with self.subTest(key=key),tempfile.TemporaryDirectory() as folder:
                root=Path(folder);provider,contract=self.make_provider_bundle(root);app=root/'app';app.mkdir();contract['provider'][key]='0'*64
                with self.assertRaises(ValueError):admin.restore_bundle(provider,app,contract)
                self.assertEqual(list(app.iterdir()),[])
    def test_provider_payload_mismatch_not_accepted_by_archive_hash(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);provider,contract=self.make_provider_bundle(root);app=root/'app';app.mkdir();m=provider/'qa/cache/manifest.json'
            data=json.loads(m.read_bytes());data['files']['.local/woordenboeken-cache/dict']['sha256']='0'*64;m.write_text(json.dumps(data));contract['manifestSha256']=admin.digest(m.read_bytes())
            with self.assertRaisesRegex(ValueError,'member hash'):admin.restore_bundle(provider,app,contract)
            self.assertEqual(list(app.iterdir()),[])
    def test_provider_reuse_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);provider,contract=self.make_provider_bundle(root);app=root/'app';app.mkdir();admin.restore_bundle(provider,app,contract)
            with self.assertRaisesRegex(ValueError,'Fresh'):admin.restore_bundle(provider,app,contract)
    def test_provider_file_cannot_escape_checkout(self):
        with tempfile.TemporaryDirectory() as folder:
            with self.assertRaisesRegex(ValueError,'Unsafe provider'):admin.provider_file(Path(folder),'../outside')
    def gate_env(self,r):
        return dict(GITHUB_EVENT_NAME='workflow_dispatch',GITHUB_ACTOR='jungle-diff',GITHUB_RUN_ATTEMPT='1',GITHUB_WORKFLOW_REF=admin.REGISTERED_REF,GITHUB_REF='refs/heads/codex/joint-c3-browser-admin-20261130',WORKFLOW_SHA=r['admin']['source'],GITHUB_SHA=r['admin']['source'])
    def actual_inline_gate(self):
        text=(Path(__file__).resolve().parents[2]/'.github/workflows/office-tab-focus.yml').read_text()
        start=text.index("          import json,os,re,time\n");end=text.index('          PY\n',start)
        script='\n'.join(line[10:] for line in text[start:end].splitlines())
        parsed=ast.parse(script);function=next(n for n in parsed.body if isinstance(n,ast.FunctionDef) and n.name=='start_gate')
        own=next(n for n in ast.parse(Path(__file__).with_name('admin.py').read_text()).body if isinstance(n,ast.FunctionDef) and n.name=='start_gate')
        self.assertEqual(ast.dump(function,include_attributes=False),ast.dump(own,include_attributes=False))
        context=dict(require=admin.require,re=admin.re,REGISTERED_REF=admin.REGISTERED_REF,PRODUCER=admin.PRODUCER)
        exec(compile(ast.Module(body=[function],type_ignores=[]),'actual-first-inline-gate','exec'),context)
        return context['start_gate']
    def test_actual_inline_context_gate_accepts_exact_route_only(self):
        r=self.request();env=self.gate_env(r);gate=self.actual_inline_gate();self.assertTrue(gate(r,env,1000))
        for key,value in [('GITHUB_EVENT_NAME','push'),('GITHUB_ACTOR','another-user'),('GITHUB_RUN_ATTEMPT','2'),('GITHUB_WORKFLOW_REF',admin.REGISTERED_REF.replace('office-tab-focus.yml','joint-c3-browser-admin.yml')),('GITHUB_REF','refs/heads/main'),('GITHUB_WORKFLOW_REF',admin.REGISTERED_REF.replace('refs/heads/codex/joint-c3-browser-admin-20261130','refs/heads/main')),('WORKFLOW_SHA','0'*40),('GITHUB_SHA','0'*40)]:
            wrong=dict(env);wrong[key]=value
            with self.subTest(key=key,value=value),self.assertRaises(ValueError):gate(r,wrong,1000)
    def test_actual_inline_nonce_and_stale_authority(self):
        gate=self.actual_inline_gate();r=self.request();env=self.gate_env(r)
        for mutate in [lambda q:q.update(nonce='old'),lambda q:q.update(reviewApproved=False),lambda q:q['authority'].update(issuedAtEpochMs=1001),lambda q:q['authority'].update(startNotAfterEpochMs=1200999),lambda q:q['authority'].update(startNotAfterEpochMs=None)]:
            wrong=copy.deepcopy(r);mutate(wrong)
            with self.assertRaises(ValueError):gate(wrong,env,1000)
        r['authority'].update(issuedAtEpochMs=1000,startNotAfterEpochMs=1201000);self.assertTrue(gate(r,env,1000))
    def test_registered_entry_is_manual_only_and_null_authority_is_not_go(self):
        text=(Path(__file__).resolve().parents[2]/'.github/workflows/office-tab-focus.yml').read_text()
        self.assertIn('  workflow_dispatch:',text);self.assertNotIn('pull_request:',text);self.assertNotIn('  push:',text)
        self.assertIn("github.actor == 'jungle-diff'",text);self.assertIn('github.run_attempt == 1',text)
        self.assertLess(text.index('start_gate(r,os.environ,start)'),text.index('actions/checkout'))
        self.assertIn('WORKFLOW_SHA: ${{ github.workflow_sha }}',text)
        r=admin.read(Path(__file__).with_name('request.disabled.json'));self.assertIsNone(r['nonce']);self.assertEqual(r['authority'],dict(issuedAtEpochMs=None,startNotAfterEpochMs=None))

if __name__=='__main__':unittest.main(verbosity=2)
