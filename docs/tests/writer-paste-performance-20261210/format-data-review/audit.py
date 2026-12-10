"""Offline retained-data audit. No converter, SDK, GUI, build or GET."""
from collections import Counter
import hashlib
from io import BytesIO
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import xml.etree.ElementTree as E
from zipfile import ZipFile, is_zipfile

HERE=Path(__file__).resolve().parent
REPO=Path(subprocess.check_output(['git','rev-parse','--show-toplevel'],cwd=HERE).decode().strip())
APP='06463900c679f0c2780006999f639f19dbdde215'
TREE='1a641900267f261000bb933d31d55b801e47613c'
W='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
ODF='urn:oasis:names:tc:opendocument:xmlns:'
T='{'+ODF+'text:1.0}';O='{'+ODF+'office:1.0}';S='{'+ODF+'style:1.0}';D='{'+ODF+'drawing:1.0}';B='{'+ODF+'table:1.0}'
def sha(b): return hashlib.sha256(b).hexdigest()
def source(p): return subprocess.check_output(['git','show',APP+':'+p],cwd=REPO)
def readzip(filename,size,digest,members):
    raw=filename.read_bytes(); assert len(raw)==size and sha(raw)==digest
    with ZipFile(filename) as z:
        assert z.testzip() is None and len(z.namelist())==len(set(z.namelist()))==members
        data={}
        for n in z.namelist():
            p=PurePosixPath(n); assert not p.is_absolute() and '..' not in p.parts and '\\' not in n and ':' not in n
            data[n]=z.read(n)
    inv=[dict(path=n,bytes=len(b),sha256=sha(b)) for n,b in data.items()]
    return data,inv
def xml_features(raw):
    """Independent XML paragraph multiset and bounded structural feature count."""
    texts=[]; features=Counter(); parsed=0
    if is_zipfile(BytesIO(raw)):
        with ZipFile(BytesIO(raw)) as z:
            assert z.testzip() is None and len(z.namelist())==len(set(z.namelist()))
            odf='content.xml' in z.namelist()
            if odf: names=[n for n in ('content.xml','styles.xml') if n in z.namelist()]
            else: names=[n for n in z.namelist() if n=='word/document.xml' or n.startswith('word/') and n.endswith('.xml') and any(PurePosixPath(n).name.startswith(p) for p in ('header','footer','footnotes','endnotes','comments'))]
            parsed_xml={n:E.fromstring(z.read(n)) for n in z.namelist() if n.endswith(('.xml','.rels'))}
            roots=[parsed_xml[n] for n in names]
            parsed=len(parsed_xml)
    else: odf=True; roots=[E.fromstring(raw)]; parsed=1
    for root in roots:
        for n in root.iter():
            if odf:
                if n.tag in (T+'p',T+'h'):
                    text=' '.join(''.join(n.itertext()).split())
                    if text: texts.append(text)
                if n.tag in {T+'changed-region',O+'annotation',T+'note',D+'image',B+'table',S+'header',S+'footer'}: features[n.tag]+=1
            else:
                if n.tag==W+'p':
                    text=' '.join(''.join(c.text or '' for c in n.iter() if c.tag in (W+'t',W+'delText')).split())
                    if text: texts.append(text)
                if n.tag in {W+x for x in ('ins','del','footnote','endnote','comment','tbl','drawing','hdr','ftr')}: features[n.tag]+=1
    return dict(texts=sorted(texts),features=dict(features),xmlPartsParsed=parsed)
def api(family,runid,jobid,artifactid,size,digest):
    raw=HERE/'raw'/family
    run,jobs,arts=[json.loads((raw/(n+'.json')).read_bytes()) for n in ('run','jobs','artifacts')]
    assert (run['id'],run['run_attempt'],run['head_sha'],run['conclusion'])==(runid,1,APP,'success')
    assert run['head_commit']['tree_id']==TREE
    job,=jobs['jobs']; assert (job['id'],job['run_id'],job['head_sha'],job['conclusion'])==(jobid,runid,APP,'success')
    artifact,=arts['artifacts']; assert (artifact['id'],artifact['size_in_bytes'],artifact['digest'],artifact['expired'])==(artifactid,size,'sha256:'+digest,False)
    assert (artifact['workflow_run']['id'],artifact['workflow_run']['head_sha'])==(runid,APP)
    assert job['started_at']<=artifact['created_at']<=job['completed_at']
    return dict(run=runid,attempt=1,job=jobid,jobName=job['name'],conclusion='success',artifact=artifactid,artifactBytes=size,artifactSha256=digest,expiry=artifact['expires_at'],jobStarted=job['started_at'],jobCompleted=job['completed_at'])
def audit():
    assert subprocess.check_output(['git','rev-parse',APP+'^{tree}'],cwd=REPO).decode().strip()==TREE
    merge=json.loads((HERE/'raw/merge-tree-api.json').read_bytes())
    assert merge['sha']=='c45a81eed51a530e5acc8cb6e2112fd191f8ac59' and merge['tree']['sha']==TREE
    assert [r['sha'] for r in merge['parents']]==['9d58401a8ea582a8c2dfdbc80e4e46a966bb2d23',APP]
    loghashes={}
    for family,digest in [('formats','74d7a7ddac541e578dcf87e3fc762bf4411f126bcf4c555fb641ff24ae4b6d09'),('matrix','c2ee94939a573bd7fbeef9597c14668ac7d4507529e9673d68b76cac0e3aa697')]:
        raw=(HERE/'raw'/(family+'-job.txt')).read_bytes(); assert sha(raw)==digest
        text=raw.decode('utf-8-sig')
        assert '+'+merge['sha']+':refs/remotes/pull/438/merge' in text
        assert 'HEAD is now at c45a81e Merge '+APP+' into '+merge['parents'][0]['sha'] in text
        assert re.search(r'Z '+merge['sha']+r'$',text,re.M)
        assert 'OOS_NOOT_WASM' not in text and 'OOS_NOOT_LAYOUT_WASM' not in text
        loghashes[family]=digest
    fmeta=api('formats',48549265768,149161569203,16407122574,2123395,'25146c153839913347745eb0f59239d943e6a85ca072061c9402346e3b165c0f')
    mmeta=api('matrix',48549265677,149161569077,16407837790,5595,'735de56fdee6f7c41ee237efedeee4cd19c0a3efd486f219b85e4aaf326c43fd')
    files,finv=readzip(HERE/'formats-original.zip',fmeta['artifactBytes'],fmeta['artifactSha256'],1742)
    matrix,minv=readzip(HERE/'matrix-original.zip',mmeta['artifactBytes'],mmeta['artifactSha256'],3)
    assert set(matrix)=={'engines.json','rapport.json','resultaten.json'}
    (HERE/'formats-members.json').write_bytes((json.dumps(finv,indent=2)+'\n').encode())
    (HERE/'matrix-members.json').write_bytes((json.dumps(minv,indent=2)+'\n').encode())
    prefix,=[n[:-len('engine.json')] for n in files if n.endswith('/engine.json')]
    engine=json.loads(files[prefix+'engine.json']); me=json.loads(matrix['engines.json'])
    expected={'edit':'1db32dd84eeae175faba0d3c8cf7b417548bcabb9eff658b4c12161a70336ae1','layout':'f561f484eae3b4a02f39fb3df7b389c7ca15ba30625a414ab1cd6572dbfdfc81'}
    roles={}
    for role,stem in [('edit','docx_edit'),('layout','docx_layout')]:
        raw=source('vendor/tekstengine/'+stem+'_bg.wasm'); assert sha(raw)==expected[role]
        assert engine[role+'Sha256']==expected[role]
        assert me['tekst']['kernen'][role]==dict(pad='vendor/tekstengine/'+stem+'_bg.wasm',bytes=len(raw),sha256=expected[role])
        roles[role]=dict(path='vendor/tekstengine/'+stem+'_bg.wasm',bytes=len(raw),sha256=sha(raw),formatsRecordedHash=True,matrixRecordedLoadRole=True)
    assert me['tekst']['route']=='productiekern'
    assert me['versies']=={k:'0.5.1' for k in ['@betteroffice/docx','@betteroffice/docx-react','@betteroffice/pptx','@betteroffice/pptx-react']}
    assert engine['converter']=='/usr/bin/soffice' and engine['profileSha256']==sha(source('src-tauri/src/conversieprofiel.xcu'))
    plumbing=json.loads(subprocess.check_output(['node',str(HERE/'plumbing.cjs')],cwd=REPO))
    assert plumbing['aansluiting']==engine['aansluiting']==me['tekst']['aansluiting']
    (HERE/'plumbing.json').write_bytes((json.dumps(plumbing,indent=2)+'\n').encode())
    vitest=json.loads(files['writer-formaten-vitest.json'])
    assert (vitest['numPassedTests'],vitest['numFailedTests'],vitest['numPendingTests'],vitest['numTotalTests'])==(15,0,0,15)
    assert len(vitest['testResults'][0]['assertionResults'])==15 and all(r['status']=='passed' for r in vitest['testResults'][0]['assertionResults'])
    manifest=json.loads(source('docs/tests/documentmatrix-2026-11-06/bron/manifest.json'))
    conversions={}
    for i in range(1,91):
        p=prefix+f'conversie-{i}/'; timing=json.loads(files[p+'timing.json'])
        assert timing['timedOut'] is False and 0<=timing['ms']<45000
        before=files[p+'bron.'+timing['van']]; after=files[p+'uit/bron.'+timing['naar']]
        conversions[i]=dict(timing=timing,before=before,after=after)
    results=[]; number=0
    for ext in ['odt','ott','fodt','doc','dot']:
      for name in ['D1','D2','D3']:
        report=json.loads(files[prefix+f'{name}-{ext}-rapport.json'])
        assert report['pass'] and report['ext']==ext and report['naam']==name and len(report['controles'])==2
        original=source('docs/tests/documentmatrix-2026-11-06/bron/'+name+'.docx')
        assert sha(original)==manifest[name]['sha256']==report['inputSha256']
        cs=[conversions[number+i] for i in range(1,7)]; number+=6
        assert [(c['timing']['van'],c['timing']['naar']) for c in cs]==[('docx',ext),(ext,'docx'),('docx',ext),(ext,'docx'),('docx',ext),(ext,'docx')]
        assert cs[0]['before']==original and cs[1]['before']==cs[0]['after'] and cs[3]['before']==cs[2]['after'] and cs[5]['before']==cs[4]['after']
        opened=files[prefix+f'{name}-{ext}-geopend.docx']; assert opened==cs[1]['after'] and report['sourceSha256']==sha(cs[0]['after'])
        base=xml_features(cs[0]['after'] if ext in ('odt','ott','fodt') else opened)
        opened_xml=xml_features(opened)
        checkpoints=[]
        for edited,saved,exported,back,control in [(False,cs[2]['before'],cs[2]['after'],cs[3]['after'],report['controles'][0]),(True,cs[4]['before'],cs[4]['after'],cs[5]['after'],report['controles'][1])]:
            edit=manifest[name]['bewerking']; expectedtexts=sorted(t.replace(edit['oud'],edit['nieuw']) if edited else t for t in base['texts'])
            actual=xml_features(exported if ext in ('odt','ott','fodt') else back)
            assert actual['texts']==expectedtexts and actual['features']==base['features']
            assert control['edited']==edited and control['textPreserved'] and control['features']==actual['features']
            assert control['outputSha256']==sha(exported) and control['backSha256']==sha(back)
            saved_xml=xml_features(saved)
            back_xml=xml_features(back)
            target=edit['nieuw'] if edited else edit['oud']
            assert sum(t.count(target) for t in back_xml['texts'])==1
            saved_expected=sorted(t.replace(edit['oud'],edit['nieuw']) if edited else t for t in opened_xml['texts'])
            assert saved_xml['texts']==saved_expected
            assert saved_xml['features']==opened_xml['features']
            checkpoints.append(dict(edited=edited,savedDocxSha256=sha(saved),outputSha256=sha(exported),backDocxSha256=sha(back),normalizedParagraphTextPreserved=True,boundedFeatureCountsPreserved=True,reconvertedDocxTargetExactOne=True,actualXMLPartsParsed=saved_xml['xmlPartsParsed']+actual['xmlPartsParsed']+back_xml['xmlPartsParsed']))
        results.append(dict(case=name,format=ext,openedDocxSha256=sha(opened),inputSha256=sha(original),sourceSha256=report['sourceSha256'],features=base['features'],checkpoints=checkpoints))
    rows=json.loads(matrix['rapport.json']); rawrows=json.loads(matrix['resultaten.json'])
    assert len(rows)==len(rawrows)==18
    for row,rawrow in zip(rows,rawrows):
        for key in ['geval','route','actie','bronhash','resulthash','heropend']: assert row[key]==rawrow[key]
        b=row['beoordeling']; assert row['heropend'] and not b['kenmerken_verloren'] and b['tekst']['overige_tekst_ongewijzigd'] and b['nootverwijzingen_opmaak']['bewaard']
        if row['actie']=='bewerking': assert b['tekst']['wijziging_aanwezig'] and b['tekst']['oude_fragment_verdwenen']
        assert row['bronhash']==manifest[row['geval']]['sha256']
        assert b['pakket']['inhoudelijke_en_visuele_controle']=='niet_uitgevoerd' and row['visueel']['status']=='niet gemeten'
    packets=Counter(r['beoordeling']['pakket']['pakketcontrole'] for r in rows)
    assert packets=={'afwijkingen':12,'geen_onverwachte_pakketverschillen':6}
    historical_path='docs/tests/documentmatrix-2026-11-06/productiekern/rapport.json'
    historical=json.loads(source(historical_path)); by={(r['geval'],r['route'],r['actie']):r for r in historical}
    for row in rows:
        old=by[(row['geval'],row['route'],row['actie'])]
        assert old['bronhash']==row['bronhash'] and old['beoordeling']['pakket']==row['beoordeling']['pakket']
        assert old['beoordeling']['kenmerken_verloren']==row['beoordeling']['kenmerken_verloren']
    matrix_summary=[dict(case=r['geval'],route=r['route'],action=r['actie'],resultSha256=r['resulthash'],reopenedReported=r['heropend'],packetStatus=r['beoordeling']['pakket']['pakketcontrole'],unexpectedChangedParts=r['beoordeling']['pakket']['onverwacht_gewijzigd'],featuresLost=r['beoordeling']['kenmerken_verloren'],noteFormattingRetainedReported=r['beoordeling']['nootverwijzingen_opmaak']['bewaard'],persistedOutputInArtifact=False) for r in rows]
    sources=['.github/workflows/writer-formaten.yml','.github/workflows/documentmatrix.yml','scripts/test-writer-formaten.ts','scripts/writer-formaten.config.ts','scripts/writer-formaatkenmerken.py','scripts/tekstkern-proef.ts','scripts/tekstkern-productieproef.mjs','scripts/tekstengine-compatibiliteit.ts','scripts/test-matrix-documenten.mjs','scripts/matrix_kenmerken.py','scripts/maak-matrixfixtures.py','src-tauri/src/conversieprofiel.xcu','docs/tests/documentmatrix-2026-11-06/bron/manifest.json',historical_path,'package.json','pnpm-lock.yaml']
    return dict(status='PASS_BOUNDED_RETAINED_FORMAT_DATA_WITH_LIMITS',source=APP,tree=TREE,actualCheckout=dict(commit=merge['sha'],tree=merge['tree']['sha'],parents=[r['sha'] for r in merge['parents']],headAPICommitSeparate=True,jobLogHashes=loghashes,sourceTreeEqualsPRHead=True),kernels=roles,formats=dict(api=fmeta,totalMembers=1742,semanticCaseReports=15,conversions=90,independentSavedDocxChecks=30,independentConvertedOutputChecks=30,independentReconvertedDocxTargetChecks=30,checks=results,history='NOT_RUN',ui='NOT_RUN'),matrix=dict(api=mmeta,totalMembers=3,rows=18,packageStatus=dict(packets),sameReportedPackageStatusAsHistoricalCanonicalRows=18,historicalReportPath=historical_path,checks=matrix_summary,independentOutputXML='NOT_POSSIBLE_OUTPUTS_NOT_UPLOADED',visual='NOT_MEASURED',history='NOT_RUN'),sourceHashes=[dict(path=p,sha256=sha(source(p))) for p in sources],XMLOracleLimits='Normalized paragraph multiset and bounded structural counts, not whitespace/paragraph order/complete format or visual fidelity.',localGET=False,newExecution=False,newBuild=False,appSpeedup='NOT_MEASURED')
if __name__=='__main__':
    result=audit();(HERE/'audit.json').write_bytes((json.dumps(result,indent=2)+'\n').encode())
    print(json.dumps({k:result[k] for k in ['status','source','appSpeedup']}))
