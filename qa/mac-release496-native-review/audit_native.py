"""Read an already retained original ZIP for the one approved Dec4 Mac run.
No HTTP, dispatch, app, helper, process control or product-file writes.
Visual/OCR evidence still needs an original-frame content review.
"""
from pathlib import Path,PurePosixPath
import argparse,hashlib,json,zipfile,io,xml.etree.ElementTree as ET

APP='460c5dd9fb22db337cbfcb00f49d68a88cb253d1'
APPROVAL='c57aefbcc520489f1cdc78559847c506cc8fc0766081bdd3a04a5332029889c0'
def sha(b):return hashlib.sha256(b).hexdigest()
def require(value,message):
    if not value:raise ValueError(message)

def audit(path,expected_sha,expected_bytes):
    raw=Path(path).read_bytes();require(len(raw)==expected_bytes and sha(raw)==expected_sha,'Wrong original proof ZIP')
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        names=z.namelist();require(len(names)==len(set(names)) and 0<len(names)<=3000,'Ambiguous member names')
        require(all(not PurePosixPath(n).is_absolute() and '..' not in PurePosixPath(n).parts and '\\' not in n for n in names),'Unsafe proof member')
        require(z.testzip() is None,'Original proof CRC failed')
        entries=[n for n in names if n.endswith('/evidence-index.json')];require(len(entries)==1,'Unique completed evidence index required')
        prefix=entries[0].removesuffix('evidence-index.json');index=json.loads(z.read(entries[0]))
        require(len(index['files'])==len({r['file'] for r in index['files']}),'Duplicate index row')
        for row in index['files']:
            data=z.read(prefix+row['file']);require(len(data)==row['bytes'] and sha(data)==row['sha256'],'Changed indexed proof: '+row['file'])
        payload={n.removeprefix(prefix) for n in names if n.startswith(prefix) and not n.endswith('/') and n!=entries[0]}
        require(payload=={r['file'] for r in index['files']},'Incomplete proof index')
        read=lambda n:json.loads(z.read(prefix+n))
        report=read('report.json');cleanup=read('always-cleanup.json')
        require(report['appCommit']==APP and report['requestSha256']==APPROVAL,'Wrong application/request proof')
        result={'originalZipSha256':expected_sha,'bytes':expected_bytes,'members':len(names),'verifiedIndexRows':len(index['files']),
          'report':report,'cleanup':cleanup,'caseData':{},'signatureAndIdentity':{},'visualReview':'PENDING_ORIGINAL_FRAME_REVIEW','fullNativeAcceptance':False}
        if report.get('signatureVerificationPassed') is True:
            anchor=read('identity-anchor.json')
            require(anchor['identifier']=='org.openaec.office-studio' and anchor['version']=='2026.49.6' and anchor['notarized'] is True and anchor['signatureVerificationPassed'] is True,'Wrong actual signed anchor')
            result['signatureAndIdentity']={'anchor':anchor,'actualDmg':read('actual-dmg.json')}
        expected={'ordinary-delete':'Een mooi woor','preflight-undo':'Een mooi woord','word-delete':'Een mooi ','undo':'Een mooi woord','redo':'Een mooi '}
        for kind,suffix in [('writer','docx'),('presentation','pptx')]:
            case_name=kind+'-case.json'
            if prefix+case_name not in names:continue
            case=read(case_name);require(case['status']=='PASS' and case['normalLifecycle'] is True,'Case did not report completed lifecycle')
            rows={}
            for stage,text in expected.items():
                member='saved/'+kind+'-'+stage+'.'+suffix;data=z.read(prefix+member)
                with zipfile.ZipFile(io.BytesIO(data)) as doc:
                    require(len(doc.namelist())==len(set(doc.namelist())),'Duplicate saved OOXML part')
                    if kind=='writer':
                        xml=ET.fromstring(doc.read('word/document.xml'));actual=''.join(n.text or '' for n in xml.iter('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t'))
                    else:
                        xml=ET.fromstring(doc.read('ppt/slides/slide1.xml'));shapes=xml.findall('.//{http://schemas.openxmlformats.org/presentationml/2006/main}sp')
                        require(len(shapes)==2,'PPTX synthetic shape count changed')
                        texts=[''.join(n.text or '' for n in s.iter('{http://schemas.openxmlformats.org/drawingml/2006/main}t')) for s in shapes]
                        require(texts[1]=='Voeg een ondertitel toe','PPTX subtitle changed');actual=texts[0]
                require(actual==text,'Independent saved XML differs: '+member)
                require(read(member.rsplit('.',1)[0]+'.oracle.json')['fileSha256']==sha(data),'Retained oracle does not bind saved bytes')
                rows[stage]={'sha256':sha(data),'text':actual}
            for pair in [case['ordinaryPreflightPids'],case['pidsBeforeFinalColdReopen']]:
                require(len(pair)==2 and pair[0]!=pair[1],'Cold reopen did not use a new PID')
                for pid in pair:
                    quit=read('normal-quit-'+str(pid)+'.json');require(quit['ownedPidTerminated'] is True and quit['normalCommandQPosted'] is True and quit['forcedStop'] is False,'Normal own CmdQ/PID exit missing')
            require(case['final']['fileSha256']==rows['redo']['sha256'],'Final cold reopen hash differs from retained final output')
            result['caseData'][kind]={'case':case,'independentSavedXml':rows}
        result['boundedDataAndLifecycleComplete']=set(result['caseData'])=={'writer','presentation'} and cleanup.get('status')=='CLEANUP_PASS' and cleanup.get('normalLifecycle') is True and cleanup.get('forcedOwnAppStop') is False and not cleanup.get('errors')
        return result

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('zip');p.add_argument('sha256');p.add_argument('bytes',type=int);p.add_argument('--output',required=True);a=p.parse_args()
    result=audit(a.zip,a.sha256,a.bytes)
    with Path(a.output).open('x',encoding='utf-8') as f:f.write(json.dumps(result,indent=2)+'\n')
