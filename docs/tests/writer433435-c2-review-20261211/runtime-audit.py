"""Offline audit of the already retained C2 official private-browser artifacts.

No browser, application, SDK, network, or test execution. Git reads bind receipts
to immutable APP/QA objects; built frontend bytes are deliberately not inferred.
"""
import argparse, datetime as dt, hashlib, io, json, pathlib, posixpath, subprocess, zipfile
import xml.etree.ElementTree as ET

APP = '55944b6442c90074f53e9c02659993582a575710'
TREE = 'daa88666552ce6194da294643d77d0e9c0b1616a'
QA = '34710c76d42f59bb94fabb175cf99c4bc139a173'
QATREE = 'd4beee27fdd8de6586707b82d2b9724def13a417'
REQUEST = 'e06f54fea8eaaa38d12def778b4964175e3b212e508eb4540995e97efb545cb7'
RUN = 48761101173
PREFIX = 'open-office-studio/open-office-studio/'
LOCAL = PREFIX + 'app/.local/'
ROUND = LOCAL + 'writer-paste-round/'
NS = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
W = '{'+NS['w']+'}'
TEXT = 'BOLD ITALIC tail'

def sha(b): return hashlib.sha256(b).hexdigest()
def iso(s): return dt.datetime.fromisoformat(s.replace('Z', '+00:00')).timestamp()*1000
def check(ok, note):
    if not ok: raise AssertionError(note)
def safe(n):
    p=pathlib.PurePosixPath(n)
    return bool(n) and not p.is_absolute() and '\\' not in n and ':' not in n and '..' not in p.parts
def jdata(b): return json.loads(b)
def git(repo, *args):
    return subprocess.check_output(['git', '-C', str(repo), *args])
def blob(repo, commit, file): return git(repo, 'show', commit+':'+file)

def package(data, critical=False):
    """Strict package/XML/relationship validation and b/i cascade projection."""
    z=zipfile.ZipFile(io.BytesIO(data)); names=z.namelist()
    check(len(set(names))==len(names) and all(safe(n) for n in names), 'DOCX unsafe/duplicate member')
    check(z.testzip() is None, 'DOCX CRC')
    roots={n:ET.fromstring(z.read(n)) for n in names if n.endswith(('.xml','.rels'))}
    relationships=0
    for n,r in roots.items():
        if not n.endswith('.rels'): continue
        base='' if n=='_rels/.rels' else posixpath.dirname(posixpath.dirname(n))
        ids=[]
        for rel in r:
            ids.append(rel.attrib['Id']); relationships+=1
            if rel.attrib.get('TargetMode')=='External': continue
            target=rel.attrib['Target'].split('#')[0]
            target=posixpath.normpath(target.lstrip('/') if target.startswith('/') else posixpath.join(base,target))
            check(target in names, 'unresolved relationship '+n+' -> '+target)
        check(len(ids)==len(set(ids)), 'duplicate relationship id')
    if not critical:
        return {'sha256':sha(data),'bytes':len(data),'members':len(names),'xmlParts':len(roots),'relationships':relationships}
    styles=roots.get('word/styles.xml')
    check(styles is not None, 'styles absent')
    smap={s.get(W+'styleId'):s for s in styles.findall('w:style',NS)}
    used=set()
    def boolval(e):
        if e is None:return None
        return e.get(W+'val','true').lower() not in ('false','0','off')
    def props(e):
        return {} if e is None else {k:boolval(e.find('w:'+k,NS)) for k in ('b','i') if e.find('w:'+k,NS) is not None}
    defaults=props(styles.find('w:docDefaults/w:rPrDefault/w:rPr',NS))
    def style(sid, seen=()):
        if not sid:return {}
        check(sid not in seen and sid in smap,'unknown/cyclic style '+sid)
        used.add(sid); s=smap[sid]; base=s.find('w:basedOn',NS)
        v=style(base.get(W+'val'),seen+(sid,)) if base is not None else {}
        v.update(props(s.find('w:rPr',NS))); return v
    doc=roots['word/document.xml']; body=doc.find('w:body',NS)
    check(body is not None and not body.findall('.//w:tbl',NS),'unexpected table')
    check(not doc.findall('.//w:del',NS) and not doc.findall('.//w:ins',NS),'tracked content in critical fixture')
    paragraphs=[]
    for p in body.findall('w:p',NS):
        ps=p.find('w:pPr/w:pStyle',NS)
        pid=ps.get(W+'val') if ps is not None else next((s.get(W+'styleId') for s in smap.values() if s.get(W+'type')=='paragraph' and s.get(W+'default')=='1'),None)
        inherited={**defaults,**style(pid)}; text=''; b=[]; i=[]
        for r in p.findall('.//w:r',NS):
            rp=r.find('w:rPr',NS); rs=None if rp is None else rp.find('w:rStyle',NS)
            chain={**inherited,**style(rs.get(W+'val') if rs is not None else None)}
            # Fixture style chains must have no b/i toggles, so direct overrides
            # and inheritance cannot hide a false positive in the independent oracle.
            check(not any(chain.values()),'fixture has inherited emphasis: qualify toggle semantics separately')
            final={**chain,**props(rp)}
            s=''
            for e in r:
                if e.tag==W+'t':s+=e.text or ''
                elif e.tag==W+'tab':s+='\t'
                elif e.tag in (W+'br',W+'cr'):s+='\n'
                elif e.tag not in (W+'rPr',W+'lastRenderedPageBreak'):
                    check(e.tag in (W+'drawing',W+'pict') and False,'unexpected critical run content '+e.tag)
            start=len(text); text+=s
            if final.get('b'):b.extend(range(start,len(text)))
            if final.get('i'):i.extend(range(start,len(text)))
        paragraphs.append({'text':text,'bold':b,'italic':i})
    return {'sha256':sha(data),'bytes':len(data),'members':len(names),'xmlParts':len(roots),'relationships':relationships,'usedStyles':sorted(used),'defaults':defaults,'paragraphs':paragraphs}

CONTROL=[{'text':'CONTROL: '+TEXT,'bold':list(range(9,13)),'italic':list(range(14,20))}]
FAST=CONTROL+[{'text':'FAST: '+TEXT+TEXT,
              'bold':list(range(6+len(TEXT),10+len(TEXT))),
              'italic':list(range(11+len(TEXT),17+len(TEXT)))}]
# TEXT has 16 characters, FAST prefix has 6: second starts at22, BOLD22..25,
# ITALIC27..32. Keep exact source spelling rather than a guessed word length.

def audit(cache, repo):
    cache=pathlib.Path(cache); meta={n:jdata((cache/n).read_bytes()) for n in ['run.json','job.json','artifact.json','members.json']}
    art=meta['artifact.json']; job=meta['job.json']; run=meta['run.json']
    windows=art['name']=='writer-private-20261211-Windows'
    raw=(cache/'original-proof.zip').read_bytes(); z=zipfile.ZipFile(io.BytesIO(raw)); names=z.namelist()
    check(sha(raw)==art['digest'].removeprefix('sha256:') and len(raw)==art['size_in_bytes'],'official whole archive identity')
    check(z.testzip() is None and len(names)==252 and len(names)==len(set(names)) and all(safe(n) for n in names),'archive CRC/safe unique 252')
    m={r['path']:r for r in meta['members.json']}; check(set(names)==set(m),'member inventory exact set')
    for n in names:check(len(z.read(n))==m[n]['bytes'] and sha(z.read(n))==m[n]['sha256'],'member SHA/bytes '+n)
    read=lambda n:jdata(z.read(n))
    check(run['id']==RUN and run['run_attempt']==1 and run['head_sha']==QA and run['event']=='workflow_dispatch','run API source')
    check(run['actor']['login']=='jungle-diff' and run['triggering_actor']['login']=='jungle-diff','qualified actor')
    check(job['run_id']==RUN and job['conclusion']=='success' and all(s['conclusion']=='success' for s in job['steps']),'job API success')
    check(art['workflow_run']['id']==RUN and art['workflow_run']['head_sha']==QA,'artifact API source')
    check(iso(job['started_at'])<=iso(art['created_at'])<=iso(job['completed_at']),'upload/job times')
    req=read('_temp/writer-paste-root-request.json'); clock=read('_temp/writer-paste-allocation.json')
    check(sha(z.read('_temp/writer-paste-root-request.json'))==REQUEST and clock['request']==req and clock['requestSha256']==REQUEST,'exact request bytes')
    check(req['appSource']==APP and req['appTree']==TREE and req['qaSource']==QA and req['qaTree']==QATREE,'APP/QA request')
    check(req['executionApproved'] and not req['native'] and not req['main'] and not req['publication'] and req['purpose']=='acceptance','request scope')
    check(git(repo,'rev-parse',APP+'^{tree}').decode().strip()==TREE and git(repo,'rev-parse',QA+'^{tree}').decode().strip()==QATREE,'actual Git trees')
    manifest=blob(repo,QA,'qa/writer-paste-round-20261211/manifest.json')
    check(sha(manifest)==req['manifestSha256'],'QA manifest')
    manifest_rows=jdata(manifest)['inputs']
    for row in manifest_rows:
        b=blob(repo,QA,row['path']);check(len(b)==row['bytes'] and sha(b)==row['sha256'],'full manifest '+row['path'])
    check(sha(blob(repo,QA,req['consumerPath']))==req['consumerSha256'] and sha(blob(repo,APP,req['fixturePath']))==req['fixtureSha256'],'consumer and fixture')
    binding=read(ROUND+'source-binding.json'); initial=z.read(PREFIX+'control/.local/writer-paste-parent/initial-source-binding.json')
    check(initial==z.read(ROUND+'source-binding.json') and not binding['productChanged'],'source initial/runtime identity')
    ls=git(repo,'ls-tree','-r',APP).decode().splitlines(); expected=[]
    for line in ls:
        obj,f=line.split('\t',1);expected.append({'file':f,'object':obj})
    check(binding['fullAppInputs']==expected,'complete APP tree inventory versus actual Git')
    app_objects={r['file']:r['object'] for r in expected};qa_objects={}
    for line in git(repo,'ls-tree','-r',QA).decode().splitlines():
        obj,f=line.split('\t',1);qa_objects[f]=obj
    changes=[f for f,obj in app_objects.items() if qa_objects.get(f)!=obj]+[f for f in qa_objects if f not in app_objects]
    check(binding['qaChanges']==changes and binding['unchanged']==len(expected)-sum(f in app_objects for f in changes),'actual APP/QA change inventory')
    check(all(f=='.github/workflows/office-tab-focus.yml' or f.startswith(('qa/writer-paste-round-20261211/','qa/writer-433-production/','qa/writer-435-range/')) for f in changes),'QA-only differences from APP')
    parent=read(ROUND+'report.json')
    check(parent['status']=='PASS_BOUNDED_WRITER_ROUND' and parent['source']==APP and parent['tree']==TREE and parent['qaSource']==QA and parent['requestSha256']==REQUEST,'parent identity/status')
    first=clock['firstStepAtMs']; check(iso(req['issuedAtUTC'])<=first<=iso(req['startNotAfterUTC']) and iso(req['startNotAfterUTC'])-iso(req['issuedAtUTC'])<=300000,'fresh first clock')
    check(clock['workEndMs']==first+35*60000 and clock['cleanupEndMs']==first+40*60000 and clock['uploadEndMs']==first+43*60000,'unchanged 35/5/3 clock')
    check(clock['uploadEndMs']<=iso(req['stopAtUTC'])<=iso('2026-12-11T14:10:00Z') and clock['workEndMs']<=iso(req['inputStopAtUTC'])<=iso('2026-12-11T14:00:00Z'),'absolute input/stop')
    check(parent['firstStepAtMs']==first and parent['workEndMs']==clock['workEndMs'] and parent['finishedAtMs']<clock['workEndMs'] and iso(job['completed_at'])<clock['uploadEndMs'],'actual completion clock')
    supervisors=[]
    for n in names:
        if not n.endswith('-supervisor.json'):continue
        s=read(n);check(s['status']=='PASS' and s['exitCode']==0 and s['signal'] is None and not s['timedOut'] and s['ownedRootExitObserved'] and s['error'] is None,'owned supervisor '+n)
        check(s['startedEpochMs']<s['finishedEpochMs']<=s['deadlineEpochMs'],'supervisor deadline '+n)
        for stream in ('stdout','stderr'):check(sha(z.read(n+'.'+stream))==s[stream+'Sha256'],'supervisor stream')
        supervisors.append({k:s[k] for k in ['kind','ownedChildPid','startedEpochMs','finishedEpochMs','exitCode','signal','timedOut','ownedRootExitObserved']})
    check(len(supervisors)==11,'11 actual supervised roots')
    routes=[]; docs=[]; platform=None
    for route,tag,count in [('/','root',717),('/office/','hosted',625)]:
        cbase=ROUND+tag+'-writer433435/'; child=read(cbase+'report.json'); cr=read(ROUND+tag+'-writer-request.json')
        brname=LOCAL+('writer-paste-dist.build.json' if tag=='root' else 'writer-paste-dist-hosted.build.json'); br=read(brname)
        check(br['source']==APP and br['tree']==TREE and br['route']==route and br['base']==('/' if tag=='root' else './') and len(br['files'])==count,'production build receipt')
        check(sha(z.read(brname))==cr['receiptSha256'],'route production receipt SHA')
        build_inputs=[]
        for field,file in [('lockSha256','pnpm-lock.yaml'),('builder','scripts/writer-proefbuild.mjs')]:
            canonical=blob(repo,APP,file); checkout_bytes=canonical.replace(b'\n',b'\r\n') if windows else canonical
            check(b'\r' not in canonical,'canonical source expected LF')
            check(br[field]==sha(checkout_bytes),'exact canonical or Windows CRLF builder/lock bytes')
            build_inputs.append({'path':file,'canonicalGitSha256':sha(canonical),'receiptSha256':br[field],'checkoutRepresentation':'exact CRLF expansion of LF Git blob' if windows else 'canonical Git bytes'})
        check(child['source']==APP and child['tree']==TREE and child['qaSource']==QA and child['requestSha256']==REQUEST and child['status']=='PASS' and child['route']==route,'child identity/status')
        check(child['cleanup']=={'contexts':True,'browser':True,'server':True} and not child['denied'] and not child['serverDenied'],'child cleanup/egress')
        check(child['childStartedAtMs']<=child['finishedAtMs']<=child['inputEndMs']<=child['routeEndMs'] and cr['inputEndMs']==min(cr['deadlineIssuedAtMs']+300000,cr['routeEndMs']-20000,clock['workEndMs']),'original 5 minute child clock')
        for r in child['served']:check(br['files'].get(r['key'])==r['sha256'],'recorded served SHA versus receipt '+r['key'])
        wasm={r['key']:r for r in child['served'] if r['key'].endswith('.wasm')}
        for role in ['edit','layout']:
            matches=[r for k,r in wasm.items() if k.startswith('assets/docx_'+role+'_bg-')]
            check(len(matches)==1 and matches[0]['sha256']==sha(blob(repo,APP,'vendor/tekstengine/docx_'+role+'_bg.wasm')),'recorded served '+role+' core matches canonical vendor')
        leafs=[]
        for kind,num in [('case',433),('range-case',435)]:
            leaf=read(cbase+kind+'/report.json'); check(leaf['status']=='passed' and leaf['cleanup']['contextsClosed'] and not leaf['cleanup']['errors'],'leaf status/cleanup')
            check(leaf['allocation']['source']==APP and leaf['allocation']['tree']==TREE and leaf['allocation']['receiptSha256']==cr['receiptSha256'],'leaf source/receipt')
            check(leaf['finishedAtMs']<=child['inputEndMs'] and leaf['startedAtMs']>=child['childStartedAtMs'],'leaf clock')
            check(not leaf['networkAttempts'] and not leaf['pageErrors'],'leaf errors/egress')
            check(leaf['clipboardReadback']['plain']==TEXT and '<b>BOLD</b>' in leaf['clipboardReadback']['html'],'real clipboard readback')
            pastes=[e for e in leaf['inputEvents'] if e['kind']=='paste'];check(len(pastes)==(3 if num==433 else 1),'paste count')
            for x,e in enumerate(pastes):
                check(e['trusted'] and all(e[t].get('tag')=='TEXTAREA' and e[t].get('editor') and e[t].get('story')=='body' for t in ['target','focus']),'trusted owned body paste')
                check(e['plainText']==TEXT and 'text/plain' in e['types'] and ('text/html' in e['types'])==(num==435 or x!=1),'MIME route')
            check(all(f['tag']=='TEXTAREA' and f['editor'] and f['story']=='body' and not f['readOnly'] for f in leaf['focusWitnesses']),'all focus witnesses')
            platform=leaf['documentBoundary']['platform']
            keyvs=[e for e in leaf['inputEvents'] if e['kind']=='keydown' and e.get('code')=='KeyV']
            check(len(keyvs)==len(pastes),'one real key per real paste')
            for idx,e in enumerate(keyvs):
                check(e['trusted'] and e['plain']==(num==433 and idx==1) and not e['alt'] and e['meta']==(platform=='darwin') and e['ctrl']==(platform!='darwin'),'actual platform modifiers and Writer intent')
                check(e['at']<=pastes[idx]['at'],'key precedes delivered paste')
            check(len(leaf['inputEvents'])<200,'observer capacity')
            if num==433:
                check(0<=leaf['chordGapMs']<1500 and leaf['delivery']['qualified'] and leaf['controlDelivery']['qualified'] and leaf['cleanup']['cdpSessionsDetached'],'433 delivery/gap/drain')
                check(abs(leaf['chordGapMs']-(keyvs[2]['at']-keyvs[1]['at']))<0.001,'actual gap recomputation')
                check(leaf['pasteShortcuts']['writerIntentCoverage'],'intent setter coverage')
                if platform=='darwin':
                    check(leaf['allocation']['macPlainInputMode']=='cdp-edit-command' and leaf['pasteShortcuts']['physicalShortcutClaim'] is False,'explicit functional Mac lane')
                    check(len(leaf['macCommandReceipts'])==1,'one CDP command, no fallback')
                    mr=leaf['macCommandReceipts'][0]; calls=mr['requests']
                    check(mr['command']=='PasteAndMatchStyle' and mr['physicalShortcutClaim'] is False and mr['pasteAck']==pastes[1],'real Mac command acknowledgement')
                    check([c['method'] for c in calls]==['keyboard.down','keyboard.down','Input.dispatchKeyEvent','Input.dispatchKeyEvent','keyboard.up','keyboard.up'],'press and release sequence')
                    check([calls[0]['key'],calls[1]['key'],calls[4]['key'],calls[5]['key']]==['Meta','Shift','Shift','Meta'],'balanced modifiers')
                    check(calls[2]['packet']=={'type':'rawKeyDown','modifiers':12,'code':'KeyV','key':'V','windowsVirtualKeyCode':86,'commands':['PasteAndMatchStyle']} and calls[3]['packet']=={'type':'keyUp','modifiers':12,'code':'KeyV','key':'V','windowsVirtualKeyCode':86},'qualified command bits and release')
                    check(0<=mr['ackAtMs']-mr['startedAtMs']<=500 and all(0<=y['atMs']-x['atMs']<=1000 for x,y in zip(calls,calls[1:])),'first acknowledgement and helper call intervals')
                else:check(not leaf['macCommandReceipts'],'no platform command fallback')
                gap=leaf['chordGapMs']
            else:
                check(leaf['initialAssertion']['passed'] and leaf['afterCompletionAssertion']['passed'] and leaf['completion']['via']=='addedNodes-record','435 first and post-completion assertions')
                gap=None
            projections={}
            for f in leaf['files']:
                rawdoc=z.read(cbase+kind+'/'+f['name']); check(sha(rawdoc)==f['sha256'],'DOCX reported SHA')
                d=package(rawdoc,True); projections[f['name']]=d['paragraphs'];docs.append({'path':cbase+kind+'/'+f['name'],**d})
            wanted=FAST if num==433 else CONTROL
            if num==433:check(projections['control.docx']==CONTROL and projections['fast.docx']==wanted,'433 control and plain then rich exact style indices')
            else:check(projections['immediate.docx']==CONTROL and projections['after-completion.docx']==CONTROL,'435 independent first and after completion exact style indices')
            check(projections['redo.docx']==wanted and projections['reopened.docx']==wanted,'redo/fresh-context semantic preservation')
            check(projections['undo.docx']!=wanted,'Undo actually changes state; no unqualified granular assumption')
            stages=leaf['stages']; check(all(a['wallMs']<=b['wallMs'] for a,b in zip(stages,stages[1:])),'ordered case stages')
            bystage={s['name']:s['wallMs'] for s in stages}
            if num==433:
                check(bystage['save:control:retained']<=bystage['control:verified'],'untouched control precedes assertions')
                check(bystage['save:fast:retained']<bystage['save:undo:start'],'untouched fast output before history')
            else:
                check(bystage['save:immediate:retained']<=bystage['save:after-completion:start']<bystage['save:after-completion:retained']<=bystage['immediate:verified'],'first and one completion output retained before assertions')
                check(leaf['completion']['wallMs']<=bystage['save:after-completion:start'],'new completion witness precedes one later checkpoint')
            leafs.append({'case':num,'status':'INDEPENDENT_XML_PASS','gapMs':gap,'pasteCount':len(pastes),'documentBoundary':leaf['documentBoundary'],'shortcuts':leaf.get('pasteShortcuts'),'macCommandReceipts':leaf.get('macCommandReceipts'),'stages':stages,'completion':leaf.get('completion'),'cleanup':leaf['cleanup']})
        tabs=read(LOCAL+'writer-paste-tabs-'+tag+'/report.json')
        check(tabs['codepoint']==APP and tabs['route']==route and not tabs['dirty'] and not tabs['errors'] and all(x['passed'] for x in tabs['cases']),'standard tab checks')
        for f,h in tabs['sourceHashes'].items():
            canonical=blob(repo,APP,f)
            check(h==sha(canonical.replace(b'\n',b'\r\n') if windows else canonical),'tab exact checkout source SHA')
        combos=[]
        for issue in [356,361,362,363]:
            label='normal' if tag=='root' else 'hosted'; prefix=LOCAL+f'writer-combination-{label}-{issue}/'; j=read(prefix+'report.json')
            check(j['status']=='passed' and j['route']==route and (j.get('source') or j.get('applicationCommit'))==APP,'combination actual status/source')
            check(not j.get('errors') and not j.get('cleanupErrors') and not j.get('captureFailures'),'combination errors')
            combos.append({'issue':issue,'recordedStatus':j['status'],'limits':j.get('limits'),'acceptance':j.get('acceptance'),'buildVerifiedAfter':j.get('buildVerifiedAfter')})
        routes.append({'route':route,'buildReceiptSha256':sha(z.read(brname)),'buildInputs':build_inputs,'inventoryFiles':count,'recordedServedRows':len(child['served']),'recordedServedWasm':list(wasm.values()),'postVerify':'PASS source control-flow requires production receipt and clean-source verification before child PASS and after each parent step; the frontend bytes themselves are not archived','childCleanup':child['cleanup'],'cases':leafs,'tabCases':len(tabs['cases']),'combination':combos})
    # Validate all other actual DOCX containers as well, including EPUB saved output.
    other=[{'path':n,**package(z.read(n))} for n in names if n.endswith('.docx') and n not in {d['path'] for d in docs}]
    return {'status':'PASS_BOUNDED_BROWSER_EVIDENCE','platform':platform,'appSource':APP,'appTree':TREE,'qaSource':QA,'qaTree':QATREE,'run':RUN,'attempt':1,'job':job['id'],'jobConclusion':job['conclusion'],'runApiSnapshotConclusion':run['conclusion'],'artifact':art,'wholeZip':{'bytes':len(raw),'sha256':sha(raw),'members':len(names),'allCRCAndMemberHashes':True},'requestSha256':REQUEST,'firstStepAtMs':first,'finishedAtMs':parent['finishedAtMs'],'manifestInputs':len(manifest_rows),'fullAppGitEntries':len(expected),'supervisors':supervisors,'routes':routes,'criticalDocx':docs,'otherDocx':other,'limits':['Built frontend bytes are not retained: production verifier, inventory and served-byte observations are recorded claims joined to immutable source, not a local rehash of the built frontend.','Real isolated Chromium clipboard; no Linux/macOS native Office or system cross-application clipboard acceptance.','No physical Mac shortcut acceptance; functional CDP intent route is separate.','Completion marker is observer delivery, not SDK receiver acknowledgement.','Source review admission limits remain: later input/multiple pending rich operations cancel uncertain formatting; SDK-internal/sticky APIs require requalification on upgrades.','Standard tabs and Writer combination reports are their bounded original browser checks, not full format or native acceptance.']}

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--cache',required=True);ap.add_argument('--repo',required=True);ap.add_argument('--output',required=True);a=ap.parse_args()
    result=audit(a.cache,a.repo);pathlib.Path(a.output).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({k:result[k] for k in ['status','platform','job','wholeZip','manifestInputs','fullAppGitEntries']}))
