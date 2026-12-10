"""Read retained native output bytes; never starts an app or controls a process."""
from pathlib import Path
from io import BytesIO
import hashlib,json,posixpath,subprocess,zipfile,xml.etree.ElementTree as ET
from urllib.parse import unquote
HERE=Path(__file__).resolve().parent
RAW=HERE/'raw'
W='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
OLD='0be1dd258d75c10cc030fa4bc3d7ecc304bc0300'
NEW='06463900c679f0c2780006999f639f19dbdde215'
def sha(b): return hashlib.sha256(b).hexdigest()
def read(name): return json.loads((RAW/name).read_text(encoding='utf-8-sig'))
def tree(ref): return subprocess.check_output(['git','rev-parse',ref+'^{tree}'],cwd=HERE).decode().strip()
def normpath(p): return p.replace('\\','/').lower()
def docx(name,expected):
    raw=(RAW/name).read_bytes()
    with zipfile.ZipFile(BytesIO(raw)) as z:
        names=z.namelist(); assert len(names)==len(set(names)) and z.testzip() is None
        assert all(not n.startswith(('/', '\\')) and '..' not in n.split('/') for n in names)
        xml={n:ET.fromstring(z.read(n)) for n in names if n.endswith(('.xml','.rels'))}
        members=[dict(name=i.filename,bytes=i.file_size,crc=i.CRC,sha256=sha(z.read(i))) for i in z.infolist()]
        relationships=0
        for name,root in xml.items():
            if not name.endswith('.rels'): continue
            ids=[]
            base='' if name=='_rels/.rels' else posixpath.dirname(posixpath.dirname(name))
            for rel in root:
                ids.append(rel.attrib['Id']); relationships+=1
                if rel.attrib.get('TargetMode')=='External': continue
                target=unquote(rel.attrib['Target'].split('#')[0])
                if not target: continue
                resolved=posixpath.normpath(target.lstrip('/') if target.startswith('/') else posixpath.join(base,target))
                assert resolved in names, (name,target,resolved)
            assert len(ids)==len(set(ids))
    body=xml['word/document.xml'].find(W+'body'); assert body is not None
    assert len(list(body.iter(W+'p')))==1 and not list(body.iter(W+'tbl'))
    text=''.join(t.text or '' for t in body.iter(W+'t'))
    assert text==expected
    return dict(bytes=len(raw),sha256=sha(raw),characters=len(text),exactText=True,paragraphs=1,tables=0,XMLparts=len(xml),relationships=relationships,internalRelationshipTargetsResolved=True,members=members)
def audit():
    golden=read('canonical-manifest.json')['seed']; assert len(golden)==7579
    assert sha((RAW/'seed.docx').read_bytes())=='132e27128f41d9167e678d37940ac1db28c945882d17fb15712ab4d92b6c038f'
    out={n:docx(n,golden*factor) for n,factor in [('seed.docx',1),('old-preflight-checkpoint.docx',1),('old-final.docx',8),('old-undo.docx',4),('old-redo.docx',8),('old-preflight.docx',8),('new-preflight-checkpoint.docx',1)]}
    assert (RAW/'old-preflight.docx').read_bytes()==(RAW/'old-redo.docx').read_bytes()
    rows={r['checkpoint']:r for r in read('native-byte-audits.json')}
    for n in ['old-final.docx','old-undo.docx','old-redo.docx','new-preflight-checkpoint.docx']:
        r=rows[n]; assert r['exact'] and r['characters']==out[n]['characters'] and r['sha256']==out[n]['sha256'] and r['bytes']==out[n]['bytes']
    package=read('old-package-manifest.json'); assert package['source']==OLD
    assert tree(OLD)==tree('9d58401a8ea582a8c2dfdbc80e4e46a966bb2d23')==package['tree']=='388f49ab8f8e81bbc7f34a009fbb5ee928d79ff1'
    assert tree(NEW)==tree('588978d5feeaea806c02d41885d23772713409a8')=='1a641900267f261000bb933d31d55b801e47613c'
    procs={}
    for label,pid in [('old-preflight',19328),('old-reopen',2464),('new-preflight',28700)]:
        p=read(label+'-process.json'); e=read(label+'-exit.json')
        assert p['pid']==e['pid']==pid and e['exitObserved'] and e['exitCode']==0 and not e['forced'] and p['birthUTC']
        expected=package['installedExe']['path'] if label.startswith('old') else read('new-installed-identity.json')['path']
        assert normpath(p['path'])==normpath(expected)
        procs[label]=dict(process=p,exit=e,pathAndBirthRetained=True)
    e=read('old-large-exit.json'); assert e==dict(pid=22916,exitObserved=True,exitCode=0,forced=False)
    procs['old-large']=dict(exit=e,pathAndBirthRetained=False,limit='Exit observation only; no retained executable path/birth receipt for this PID.')
    identity=read('new-installed-identity.json'); assert identity['source']==NEW and identity['tree']==tree(NEW) and identity['signature']=='NotSigned'
    events=read('native-ui-events.json'); old=[e for e in events if e['tag'].startswith('old-')]
    by={e['tag']:e for e in old}
    for r in [1,2,3]:
        for action,key in [('select','Control_L+a'),('copy','Control_L+c'),('end','Control_L+End'),('paste','Control_L+v')]:
            e=by[f'old-round{r}-{action}']; assert e['key']==key and e['startedEpochMs']<e['completedEpochMs']
    for tag,key in [('old-final-save','Control_L+s'),('old-large-undo','Control_L+z'),('old-undo-save','Control_L+s'),('old-large-redo','Control_L+y'),('old-redo-save','Control_L+s')]:
        assert by[tag]['key']==key
    assert 'old-preflight.docx' in by['old-final-newprocess-reopen']['title']
    cleanup=read('cleanup-before-availability.json')
    return dict(status='PASS_WITH_LIMITS_OLD_NATIVE_DATA_AND_NEW_PREFLIGHT_ONLY',source=dict(old=OLD,oldTree=tree(OLD),new=NEW,newTree=tree(NEW)),documents=out,processReceipts=procs,oldEvents=old,newInstalledIdentity=identity,priorAvailabilityCleanup=cleanup,limits=['New candidate large copy/history outputs are not included in this initial receipt.','Normal-exit records are retained operator observations; old-large PID lacks executable path/birth binding.','Fresh-process old reopen is the working old-preflight.docx (byte-identical to retained old-redo), not a new export of old-final.','No independent pixel/timing/receiver-ack analysis; no original #366 fixture/reproduction claim.','This audit does not start apps, hash the live EXE again, or infer signed release acceptance.'])
if __name__=='__main__':
    result=audit(); (HERE/'audit.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8'); print(json.dumps({k:v for k,v in result.items() if k not in ['documents','oldEvents','priorAvailabilityCleanup']},indent=2))
