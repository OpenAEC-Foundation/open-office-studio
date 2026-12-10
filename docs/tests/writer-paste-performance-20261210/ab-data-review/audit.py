"""Independent read-only A/B data audit; never starts the browser or a run."""
import hashlib
from io import BytesIO
import json
from pathlib import Path
import subprocess
import xml.etree.ElementTree as E
from datetime import datetime

HERE=Path(__file__).resolve().parent
REPO=Path(subprocess.check_output(['git','rev-parse','--show-toplevel'],cwd=HERE).decode().strip())
AUTHOR=Path('C:/Users/alper/.codex/worktrees/writer-perf-20261210/open-office-studio')
SOURCE='78cc5daa725e0dd54aebce22c1fe777c2e133263'
MAT='d8590ab8c8d853af5ea49fd0b5de76de7175ed9fc06f2f05744308b310a73ffc'
ROOT_RECEIPT='4b1fcf2264e19cb5f2e3a01eea557b93568383838f8f1e5c2ab8ab2beee21ff5'
W='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
def sha(b): return hashlib.sha256(b).hexdigest()
def source(p): return subprocess.check_output(['git','show',SOURCE+':'+p],cwd=REPO)
def jsjson(x): return json.dumps(x,separators=(',',':'),ensure_ascii=False).encode()
def docx(raw):
    from zipfile import ZipFile
    with ZipFile(BytesIO(raw)) as z:
        assert z.testzip() is None and len(z.namelist())==len(set(z.namelist()))
        roots={n:E.fromstring(z.read(n)) for n in z.namelist() if n.endswith(('.xml','.rels'))}
    body=roots['word/document.xml'].find(W+'body'); assert body is not None
    assert len(list(body.iter(W+'p')))==1 and not list(body.iter(W+'tbl'))
    return ''.join(n.text or '' for n in body.iter(W+'t')),dict(XMLparts=len(roots),paragraphs=1,tables=0)
def verify_graph(graph):
    root=Path(graph['root']); actual={f.relative_to(root).as_posix() for f in root.rglob('*') if f.is_file()}
    for f in root.rglob('*'): assert not f.is_symlink()
    assert actual=={f['name'] for f in graph['files']} and len(actual)==1081
    for row in graph['files']:
        raw=(root/row['name']).read_bytes(); assert len(raw)==row['bytes'] and sha(raw)==row['sha256']
    assert sha(jsjson(graph['files']))==graph['closureSHA256']
    assert sha(jsjson([r for r in graph['files'] if not r['name'].endswith('.wasm')]))==graph['frontendSHA256']
    return dict(files=len(actual),closureSHA256=graph['closureSHA256'],frontendSHA256=graph['frontendSHA256'],currentPhysicalBytesRehashed=True)
def audit():
    materialraw=(HERE/'raw/materialization.json').read_bytes(); assert sha(materialraw)==MAT
    material=json.loads(materialraw); assert material['complete'] and material['privateOnly'] and material['notDistributable'] and material['filenamesRetainBaselineNames']
    rootraw=(HERE/'raw/root-qualified.json').read_bytes(); assert sha(rootraw)==ROOT_RECEIPT
    root=json.loads(rootraw); assert material['qualification']['receipt']==root and material['qualification']['receiptSHA256']==ROOT_RECEIPT
    assert root['run']==48545014158 and root['source']=='1f5091b5ea4a83474818f915567e2ae2526b325c' and root['tests']['passed']==127
    priorraw=subprocess.check_output(['git','show','910abbbfa846d7a6de8bcceb73c8a008ea276ddf:docs/tests/writer-paste-performance-20261210/actual-producer-review/audit.json'],cwd=REPO)
    assert sha(priorraw)=='b113340168280a6aba107c0c1804c0b29246b842f0d4549f5d511c8f2c91dc38'
    prior=json.loads(priorraw)
    for role in ['edit','layout']:
        assert prior['kernels'][role]['sha256']==root['kernels'][role]['sha256']
        assert prior['kernels'][role]['contractSha256']==root['kernels'][role]['abiSHA256']
    assert material['sourceMetadata']==json.loads(source('patches/tekstengine-nootnummering.json'))
    assert sha(source('patches/tekstengine-nootnummering.patch'))==root['build']['patchSha256']=='b40985c3ad03a53bb88d4f00147ec9a2f329f3e70d4aec0b6e48d15990a90cc0'
    assert material['candidateBuildMetadata']==root['build']
    graphA=material['baseline']; graphB=material['candidate']
    graphs={role:verify_graph(graph) for role,graph in [('A',graphA),('B',graphB)]}
    assert graphA['frontendSHA256']==graphB['frontendSHA256']=='e06980385b852d8cb6606631082f52838fd8f050a5692630056a27fc609af435'
    assert graphA['closureSHA256']=='7b1a8346971d5a28313c4ec2dee2d9aa86d8c7ee3c88c99f06a71e6d1f858839'
    assert graphB['closureSHA256']=='b8d96dd82a85095e5d3a819c9bc25e11cc7dc481ba9b188ed193f50c6a28fe9b'
    a={r['name']:r for r in graphA['files']}; b={r['name']:r for r in graphB['files']}; assert a.keys()==b.keys()
    differences=[n for n in a if a[n]!=b[n]]
    assert set(differences)=={v['name'] for v in graphA['kernels'].values()}
    for role in ['edit','layout']:
        file=graphA['kernels'][role]['name']; assert b[file]['sha256']==root['kernels'][role]['sha256']
        assert b[file]['bytes']==root['kernels'][role]['bytes']
    manifest=json.loads((HERE/'raw/fixture-manifest.json').read_bytes()); seed=manifest['seed']; assert len(seed)==7579
    fixture=(HERE/'raw/canonical.docx').read_bytes(); assert sha(fixture)=='132e27128f41d9167e678d37940ac1db28c945882d17fb15712ab4d92b6c038f'
    assert fixture==source('docs/tests/writer-paste-performance-20261210/fixtures/single-paragraph-canonical.docx')
    assert docx(fixture)[0]==seed
    harness=source('scripts/meet-writer-paste-diagnostic.mjs'); assert sha(harness)=='2d56068868d3e134e1b7468ea8084d49865f0ed09734ee58ddb84700c6585dd4'
    # This retained code asserts exact fresh-context body text after importing
    # the saved file, then records the snapshot; it creates no reexport file.
    assert 'assert.equal(await next.evaluate(() => window.__appApis.tekst().getEditorRef().getYrsSession().paragraphs("body").map(p => p.text).join("")), seed.repeat(8));' in harness.decode()
    audited={}; supervisors={}
    for label,role,graph in [('A','A',graphA),('B','B',graphB),('B-reverse','B',graphB),('A-reverse','A',graphA)]:
        p=HERE/'raw'/label; r=json.loads((p/'results.json').read_bytes()); s=json.loads((p/'supervisor.json').read_bytes()); request=json.loads((p/'request.json').read_bytes()); partial=json.loads((p/'partial.json').read_bytes()); v,=r['variants']; profile=r['comparisonProfile']
        assert r['source']==SOURCE and r['harnessSHA256']==sha(harness) and r['fixtureSHA256']==sha(fixture)
        assert r['complete'] and r['cleanup']==dict(browserClosed=True,serverClosed=True) and r['synthetic']
        assert not any(k in r for k in ['failure','cleanupError','deadlineExceeded']) and v['errors']==[]
        assert r['historyChecks'] and not r['engineProfile'] and v['mode']=='default'
        assert r['buildIdentity']==graph
        assert profile['role']==s['role']==request['role']==role and profile['requestSHA256']==sha((p/'request.json').read_bytes())
        assert profile['materializationReceiptSHA256']==request['materializationReceiptSHA256']==MAT and profile['rootReceiptSHA256']==ROOT_RECEIPT
        assert profile['childPid']==s['ownedChildPid']==partial['childPid'] and profile['supervisorPid']==s['supervisorPid']==request['supervisorPid']==partial['supervisorPid']
        assert (s['status'],s['exitCode'],s['signal'],s['timedOut'],s['cancelled'],s['outputLimit'],s['error'],s['ownedRootExitObserved'])==('PASS',0,None,False,False,False,None,True)
        assert request['maxRuntimeMs']==150000 and request['deadlineEpochMs']-request['startedEpochMs']==150000
        expiry=round(datetime.fromisoformat(request['expiryUTC'].replace('Z','+00:00')).timestamp()*1000)
        hardstop=round(datetime.fromisoformat('2026-12-10T14:35:00+00:00').timestamp()*1000)
        assert request['deadlineEpochMs']<=expiry<=hardstop
        assert profile['label']==request['label']==s['label']=='allocation2-'+label
        assert r['allocation']['maxRuntimeMs']==150000 and round(datetime.fromisoformat(r['allocation']['absoluteEndUTC'].replace('Z','+00:00')).timestamp()*1000)==request['deadlineEpochMs']
        assert s['startedEpochMs']==request['startedEpochMs']==r['allocation']['startedEpochMs']
        assert s['deadlineEpochMs']==request['deadlineEpochMs']
        assert s['startedEpochMs']<s['finishedEpochMs']<s['deadlineEpochMs']-20000
        assert partial['stage']=='COMPLETED' and partial['complete'] and partial['failure'] is None
        assert partial['cleanup']==r['cleanup'] and partial['atEpochMs']<=s['finishedEpochMs']
        for suffix,key in [('stdout','stdout'),('stderr','stderr')]:
            data=(p/suffix).read_bytes(); assert len(data)==s[key+'Bytes'] and sha(data)==s[key+'Sha256']
        assert s['stderrBytes']==0
        loaded=[]
        for phase in ['loadedKernels','reopenedKernels']:
            record=v[phase]; assert record['errors']==[] and len(record['loaded'])==len(record['expected'])==2
            assert record['startup']['autoAttachDisabled'] and record['startup']['sessionDetached']
            assert all(x['networkEnabled'] and x['resumed'] for x in record['startup']['workerSessions'])
            for entry in record['loaded']:
                pin=graphA['kernels'][entry['role']]; selected=next(f for f in graph['files'] if f['name']==pin['name'])
                assert (entry['sha256'],entry['bytes'],entry['status'],entry['transport'])==(selected['sha256'],selected['bytes'],200,'public-CDP-actual-response')
                assert entry['url']==r['origin']+pin['name']
                assert s['startedEpochMs']<entry['checkedAtEpochMs']<s['finishedEpochMs']
                loaded.append(dict(phase=phase,role=entry['role'],sha256=entry['sha256'],bytes=entry['bytes'],transport=entry['transport']))
            assert {x['role'] for x in record['loaded']}=={'edit','layout'}
        assert [(x['round'],x['characters']) for x in v['rounds']]==[(1,15158),(2,30316),(3,60632)]
        outputs=[]
        for name,copies,reported in [('default.docx',8,v['output']),('default-undo.docx',4,v['history'][0]),('default-redo.docx',8,v['history'][1])]:
            raw=(p/name).read_bytes(); text,stats=docx(raw); assert text==seed*copies and sha(raw)==reported['sha256'] and reported['exact'] and reported['characters']==len(text)
            outputs.append(dict(name=name,copies=copies,characters=len(text),sha256=sha(raw),bytes=len(raw),**stats))
        assert [x['key'] for x in v['history']]==['Control+z','Control+y']
        assert v['freshContextReopen']['pages']==v['freshContextReopen']['layoutPages']==15
        post=r['postRunBuildVerification']; assert post['complete'] and post['materializationReceiptSHA256']==MAT
        assert post['baselineClosureSHA256']==graphA['closureSHA256'] and post['candidateClosureSHA256']==graphB['closureSHA256']
        assert max(e['checkedAtEpochMs'] for e in v['reopenedKernels']['loaded'])<post['checkedAtEpochMs']<partial['atEpochMs']<s['finishedEpochMs']
        audited[label]=dict(role=role,browser=r['browser'],resultSha256=sha((p/'results.json').read_bytes()),origin=r['origin'],outputs=outputs,loadedRoles=loaded,supervisorRuntimeMs=s['finishedEpochMs']-s['startedEpochMs'],maxRuntimeMs=150000,normalOwnedExit=True,resourceCleanupReported=r['cleanup'],postGraphCheck=post,freshContext=dict(retainedSnapshotPages=15,sourceAssertedExactBodyText=True,reexportedFile='NOT_RETAINED',newNativeProcess='NOT_TESTED'))
        supervisors[label]=s
    labels=list(supervisors)
    for before,after in zip(labels,labels[1:]): assert supervisors[before]['finishedEpochMs']<supervisors[after]['startedEpochMs']
    assert len({a['origin'] for a in audited.values()})==4
    assert len({a['browser'] for a in audited.values()})==1
    sources=['scripts/meet-writer-paste-diagnostic.mjs','scripts/writer-kernel-ab.mjs','scripts/writer-ab-profile.mjs','scripts/writer-ab-network.mjs','scripts/writer-ab-own-command.mjs']
    return dict(status='PASS_AB_SYNTHETIC_DATA_SOURCE_LOADED_HASH_AND_CLOCKS_ONLY',source=SOURCE,harnessSha256=sha(harness),materializationReceiptSHA256=MAT,rootReceiptSHA256=ROOT_RECEIPT,priorIndependentProducerReview=dict(commit='910abbbfa846d7a6de8bcceb73c8a008ea276ddf',auditSha256=sha(priorraw),actualLoadedCandidateHashesMatch=True,contractScope='Exact real-module import/export names and kinds, reused on identical binary hashes'),privateNotDistributable=True,physicalGraphs=graphs,onlyChangedFileNames=differences,roles=audited,sourceHashes=[dict(path=p,sha256=sha(source(p))) for p in sources],noConcurrentRuns=True,performanceOrPixels='NOT_ASSESSED_BY_THIS_REVIEW',nativeAcceptance=False,privateBuildNotPR438Bundle=True,newExecution=False,newGET=False)
if __name__=='__main__':
    result=audit();(HERE/'audit.json').write_bytes((json.dumps(result,indent=2)+'\n').encode());print(json.dumps({'status':result['status'],'runtimes':{k:v['supervisorRuntimeMs'] for k,v in result['roles'].items()},'graphs':result['physicalGraphs']}))
