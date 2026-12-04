"""Bind the actual setup-python role, not PATH or the Apple /usr/bin shim."""
from pathlib import Path
import os,platform,re,sys
from contract import require,digest

def bind_role(env=None,executable=None,version=None):
    env=os.environ if env is None else env
    executable=sys.executable if executable is None else executable
    version=platform.python_version() if version is None else version
    declared=env.get('OOS_PLANNER_PYTHON_PATH','');declared_version=env.get('OOS_PLANNER_PYTHON_VERSION','')
    require(Path(declared).is_absolute() and Path(declared).is_file(),'Explicit setup-python executable output required')
    path=Path(declared).resolve();current=Path(executable).resolve()
    require(current==path and os.path.samefile(current,path),'Planner role differs from actual setup-python worker')
    require(re.fullmatch(r'3\.12\.[0-9]+',version) is not None and version==declared_version,'Exact setup-python3.12 version output required')
    return {'path':str(path),'sha256':digest(path),'version':version,'origin':'actions/setup-python@v5 python-path/python-version outputs','actualWorkerSameFile':True}

def role_env(env,role):
    return {**env,'OOS_PLANNER_PYTHON_PATH':role['path'],'OOS_PLANNER_PYTHON_SHA256':role['sha256'],'OOS_PLANNER_PYTHON_VERSION':role['version']}
