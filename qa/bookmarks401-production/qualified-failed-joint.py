"""Only the actual joint46416788828 build lane, never general failed-job acceptance."""
import hashlib,json,stat,sys,zipfile
from pathlib import Path,PurePosixPath

def qualify_material(m,p):
    def require(condition,message):
        if not condition: raise ValueError(message)
    clock=m['clock'];require(clock['runId']==str(p['origin']['runId']) and clock['attempt']=='1','Wrong original producer clock')
    require(clock['source']==p['source'] and clock['tree']==p['tree'],'Wrong C2 source')
    require(clock['harnessSource']==p['producer']['source'] and clock['harnessTree']==p['producer']['tree'],'Wrong build producer')
    sup=m['supervisor'];require(sup['clock']==clock and sup['status']=='failed','Original joint FAIL must remain')
    require(sup['error']=='RuntimeError: Scoped stage failed: counter27-consumer','Unqualified consumer failure')
    stages=[m[k] for k in ('frontend','printBuildStage','browserPrintStage')]
    for item,name in zip(stages,('frontend','print-build','browser-print')):
        require(item['stage']==name and item['status']=='passed' and item['exitCode']==0,'Failed/missing build or browser-print stage')
        require(item.get('ownedTreeClosed') is True and not item.get('forcedCleanup') and not item.get('timedOut'),'Unclosed/forced successful-stage process tree')
        require(clock['startedAtMs']<=item['startedAtMs']<=item['endedAtMs']<=item['stageStopAtMs'],'Invalid original stage deadline')
        require(sum(s==item for s in sup['stages'])==1,'Stage receipt missing/changed in original supervisor')
    require(all(s['status']=='passed' and s['exitCode']==0 and s['ownedTreeClosed'] for s in sup['stages']),'Earlier producer failure')
    require(stages[0]['endedAtMs']<=stages[1]['startedAtMs']<=stages[1]['endedAtMs']<=stages[2]['startedAtMs'],'Wrong build-stage order')
    counter=m['counterStage'];require(counter['stage']=='counter27-consumer' and counter['status']=='failed' and counter['exitCode']==1,'Original later counter27 failure missing')
    require(counter['startedAtMs']>=stages[2]['endedAtMs'] and counter['ownedTreeClosed'] is True,'Failure precedes accepted build or leaves own tree open')
    receipt,print_receipt,envelope=m['receipt'],m['printReceipt'],m['envelope']
    require(receipt['source']==p['source'] and receipt['tree']==p['tree'] and receipt['route']=='/office/','Wrong Suite receipt')
    require(envelope['source']==p['source'] and envelope['tree']==p['tree'] and envelope['producer']==p['producer'] and envelope['execution']==p['execution'],'Wrong actual office envelope')
    require(envelope['receiptSha256']==p['receiptSha256'] and envelope['budgetSha256']==sup['budgetSha256'],'Envelope receipt/clock binding')
    require(len(receipt['files'])==p['expectedFileCount'] and len(print_receipt['files'])==p['expectedPrintFileCount'],'Incomplete original inventory')
    office=m['officeReport'];require(office['sourceCommit']==p['source'] and office['sourceTree']==p['tree'] and office['producer']==p['producer'] and office['execution']==p['execution'],'Wrong first consumer provenance')
    require(office['buildsVerifiedBeforeAndAfter'] is True and office['sourceUnchanged'] is True,'First consumer before/after build validation missing')
    require(office['appBuild']==receipt and office['printBuild']==print_receipt and office['officeEnvelope']==envelope,'Changed first consumer receipts/envelope/inventories')
    require(office['appReceiptSha256']==p['receiptSha256'] and office['printReceiptSha256']==p['printReceiptSha256'],'First consumer receipt digests')
    require(not office['cleanupErrors'] and not office['staticFailures'] and not office['externalAttempts'],'First consumer errors')
    require(all(office['cleanup'].get(k) is True for k in ('ownContextClosed','ownBrowserClosed','ownStaticServersClosed')),'First consumer cleanup incomplete')
    before,after=m['before'],m['after'];require(before==after,'Second consumer changed full inventory/entries')
    require(before['files']==receipt['files'] and len(before['entries'])==p['expectedEntryCount'],'Second consumer incomplete inventory')
    entries=before['entries'];names=[e['path'] for e in entries];require(len(names)==len(set(n.casefold() for n in names)),'Duplicate/case-colliding inventory entries')
    file_entries={e['path']:e['sha256'] for e in entries if e['type']=='file'}
    require(file_entries==receipt['files'] and all(e['type'] in ('file','directory') for e in entries),'Nonregular or missing inventoried entries')
    request=m['counterRequest'];require(request['build']['receiptSha256']==p['receiptSha256'] and request['build']['envelopeSha256']==p['envelopeSha256'] and request['build']['expectedEnvelope']==envelope,'Second consumer before-receipt/envelope binding')
    report=m['counterReport'];require(report['passed'] is False and report['failure']['message']==p['counterFailureMessage'],'Unqualified later failure signature')
    require(report['receiptSha256']==p['receiptSha256'] and report['envelopeSha256']==p['envelopeSha256'],'Second consumer after-receipt/envelope binding')
    require(report['outputUnchanged'] is True and report['sourceFixturesUnchanged'] is True and report['withinGlobalBoundaries'] is True and not report['budgetFailures'],'Second consumer changed/exhausted input')
    require(report['cleanup']['contexts'] is True and report['cleanup']['server'] is True and not report['cleanup']['errors'],'Second consumer cleanup incomplete')
    return dict(verified=True,lane=p['lane'],source=p['source'],tree=p['tree'],runId=p['origin']['runId'],jobId=p['origin']['jobId'],attempt=1,proofSha256=p['proof']['sha256'],receiptSha256=p['receiptSha256'],envelopeSha256=p['envelopeSha256'],allInventoriesAndReceiptEnvelopeUnchanged=True,originalOverallConclusion='failure',originalCounterFailureMessage=p['counterFailureMessage'],priorPrintXmlAuditPending=office.get('independentXmlAuditPending'))

def load_original_proof(archive,p):
    archive=Path(archive);assert archive.is_file() and not archive.is_symlink()
    assert archive.stat().st_size==p['proof']['bytes']
    with archive.open('rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()==p['proof']['sha256']
    with zipfile.ZipFile(archive) as z:
        items=z.infolist();names=[i.filename for i in items];assert len(names)==len(set(n.casefold() for n in names))
        for i in items:
            name=PurePosixPath(i.filename);assert not name.is_absolute() and '..' not in name.parts and '\\' not in i.filename and ':' not in i.filename
            assert not i.is_dir() and stat.S_IFMT(i.external_attr>>16) in (0,stat.S_IFREG)
        material={}
        for key,info in p['members'].items():
            raw=z.read(info['path']);assert hashlib.sha256(raw).hexdigest()==info['sha256'];material[key]=json.loads(raw)
    return material

if __name__=='__main__':
    pins=json.loads(Path(__file__).with_suffix('.json').read_bytes())
    print(json.dumps(qualify_material(load_original_proof(sys.argv[1],pins),pins)))
