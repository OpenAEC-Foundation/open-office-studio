"""Read-only complete archive/member audit; no extraction, app/source import or build."""
import hashlib,json,stat,sys,zipfile
from pathlib import Path,PurePosixPath
r=json.loads(Path(sys.argv[1]).read_bytes());b=r['bundle'];origin=r['origin']
archive=Path(b['archivePath']);assert archive.is_file() and not archive.is_symlink()
assert archive.stat().st_size==origin['archiveBytes']
with archive.open('rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()==origin['archiveSha256']
with zipfile.ZipFile(archive) as z:
    items=z.infolist();names=[i.filename for i in items]
    assert len(names)==len(set(n.casefold() for n in names))
    for i in items:
        p=PurePosixPath(i.filename)
        assert not p.is_absolute() and all(part not in ('','..','.') for part in i.filename.split('/'))
        assert '\\' not in i.filename and ':' not in i.filename and '\x00' not in i.filename
        assert not i.is_dir() and stat.S_IFMT(i.external_attr>>16) in (0,stat.S_IFREG)
    raw=z.read(b['receiptMember']);envelope=z.read(b['envelopeMember'])
    assert hashlib.sha256(raw).hexdigest()==b['receiptSha256']
    assert hashlib.sha256(envelope).hexdigest()==b['envelopeSha256']
    receipt=json.loads(raw)
    expected={b['outputMember']+'/'+name:sha for name,sha in receipt['files'].items()}
    assert set(names)==set(expected)|{b['receiptMember'],b['envelopeMember']}
    for name,digest in expected.items():
        with z.open(name) as f:assert hashlib.file_digest(f,'sha256').hexdigest()==digest
print(json.dumps({'completeArchiveVerified':True,'bytes':origin['archiveBytes'],'sha256':origin['archiveSha256'],'outputFiles':len(expected),'receiptMember':b['receiptMember'],'envelopeMember':b['envelopeMember']}))
