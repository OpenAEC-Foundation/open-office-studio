import sys,pathlib,json,copy
sys.path.insert(0,str(pathlib.Path('qa/issue403-execution').resolve()))
from test_guards import positive_trace
from native import verify_trace,qualified_error
results=[]
def test(name,t):
 accepted=True;error=None
 try:verify_trace(t)
 except Exception as e:accepted=False;error=str(e)
 results.append({'name':name,'accepted':accepted,'error':error})
t=positive_trace();ready=t['rows'].pop(0);t['rows'].append(ready)
for i,r in enumerate(t['rows'],1):r['seq']=i
test('editor.ready only after all saves',t)
t=positive_trace()
for row in t['rows']:
 if row['stage']=='editor.flush.exit':row['owner']='foreign-api'
test('flush exits from an unrelated editor',t)
t=positive_trace()
for row in t['rows']:
 if row['stage']=='native.write.exit':row['fields']['status']='readonly'
 if row['stage']=='storage.write.exit':row['fields']['status']='mislukt'
test('native and storage writes report non-success',t)
t=positive_trace();t['rows'].insert(1,{'stage':'sdk.dispose.enter','owner':'h','fields':{'document':'doc','renderer':'render','alreadyDisposed':False}})
for i,r in enumerate(t['rows'],1):r['seq']=i
test('same SDK handle disposal begins before saving',t)
p=pathlib.Path('.local/trace-negatives-455cd0c1.json');p.write_text(json.dumps(results,indent=2));print(json.dumps(results,indent=2));assert all(x['accepted'] for x in results)
