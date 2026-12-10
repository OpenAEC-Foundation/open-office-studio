"""Additive new-candidate audit. No GUI, downloads, process control or live EXE read."""
from pathlib import Path
import hashlib,importlib.util,json,subprocess
HERE=Path(__file__).resolve().parent
PRIOR=HERE.parent
RAW=HERE/'raw'
spec=importlib.util.spec_from_file_location('prior_native_audit',PRIOR/'audit.py')
base=importlib.util.module_from_spec(spec); spec.loader.exec_module(base)
def sha(b): return hashlib.sha256(b).hexdigest()
def read(name): return json.loads((RAW/name).read_text(encoding='utf-8-sig'))
def audit():
    priorraw=(PRIOR/'audit.json').read_bytes(); assert sha(priorraw)=='1adbb2698548eb7b415ca6eedfa8cb13451e4aa99c81ef29418d7cf0a9686228'
    assert sha((PRIOR/'index.json').read_bytes())=='152cff9de2fdeeb9009b4cbcee23c1be414aee3b512e665d70d3f71b4d327aa8'
    prior=json.loads(priorraw); seed=json.loads((PRIOR/'raw/canonical-manifest.json').read_text(encoding='utf-8-sig'))['seed']; assert len(seed)==7579
    installed=prior['newInstalledIdentity']; assert installed['source']=='06463900c679f0c2780006999f639f19dbdde215' and installed['sha256'].lower()=='6641dd39de0afafae3a0cff6e55d541ad397e38f85092029ad0e4ceaa9764967'
    assert base.tree(installed['source'])==base.tree('588978d5feeaea806c02d41885d23772713409a8')==installed['tree']=='1a641900267f261000bb933d31d55b801e47613c'
    base.RAW=RAW
    outputs={name:base.docx(name,seed*factor) for name,factor in [('new-final.docx',8),('new-undo.docx',4),('new-redo.docx',8),('new-preflight.docx',8)]}
    assert (RAW/'new-preflight.docx').read_bytes()==(RAW/'new-redo.docx').read_bytes()
    rows={r['checkpoint']:r for r in read('native-byte-audits.json')}
    for name in ['new-final.docx','new-undo.docx','new-redo.docx']:
        r=rows[name]; d=outputs[name]; assert r['exact'] and r['characters']==d['characters'] and r['bytes']==d['bytes'] and r['sha256']==d['sha256']
    procs={}
    for label,pid in [('new-large',19764),('new-reopen',19232)]:
        p=read(label+'-process.json'); e=read(label+'-exit.json')
        assert p['pid']==e['pid']==pid and e['exitObserved'] and e['exitCode']==0 and not e['forced']
        assert base.normpath(p['path'])==base.normpath(installed['path']) and p['birthUTC']
        procs[label]=dict(process=p,exit=e,pathAndBirthRetained=True)
    assert procs['new-large']['process']['pid']!=procs['new-reopen']['process']['pid']
    assert procs['new-large']['process']['birthUTC']<procs['new-reopen']['process']['birthUTC']
    events=[e for e in read('native-ui-events.json') if e['tag'].startswith('new-')]; by={e['tag']:e for e in events}
    for round in [1,2,3]:
        for action,key in [('select','Control_L+a'),('copy','Control_L+c'),('end','Control_L+End'),('paste','Control_L+v')]:
            e=by[f'new-round{round}-{action}']; assert e['key']==key and e['startedEpochMs']<e['completedEpochMs']
    for tag,key in [('new-final-save','Control_L+s'),('new-large-undo','Control_L+z'),('new-undo-save','Control_L+s'),('new-large-redo','Control_L+y'),('new-redo-save','Control_L+s')]:
        assert by[tag]['key']==key
    reopen=by['new-final-newprocess-reopen']; assert 'new-preflight.docx' in reopen['title']
    assert reopen['atUTC']>procs['new-reopen']['process']['birthUTC']
    return dict(status='PASS_BOUNDED_NEW_NATIVE_DATA_WITH_LIMITS',source=installed,oldReceiptSHA256=sha(priorraw),documents=outputs,processReceipts=procs,events=events,limits=['Installed PE identity is the retained operator hash/source/path record, not a second live EXE hash by this auditor.','Native event records and saved bytes are qualified; no independent receiver/input trace or pixel/timing benchmark.','Fresh-process reopen refers to new-preflight.docx, which is byte-identical to retained new-redo.docx. No fresh post-reopen export/readback XML is retained.','Retained screenshot is preserved without this auditor making a visible-content claim.','This synthetic canonical fixture is not the original #366 user document. Old-source receipt and missing old-large path/birth remain unchanged.','NotSigned remains NotSigned; no release/signing/platform-wide acceptance is inferred.'])
if __name__=='__main__':
    a=audit(); (HERE/'audit.json').write_text(json.dumps(a,indent=2)+'\n',encoding='utf8'); print(json.dumps({k:v for k,v in a.items() if k not in ['documents','events']},indent=2))
