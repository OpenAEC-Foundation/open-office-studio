import pathlib,sqlite3,json,hashlib
p=pathlib.Path('docs/tests/2026-12-18-csv91-independent-review')
def read(name):
 f=p/'sqlite'/name; db=sqlite3.connect(f.resolve().as_uri()+'?mode=ro',uri=True)
 try:
  assert db.execute('pragma integrity_check').fetchall()==[('ok',)]
  tables=[r[0] for r in db.execute("select name from sqlite_master where type='table' order by name")]
  return {'file':name,'sha256':hashlib.sha256(f.read_bytes()).hexdigest(),'bytes':f.stat().st_size,'integrity':'ok','foreignKeyCheck':db.execute('pragma foreign_key_check').fetchall(),'schema':db.execute('select type,name,tbl_name,sql from sqlite_master order by type,name').fetchall(),'tables':{t:db.execute('select * from "'+t.replace('"','""')+'" order by rowid').fetchall() for t in tables}}
 finally:db.close()
rows={f.name:read(f.name) for f in sorted((p/'sqlite').glob('*.sqlite'))}
comparisons=[]
for before,r in rows.items():
 if not before.endswith('-before.sqlite'):continue
 after=before.replace('-before.sqlite','-after.sqlite'); s=rows[after]
 assert r['schema']==s['schema'] and r['tables']==s['tables'] and r['foreignKeyCheck']==s['foreignKeyCheck']
 guarded=not before.startswith(('unique-failure','manual-rollback'))
 if guarded:assert r['sha256']==s['sha256']
 comparisons.append({'before':before,'after':after,'semanticEqual':True,'byteEqual':r['sha256']==s['sha256'],'guardedPremutation':guarded})
f=p/'sqlite/fresh-import.sqlite';db=sqlite3.connect(f.resolve().as_uri()+'?mode=ro',uri=True)
try:
 actual=db.execute('select Code,ID,typeof(ID),Amount,Price from Artikelen order by Amount').fetchall()
 assert actual==[('9','-9007199254740993','text',-4,0.25),('00123','9007199254740992','text',2,1.25),('42','9007199254740993','text',3,2.5)]
finally:db.close()
report={'engine':'Python stdlib sqlite3 independent reader, mode=ro','sqliteVersion':sqlite3.sqlite_version,'result':'PASS','files':list(rows.values()),'comparisons':comparisons,'freshImportExactRows':actual}
(p/'python-sqlite-audit.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
print(json.dumps({'result':'PASS','actualFiles':len(rows),'guardedByteIdenticalPairs':sum(c['guardedPremutation'] for c in comparisons),'semanticEqualPairs':len(comparisons),'freshImportExact':True}))
