"""Independent retained native fast-pair output audit, without application I/O."""
import sys
sys.dont_write_bytecode=True
import importlib.util,json,pathlib
HERE=pathlib.Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('offline_package_reader',HERE.parent/'runtime-audit.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
text='BOLD ITALIC tail'
wanted=[{'text':text+text,'bold':list(range(16,20)),'italic':list(range(21,27))}]
docs=[]
for name in ['433-real-fast-pair.docx','433-fast-undo.docx','433-fast-redo.docx','433-slow-control.docx']:
    out=r.package((HERE/'raw'/name).read_bytes(),True)
    assert out['paragraphs']==([{'text':'','bold':[],'italic':[]}] if name=='433-fast-undo.docx' else wanted)
    docs.append({'name':name,**out})
timings=[]
for name in ['433-real-fast-pair.json','433-fast-pair.json']:
    t=json.loads((HERE/'raw'/name).read_bytes())
    assert t['firstStartedAt']<=t['firstReturnedAt']<=t['secondStartedAt']<=t['secondReturnedAt']
    gap=t['secondStartedAt']-t['firstReturnedAt']
    if name=='433-real-fast-pair.json':assert gap==0 and t['secondReturnedAt']-t['firstStartedAt']==141
    else:assert gap==5149
    timings.append({'name':name,'raw':t,'apiInterCallGapMs':gap,
                    'apiFirstCallMs':t['firstReturnedAt']-t['firstStartedAt'],
                    'apiSecondCallMs':t['secondReturnedAt']-t['secondStartedAt'],
                    'apiWholeEnvelopeMs':t['secondReturnedAt']-t['firstStartedAt'],
                    'classification':'fast adjacent API calls' if gap==0 else 'slow control, not fast acceptance'})
result={'status':'PASS_BOUNDED_RETAINED_NATIVE_FASTPAIR_DATA',
 'claimedAppSource':'55944b6442c90074f53e9c02659993582a575710','claimedAppTree':'daa88666552ce6194da294643d77d0e9c0b1616a',
 'executableIdentity':'PENDING_OWNER_FINAL_RECEIPT','freshProcessReopen':'PENDING_OWNER_FINAL_RECEIPT','normalExitAndCleanup':'PENDING_OWNER_FINAL_RECEIPT',
 'documents':docs,'timings':timings,
 'imageReview':[
  {'name':'433-real-fast-pair.jpg','observation':'Visible32-character pair: first contribution plain, second BOLD bold and ITALIC italic; mouse highlight covers part of first word.'},
  {'name':'433-fast-undo.jpg','observation':'Document body visibly empty after Undo.'},
  {'name':'433-fast-redo.jpg','observation':'Visible pair restored with second contribution rich. Status bar still shows0 words/characters; no timing/count-render conclusion inferred.'}],
 'limits':['The141ms value is the owner-recorded two-call API envelope, not physical key latency, not a314ms measurement, and not an independent DOM/native receiver timestamp.',
 'No genuine key-event/MIME transcript is added by this data-only audit; actual source/process and delivery binding remain with the operator receipts.',
 'Undo empty is the observed saved result, not a universal history-granularity requirement. Redo restores exact semantic text/style, although ZIP hashes differ.',
 'Delayed435 control and the previous native partial receipt remain separate; this does not establish immediate435 native acceptance or physical Mac acceptance.'],
 'execution':'Read-only cached DOCX/XML/timing/image audit. No GUI, clipboard, browser, SDK, CI, host, input or GET.'}
(HERE/'audit.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'status':result['status'],'documents':[{k:d[k] for k in ['name','sha256','paragraphs']} for d in docs],'timings':timings}))
