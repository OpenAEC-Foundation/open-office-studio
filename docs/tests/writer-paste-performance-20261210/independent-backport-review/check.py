"""Offline source/prefix/application review; no cargo, Rust/WASM or app build."""
import ast
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import tarfile
import tempfile

HERE=Path(__file__).resolve().parent
ROOT=Path(subprocess.check_output(['git','rev-parse','--show-toplevel'],cwd=HERE).decode().strip())
AUTHOR=Path(sys.argv[1])
HEAD='ff0c63c3a1171a3a9b396e63ca99397d92507fed'
TREE='14b3a6eb6f27184ba2946719c4d88d8324280b90'
def git(*args,cwd=ROOT): return subprocess.check_output(['git',*args],cwd=cwd,stderr=subprocess.PIPE)
def obj(p,ref=HEAD): return git('show',ref+':'+p)
def sha(b): return hashlib.sha256(b).hexdigest()
def blob(b): return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
assert git('rev-parse',HEAD+'^{tree}').decode().strip()==TREE
assert git('rev-parse','HEAD',cwd=AUTHOR).decode().strip()==HEAD
assert git('status','--porcelain',cwd=AUTHOR)==b''
parent=git('rev-parse',HEAD+'^').decode().strip()
combined=obj('patches/tekstengine-nootnummering.patch')
old=obj('patches/tekstengine-nootnummering.patch',parent)
backport=obj('docs/tests/writer-paste-performance-20261210/backport-proposal/backport-only.patch')
assert sha(old)=='2c69ecf9a6e8d177e3a85108c0a3779a3883e16c99a69636587fcb17acae1d15'
assert sha(combined)=='b40985c3ad03a53bb88d4f00147ec9a2f329f3e70d4aec0b6e48d15990a90cc0'
assert combined.startswith(old) and combined[len(old):]==b'\n'+backport
paths=re.findall(rb'^diff --git a/(\S+) b/(\S+)$',combined,re.M)
appended=re.findall(rb'^diff --git a/(\S+) b/(\S+)$',backport,re.M)
assert len(appended)==5 and all(a==b for a,b in paths)
assert {a.decode() for a,b in appended}=={
 'crates/docx-layout/src/'+f for f in ['display_list.rs','lib.rs','place.rs','resolve_lines.rs','utf16_index.rs']}
archive=AUTHOR/'.local/betteroffice-4e982c.tar.gz'
assert archive.stat().st_size==53049820
assert sha(archive.read_bytes())=='a773c08b10e0a09e1f4f349cae7889b9f79f2e560ac3f16a0e5b94e25316ade7'
local=ROOT/'.local'; local.mkdir(exist_ok=True)
scratch=Path(tempfile.mkdtemp(prefix='independent-source-apply-ff0c63c3-',dir=local))
# Existing application patches also contain plain unified-diff headers, not
# only git-style diff --git headers (including story-container xml.rs).
selected={p.decode() for p in re.findall(rb'^\+\+\+ b/([^\r\n\t]+)',combined,re.M)}
with tarfile.open(archive) as tar:
    for member in tar:
        parts=PurePosixPath(member.name).parts
        rel=PurePosixPath(*parts[1:])
        if rel.as_posix() not in selected: continue
        assert not rel.is_absolute() and '..' not in rel.parts and member.isfile()
        target=scratch/rel
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_bytes(tar.extractfile(member).read())
git('init','-q',cwd=scratch)
patch=scratch/'combined.patch'; patch.write_bytes(combined)
git('-c','core.autocrlf=false','-c','core.eol=lf','apply','--check',str(patch),cwd=scratch)
git('-c','core.autocrlf=false','-c','core.eol=lf','apply',str(patch),cwd=scratch)
receipt=json.loads(obj('docs/tests/writer-paste-performance-20261210/backport-proposal/combined-apply-receipt.json'))
outputs=[]
for p,want in receipt['sourceSHA256'].items():
    raw=(scratch/p).read_bytes()
    assert sha(raw)==want
    assert raw==(AUTHOR/'.local/core-backport-candidate-2351'/p).read_bytes().replace(b'\r\n',b'\n')
    outputs.append({'path':p,'bytes':len(raw),'sha256':sha(raw),'gitBlob':blob(raw)})
upstream=json.loads((HERE/'raw/upstream-2351-commit.json').read_bytes())
assert upstream['sha']=='065ebbaab4416988f37e501505cbb2f648773e40'
up={f['filename']:f for f in upstream['files']}
u='crates/docx-layout/src/utf16_index.rs'
r='crates/docx-layout/src/resolve_lines.rs'
assert blob((scratch/u).read_bytes())==up[u]['sha']=='54e73754b4157e760cc66ec28ac7065b3e9dbb97'
assert blob((scratch/r).read_bytes())==up[r]['sha']=='95f423e2690449f2929f583bb26cafda4efa3d63'
with tarfile.open(archive) as tar:
    members={m.name.split('/',1)[1]:m for m in tar if '/' in m.name and m.isfile()}
    frozen_resolve=tar.extractfile(members[r]).read()
assert frozen_resolve==(HERE/'raw/upstream-2351-resolve-parent.rs').read_bytes().replace(b'\r\n',b'\n')
script=obj('scripts/bouw-tekstkern.py').decode()
oldscript=obj('scripts/bouw-tekstkern.py',parent).decode()
addition='''        # Upstream PR2351: shared UTF-16 indices, both line resolvers and atomic note labels.
        # Keep every existing core regression group below; these checks are additive.
        for groep in ['utf16_index::tests', 'shared_offsets_']:
            subprocess.run(['cargo', 'test', '-p', 'betteroffice-docx-layout', '--locked', '--lib', groep, '--', '--test-threads=2'], cwd=bronmap, check=True)
'''
assert addition in script and script.replace(addition,'')==oldscript
ast.parse(script)
meta=json.loads(obj('patches/tekstengine-nootnummering.json'))
oldmeta=json.loads(obj('patches/tekstengine-nootnummering.json',parent))
rest={k:v for k,v in meta.items() if k!='longParagraphBackportCandidate'}
rest['patchSha256']=oldmeta['patchSha256']; assert rest==oldmeta
assert meta['longParagraphBackportCandidate']['requiredTestFilters']==['utf16_index::tests','shared_offsets_']
expected_tests=[
 ('utf16_index.rs','slices_match_a_scan_from_the_start_at_every_offset'),
 ('resolve_lines.rs','shared_offsets_resolve_every_line_exactly_as_a_fresh_scan'),
 ('display_list.rs','shared_offsets_resolve_every_line_exactly_as_a_fresh_scan'),
 ('display_list.rs','shared_offsets_preserve_atomic_note_labels')]
for filename,name in expected_tests:
    source=(scratch/'crates/docx-layout/src'/filename).read_text()
    assert re.search(r'#\[test\]\s+fn '+name+r'\(',source)
critical=['vendor','pnpm-lock.yaml','package.json','.github/workflows','src','src-tauri']
for p in critical: assert git('rev-parse',HEAD+':'+p)==git('rev-parse',parent+':'+p)
result=dict(status='PASS_SOURCE_ONLY',head=HEAD,tree=TREE,parent=parent,
 originalPatchBytePrefix=True,combinedPatchSha256=sha(combined),appendedRustFiles=5,
 archiveBytes=archive.stat().st_size,archiveSha256=sha(archive.read_bytes()),
 wholePatchGitCheckAndApply=True,wholePatchUniquePaths=len(selected),outputs=outputs,
 upstreamCommit=upstream['sha'],upstreamIndexBlob=up[u]['sha'],upstreamResolveBlob=up[r]['sha'],
 frozenResolverEqualsRetainedUpstreamParent=True,oldProducerCommandsBytePreserved=True,
 requiredNewTestFunctions=expected_tests,criticalUntouched=critical,
 cargoTests='NOT_RUN',wasmBuild='NOT_RUN',abi='NOT_VERIFIED_NEW_BUILD',applicationPerformance='NOT_RUN',networkGET=False)
(HERE/'checks.json').write_bytes((json.dumps(result,indent=2)+'\n').encode())
print(json.dumps({'status':result['status'],'head':HEAD,'sourceOutputs':len(outputs),'newTestsNamed':len(expected_tests),'combinedPatchSHA256':sha(combined)}))
