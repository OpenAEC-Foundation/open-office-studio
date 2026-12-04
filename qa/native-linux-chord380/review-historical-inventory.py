"""Run the actual historical guard against REAL825 and the actual Git candidate.
Only local byte reads and in-memory mutation controls; no fake CORE/host/app/API.
"""
import argparse,hashlib,importlib.util,json,subprocess,textwrap
from pathlib import Path
HERE=Path(__file__).resolve().parent
def git(*args):return subprocess.check_output(['git',*args])
args=argparse.ArgumentParser();args.add_argument('--staged',action='store_true');args.add_argument('--candidate',default='HEAD');options=args.parse_args()
candidate='INDEX'if options.staged else git('rev-parse',options.candidate).decode().strip()
def data(path):return git('show',(':'+path)if options.staged else candidate+':'+path)
guard_path='qa/native-linux-chord380/activation.py';raw=data(guard_path);assert raw==Path(guard_path).read_bytes(),'Test actual candidate guard bytes'
spec=importlib.util.spec_from_file_location('activation',HERE/'activation.py');guard=importlib.util.module_from_spec(spec);spec.loader.exec_module(guard)
assert guard.CORE=='825275f0e7fd9a595228812d2ceed1aade51a63f'
source=raw.decode();start=source.index(" for line in git('ls-tree','-r',CORE,'--',BASE).decode().splitlines():");end=source.index('\n p=parse(',start);actual_loop=textwrap.dedent(source[start:end])
inventory=[]
for line in git('ls-tree','-r',guard.CORE,'--',guard.BASE).decode().splitlines():
 meta,path=line.split('\t');current=data(path);historical=git('show',guard.CORE+':'+path)
 inventory.append({'path':path,'baselineGitBlob':meta.split()[2],'candidateGitBlob':guard.blob(current),'unchanged':current==historical,'sha256':guard.sha(current)})
assert len(inventory)==22
def execute(overrides=None):
 overrides=overrides or{}
 def actual_git(*parts):
  if parts[0]=='show'and parts[1].startswith(candidate+':'):
   path=parts[1].split(':',1)[1];return overrides[path]if path in overrides else data(path)
  return git(*parts)
 context={'git':actual_git,'CORE':guard.CORE,'BASE':guard.BASE,'code':candidate,'sha':guard.sha,'CORRECTED_POINTER_SHA256':guard.CORRECTED_POINTER_SHA256,'CORRECTED_CONTROLLER_SHA256':guard.CORRECTED_CONTROLLER_SHA256,'CORRECTED_NATIVE_SHA256':guard.CORRECTED_NATIVE_SHA256}
 exec(compile(actual_loop,guard_path+':actual825loop','exec'),context)
execute()
assert sum(p['unchanged']for p in inventory)==19
assert {p['path']for p in inventory if not p['unchanged']}=={guard.BASE+'pointer.mjs',guard.BASE+'controller.mjs',guard.BASE+'native.mjs'}
rejected=[]
for entry in inventory:
 path=entry['path']
 try:execute({path:data(path)+b'\nIN_MEMORY_MUTATION_CONTROL'})
 except AssertionError:rejected.append(path)
 else:raise AssertionError('Actual historical guard accepted mutation: '+path)
print(json.dumps({'status':'PASS_REAL825_VS_ACTUAL_CANDIDATE','candidate':candidate,'historicalCommit':guard.CORE,'actualOldFiles':len(inventory),'unchangedOldFiles':sum(p['unchanged']for p in inventory),'onlyThreeExactCorrectedBytePinsAllowed':True,'everyOldFileMutationRejected':len(rejected),'historicalReviewPointerUnchanged':next(p for p in inventory if p['path'].endswith('/review-pointer.mjs'))['unchanged'],'nativeExecuted':False,'inventory':inventory}))
