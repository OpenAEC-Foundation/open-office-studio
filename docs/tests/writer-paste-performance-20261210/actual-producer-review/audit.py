"""Independent offline qualification of the already completed pinned producer."""
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import tempfile
from datetime import datetime, timedelta
from zipfile import ZipFile

HERE=Path(__file__).resolve().parent
REPO=Path(subprocess.check_output(['git','rev-parse','--show-toplevel'],cwd=HERE).decode().strip())
SOURCE='1f5091b5ea4a83474818f915567e2ae2526b325c'
PROPOSAL='ff0c63c3a1171a3a9b396e63ca99397d92507fed'
RUN,JOB,ARTIFACT=48545014158,149146743090,16406500552
EXPECTED_ZIP='83991513704a21f342b4b58d6f7259d83c806a28b7fdd7ce080b01dcad9cb817'
def sha(b): return hashlib.sha256(b).hexdigest()
def git(*args): return subprocess.check_output(['git',*args],cwd=REPO)
def source(p,ref=SOURCE): return git('show',ref+':'+p)
def stamp(s): return datetime.fromisoformat(s.replace('Z','+00:00'))
def audit():
    raw=HERE/'raw'
    run,jobs,arts=[json.loads((raw/(n+'.json')).read_bytes()) for n in ('run','jobs','artifacts')]
    assert (run['id'],run['run_attempt'],run['head_sha'],run['conclusion'],run['event'])==(RUN,1,SOURCE,'success','workflow_dispatch')
    assert run['actor']['login']==run['triggering_actor']['login']=='jungle-diff'
    assert run['head_branch']=='codex/writer-perf-kernel-20261210'
    assert run['head_commit']['tree_id']==git('rev-parse',SOURCE+'^{tree}').decode().strip()
    job,=jobs['jobs']; assert (job['id'],job['run_id'],job['run_attempt'],job['head_sha'],job['name'],job['conclusion'])==(JOB,RUN,1,SOURCE,'kern','success')
    assert job['labels']==['ubuntu-22.04']
    steps={s['name']:s for s in job['steps']}
    required=['Run actions/checkout@v4','Qualify bounded manual source and cleanup reserve','Run dtolnay/rust-toolchain@1.98.1','Vastgezette bouwgereedschappen installeren','Kernproeven draaien en beide WASM-modules bouwen','Bouwbestanden bewaren']
    assert all(steps[s]['conclusion']=='success' for s in required)
    artifact,=arts['artifacts']
    assert (artifact['id'],artifact['name'],artifact['size_in_bytes'],artifact['digest'],artifact['expired'])==(ARTIFACT,'tekstkern',10103613,'sha256:'+EXPECTED_ZIP,False)
    assert (artifact['workflow_run']['id'],artifact['workflow_run']['head_sha'])==(RUN,SOURCE)
    assert steps['Bouwbestanden bewaren']['started_at']<=artifact['created_at']<=steps['Bouwbestanden bewaren']['completed_at']<=job['completed_at']
    zipbytes=(HERE/'original-proof.zip').read_bytes(); assert len(zipbytes)==10103613 and sha(zipbytes)==EXPECTED_ZIP
    files={}
    with ZipFile(HERE/'original-proof.zip') as archive:
        assert archive.testzip() is None
        assert len(archive.namelist())==len(set(archive.namelist()))==10
        for name in archive.namelist():
            p=PurePosixPath(name); assert not p.is_absolute() and '..' not in p.parts and ':' not in name and '\\' not in name
            files[name]=archive.read(name)
    def unique(name):
        paths=[p for p in files if PurePosixPath(p).name==name]; assert len(paths)==1; return files[paths[0]]
    expected_names={'bouw.json','tekstkern-proefguard.json'}|{name+suffix for name in ('docx_edit','docx_layout') for suffix in ('.js','.d.ts','_bg.wasm','_bg.wasm.d.ts')}
    assert {PurePosixPath(n).name for n in files}==expected_names
    build=json.loads(unique('bouw.json')); guard=json.loads(unique('tekstkern-proefguard.json'))
    assert (build['bronCommit'],build['patchSha256'],build['rustc'],build['wasmBindgen'],build['wasmOpt'])==('4e982c3aea0065578604c3fe7727938533888f66','b40985c3ad03a53bb88d4f00147ec9a2f329f3e70d4aec0b6e48d15990a90cc0','rustc 1.98.1 (48a229cea 2026-09-01)','wasm-bindgen 0.2.129','wasm-opt version 132 (version_132)')
    assert guard['source']==SOURCE and guard['stopAtUTC']=='2026-12-10T14:35:00Z'
    assert (guard['checkoutCapMinutes'],guard['workMinutes'],guard['cleanupMinutes'],guard['publication'],guard['vendorReplacement'])==(5,45,10,False,False)
    checked,end,stop=map(stamp,(guard['checkedAtUTC'],guard['workEndUTC'],guard['stopAtUTC']))
    assert end-checked==timedelta(minutes=45) and end+timedelta(minutes=10)<=stop
    assert stamp(job['started_at'])<=checked<stamp(steps['Kernproeven draaien en beide WASM-modules bouwen']['started_at'])
    assert stamp(job['completed_at'])<end<stop
    assert stamp(steps['Run actions/checkout@v4']['completed_at'])-stamp(steps['Run actions/checkout@v4']['started_at'])<timedelta(minutes=5)
    changed=git('diff','--name-only',PROPOSAL,SOURCE).decode().splitlines()
    assert set(changed)=={'.github/workflows/tekstkern.yml','scripts/tekstkern-proefguard.mjs','scripts/tekstkern-proefguard.node-test.mjs'}
    for p in ['patches/tekstengine-nootnummering.patch','patches/tekstengine-nootnummering.json','scripts/bouw-tekstkern.py','vendor','src','src-tauri','package.json','pnpm-lock.yaml']:
        assert git('rev-parse',SOURCE+':'+p)==git('rev-parse',PROPOSAL+':'+p)
    assert sha(source('patches/tekstengine-nootnummering.patch'))==build['patchSha256']
    workflow=source('.github/workflows/tekstkern.yml').decode()
    assert all(x in workflow for x in ['timeout-minutes: 60','timeout-minutes: 5','timeout --signal=TERM --kill-after=5s','KERNEL_WORK_END_UTC','--controle','include-hidden-files: true'])
    lograw=(raw/'kernel-job.log').read_bytes(); assert sha(lograw)=='4e789b7b325250145b04f2d8ac41bd8f95b81276abddf7dfad8ecf2316618452'
    text=re.sub(r'\x1b\[[0-9;]*m','',lograw.decode('utf-8-sig'))
    assert SOURCE in text and json.dumps(guard,separators=(',',':')) in text
    # Each real test group has its own running count, actual named test lines
    # and result; this rules out silently successful empty filter invocations.
    groups=[]; current=None
    for line in text.splitlines():
        if '\tKernproeven draaien en beide WASM-modules bouwen\t' not in line: continue
        if m:=re.search(r'\brunning (\d+) tests?$',line):
            assert current is None; current={'running':int(m[1]),'names':[]}
        elif m:=re.search(r'\btest (\S+) \.\.\. ok$',line):
            assert current is not None; current['names'].append(m[1])
        elif m:=re.search(r'test result: ok\. (\d+) passed; (\d+) failed; (\d+) ignored; (\d+) measured;',line):
            assert current is not None
            passed,failed,ignored,measured=map(int,m.groups())
            assert passed==current['running']==len(current['names'])==len(set(current['names']))>0
            assert failed==ignored==measured==0
            current.update(passed=passed,failed=failed,ignored=ignored,measured=measured); groups.append(current); current=None
    assert current is None and [g['passed'] for g in groups]==[1,1,3,5,1,1,1,2,1,1,1,46,63]
    assert sum(g['passed'] for g in groups)==127
    new=['utf16_index::tests::slices_match_a_scan_from_the_start_at_every_offset','display_list::tests::shared_offsets_preserve_atomic_note_labels','resolve_lines::tests::shared_offsets_resolve_every_line_exactly_as_a_fresh_scan','display_list::tests::shared_offsets_resolve_every_line_exactly_as_a_fresh_scan']
    assert groups[1]['names']==[new[0]] and set(groups[2]['names'])==set(new[1:])
    labels=['office_story_budget','utf16_index::tests','shared_offsets_','field_caps','math_image','math_preview','chicago','noot','nootverwijzingen_gebruiken_de_ingestelde_nummering','nootverwijzingen_chicago_worden_voor_meting_herhaald','a_last_page_footnote_retains_constant_snapshot_entries_and_resumes_exactly','ops::table::tests','seed::tests']
    for g,label in zip(groups,labels): g['sourceFilter']=label
    baseline=Path('C:/Users/alper/.codex/worktrees/writer-perf-integration-20261210/open-office-studio/node_modules/@betteroffice/docx')
    assert json.loads((baseline/'package.json').read_bytes())['version']=='0.5.1'
    local=REPO/'.local'; local.mkdir(exist_ok=True)
    scratch=Path(tempfile.mkdtemp(prefix='producer-review-48545014158-',dir=local))
    for name,b in files.items():
        target=scratch/name; target.parent.mkdir(parents=True,exist_ok=True); target.write_bytes(b)
    metadata=scratch/'source-metadata.json'; metadata.write_bytes(source('patches/tekstengine-nootnummering.json'))
    contract_raw=subprocess.check_output(['node',str(HERE/'wasm-contract.cjs'),str(scratch),str(baseline),str(metadata)],cwd=REPO)
    contracts=json.loads(contract_raw); assert contracts['status']=='PASS_REAL_MODULE_NAME_KIND_CONTRACT'
    for role,name,count,expectedsha in [('edit','docx_edit',(30,298),'1db32dd84eeae175faba0d3c8cf7b417548bcabb9eff658b4c12161a70336ae1'),('layout','docx_layout',(12,33),'f561f484eae3b4a02f39fb3df7b389c7ca15ba30625a414ab1cd6572dbfdfc81')]:
        got=contracts['kernels'][role]
        assert got['sha256']==expectedsha==build['kernen'][name]['sha256']
        assert got['bytes']==build['kernen'][name]['bytes'] and (got['imports'],got['exports'])==count
    (HERE/'module-contracts.json').write_bytes(contract_raw)
    rootreceipt=(raw/'root-qualified.json').read_bytes()
    assert sha(rootreceipt)=='4b1fcf2264e19cb5f2e3a01eea557b93568383838f8f1e5c2ab8ab2beee21ff5'
    owner=json.loads(rootreceipt); assert (owner['downloadTransportAttempts'],owner['acceptedWholeArchives'])==(2,1)
    return dict(status='PASS_ACTUAL_PINNED_PRODUCER_AND_MODULE_CONTRACT_ONLY',run=RUN,attempt=1,job=JOB,source=SOURCE,sourceTree=run['head_commit']['tree_id'],reviewedProposal=PROPOSAL,
      proof=dict(artifact=ARTIFACT,bytes=len(zipbytes),sha256=EXPECTED_ZIP,expires=artifact['expires_at'],CRC='PASS',members=[dict(path=n,bytes=len(b),sha256=sha(b)) for n,b in files.items()],newGETByReviewer=False,ownerReportedTransportAttempts=2,acceptedWholeArchives=1),
      tests=dict(groups=groups,passed=127,failed=0,ignored=0,newNamedTests=new,oldControlsRetained=True,jobLogSha256=sha(lograw)),
      build=build,guard=guard,completion=dict(jobStarted=job['started_at'],jobCompleted=job['completed_at'],workEnd=guard['workEndUTC'],stop=guard['stopAtUTC'],withinWorkAndCleanupReserve=True),
      kernels=contracts['kernels'],sourceDelta=changed,actualBinariesParsedNoInstantiation=True,
      contractLimits='Exactly parsed import/export names and kinds match qualified npm0.5.1; no new application execution or JS wrapper/runtime test.',
      appSpeedup='NOT_MEASURED',applicationNativeOrBrowser='NOT_RUN',vendorReplacement=False,mainMerge=False,publication=False)

if __name__=='__main__':
    result=audit(); (HERE/'audit.json').write_bytes((json.dumps(result,indent=2)+'\n').encode())
    print(json.dumps({k:result[k] for k in ['status','source','run','job','appSpeedup']}))
