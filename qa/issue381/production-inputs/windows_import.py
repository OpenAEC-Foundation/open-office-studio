"""Disabled-by-default DERIVED importlibrary recipe. No compiler or DLL execution."""
import hashlib
import json
import os
import ntpath
import platform
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path, PureWindowsPath

from export_contract import definition, exports, require, validate_archive, validate_table
from descriptor_debug_proposal import validate_disclosure

HERE = Path(__file__).resolve().parent
FILES = ('windows_import.py','run-lib.ps1','export_contract.py','revenge-export-contract.json',
         'windows_config.h','windows-build-proposal.json','README.md','named-def-strategy.md',
         'descriptor_debug_proposal.py','descriptor-debug.disabled.json','descriptor-hook-review.md')
DLL_SHA = '1dde32bfcba3223295a71e337b86d649dfd2fb30e7a917cbb400e8314e973b83'
LIB_SHA = 'fde148a275981855689c45f932dda56b10dc9289a0290826a0fb93478da34929'
LINK_SHA = 'a364af801a8539e4324d9489313dbf001d959128451fc99a27b24676bbac058f'


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def tool_environment(values, tool_directory):
    # os.environ is case-insensitive on Windows; its plain dict copy is not.
    # Normalize keys only, never values, and never log the environment.
    environment = {}
    for key, value in values.items():
        canonical = key.upper()
        require(canonical not in environment or environment[canonical] == value,
                'Conflicting Windows environment key spellings')
        environment[canonical] = value
    system_root = environment.get('SYSTEMROOT')
    require(isinstance(system_root,str) and PureWindowsPath(system_root).is_absolute(),
            'Missing/invalid Windows SYSTEMROOT; no fallback')
    require(Path(system_root).is_dir() and (Path(system_root)/'System32').is_dir(),
            'Existing Windows root/System32 directories required; no fallback')
    for name in ['CL','_CL_','LINK','_LINK_','LIB','INCLUDE','VS_UNICODE_OUTPUT']:
        environment.pop(name,None)
    environment['PATH'] = str(tool_directory)+';'+ntpath.join(system_root,'System32')
    return environment


def main():
    request_path = Path(sys.argv[1]).resolve()
    request = json.loads(request_path.read_bytes())
    require(request.get('enabled') is True, 'DISABLED: no importlibrary tool allocation')
    require(request['mode'] == 'derive-import-library-only' and request['allocationReference'], 'Mode/allocation')
    require(platform.system() == 'Windows' and platform.machine().lower() in {'amd64','x86_64'}, 'Host')
    require(re.fullmatch(r'381-[a-zA-Z0-9-]{16,80}',request['nonce']), 'Nonce syntax')
    require(os.environ.get('OOS_381_INPUT_NONCE') == request['nonce'], 'Nonce')
    start = request['startEpoch']
    require(type(start) is int and start <= time.time() <= start+60, 'Fresh absolute start')
    require(0 <= start-request['criticalQueueReviewedAtEpoch'] <= 60, 'Fresh host/queue attestation')
    require(request['toolDeadlineEpoch'] == start+120 and request['finalDeadlineEpoch'] == start+300, 'Absolute budget')
    require(re.fullmatch('[0-9a-f]{40}',request['frozenSourceCommit']), 'Frozen source')
    require(set(request['sourceSha256']) == set(FILES), 'Complete source bindings')
    validate_disclosure(request.get('descriptorMetadata'))
    repo = Path(subprocess.check_output(['git','rev-parse','--show-toplevel'],text=True).strip()).resolve()
    for name in FILES:
        path = HERE/name; expected = request['sourceSha256'][name]
        require(sha(path) == expected, 'Local source bytes')
        data = subprocess.check_output(['git','show',request['frozenSourceCommit']+':'+path.relative_to(repo).as_posix()])
        require(hashlib.sha256(data).hexdigest() == expected, 'Frozen Git source bytes')
    dll, lib, link = (Path(request[key]).resolve() for key in ('dllPath','libToolPath','linkToolPath'))
    require(sha(dll) == DLL_SHA and sha(lib) == LIB_SHA and sha(link) == LINK_SHA, 'Pinned DLL/tools')
    require(lib.name.lower() == 'lib.exe' and link.name.lower() == 'link.exe' and lib.parent == link.parent, 'Paired tool directory')
    table = exports(dll.read_bytes())
    validate_table(table, json.loads((HERE/'revenge-export-contract.json').read_bytes()))
    out = repo/'.local/issue381'/('derived-import-'+request['nonce'])
    require(out.parent.absolute()==out.parent.resolve() and out.parent.resolve().is_relative_to(repo),'Own output parent containment')
    out.mkdir(parents=True,exist_ok=False)
    (out/'request.json').write_bytes(request_path.read_bytes())
    (out/'revenge.def').write_bytes(definition(table).encode('ascii'))
    args = [str(lib),'/NOLOGO','/MACHINE:X64','/DEF:'+str(out/'revenge.def'),'/OUT:'+str(out/'revenge.lib')]
    report = {'designation':'DERIVED IMPORT ARCHIVE ONLY; ORIGINAL REVENGE DLL UNCHANGED',
              'argv':args,'sourceDllSha256':DLL_SHA,'libToolSha256':LIB_SHA,'linkToolSha256':LINK_SHA,
              'originalProducerImportlibrary':False,'originalCompilerFlagsClaimed':False,
              'descriptorMetadataDisclosure':request['descriptorMetadata']}
    try:
        environment = tool_environment(os.environ,lib.parent)
        pwsh = shutil.which('pwsh')
        require(pwsh is not None,'Existing PowerShell host unavailable; no install')
        remaining = int(start+120-time.time()); require(remaining > 0,'Tool deadline')
        result = subprocess.run([pwsh,'-NoProfile','-File',str(HERE/'run-lib.ps1'),
                                 str(request_path),str(out)],cwd=out,env=environment,
                                capture_output=True,timeout=remaining+15)
        (out/'wrapper.stdout').write_bytes(result.stdout); (out/'wrapper.stderr').write_bytes(result.stderr)
        require(result.returncode == 0,'LIB failed; no retry')
        require({p.name for p in out.iterdir()} == {'request.json','revenge.def','revenge.lib','revenge.exp','lib.stdout','lib.stderr','wrapper.stdout','wrapper.stderr'},'Unexpected output')
        report['archiveContract'] = validate_archive((out/'revenge.lib').read_bytes(),table,
                                                    descriptor_metadata=request['descriptorMetadata'])
        report['importlibrarySha256'] = sha(out/'revenge.lib')
        report['status'] = 'DERIVED_ARCHIVE_STATIC_CONTRACT_ONLY_NOT_ABI_OR_LINK_ACCEPTANCE'
    except Exception as error:
        report.update(status='FAIL',error=f'{type(error).__name__}: {error}')
    finally:
        report['finishedAtEpoch'] = int(time.time())
        report['originalDllAndToolsUnchanged'] = sha(dll)==DLL_SHA and sha(lib)==LIB_SHA and sha(link)==LINK_SHA
        if not report['originalDllAndToolsUnchanged'] or time.time() > start+120:
            report['status'] = 'FAIL'
        (out/'report.json').write_bytes((json.dumps(report,indent=2)+'\n').encode())
    return 0 if report['status'].startswith('DERIVED_ARCHIVE_') else 2


if __name__ == '__main__':
    sys.exit(main())
