"""Generate and bind an unallocated manual-only workflow. No network or execution."""
import ast,base64,hashlib,json,pathlib
ROOT=pathlib.Path(__file__).resolve().parents[2];HERE=pathlib.Path(__file__).resolve().parent
sha=lambda b:hashlib.sha256(b).hexdigest()
observer=(HERE/'observe.py').read_bytes();authority=(HERE/'authority.py').read_bytes();infra=(HERE/'infra.py').read_bytes()
workflow='''name: QA403 read-only stock-keyring observation (closed)
on:
  workflow_dispatch:
    inputs:
      execution_approved:
        type: boolean
        default: false
      approval_b64:
        type: string
        default: ''
      approval_sha256:
        type: string
        default: ''
permissions:
  contents: read
concurrency:
  group: qa403-keyring-observation
  cancel-in-progress: false
jobs:
  observe:
    if: inputs.execution_approved == true && github.actor == 'jungle-diff' && github.run_attempt == 1
    runs-on: ubuntu-22.04
    timeout-minutes: 2
    env:
      APPROVAL_B64: ${{ inputs.approval_b64 }}
      APPROVAL_SHA: ${{ inputs.approval_sha256 }}
    steps:
      - name: Original authority and read-only bounded observations
        id: work
        shell: bash
        run: |
          set -eu
          python3 - <<'PY'
          import base64,hashlib,json,os,pathlib,sys,time
          root=pathlib.Path(os.environ['RUNNER_TEMP'])/'qa403-keyring-only';root.mkdir(exist_ok=False)
          OBSERVER_B64='@OBSERVER@'
          AUTHORITY_B64='@AUTHORITY@'
          INFRA_B64='@INFRA@'
          observer=base64.b64decode(OBSERVER_B64,validate=True);authority=base64.b64decode(AUTHORITY_B64,validate=True);infra=base64.b64decode(INFRA_B64,validate=True)
          assert hashlib.sha256(observer).hexdigest()=='@OBSERVER_SHA@'
          assert hashlib.sha256(authority).hexdigest()=='@AUTHORITY_SHA@'
          assert hashlib.sha256(infra).hexdigest()=='@INFRA_SHA@'
          (root/'observe.py').write_bytes(observer);(root/'authority.py').write_bytes(authority);(root/'infra.py').write_bytes(infra)
          sys.path.insert(0,str(root));from authority import validate
          assert 0<len(os.environ['APPROVAL_B64'])<=16384
          raw=base64.b64decode(os.environ['APPROVAL_B64'],validate=True);assert hashlib.sha256(raw).hexdigest()==os.environ['APPROVAL_SHA']
          r=json.loads(raw);c=validate(r,os.environ,int(time.time()*1000),hashlib.sha256(observer).hexdigest())
          (root/'request.json').write_bytes(raw);(root/'clock.json').write_text(json.dumps(c))
          (root/'source-binding.json').write_text(json.dumps({'harnessSource':r['harnessSource'],'workflowRef':r['workflowRef'],'observerSha256':hashlib.sha256(observer).hexdigest(),'authoritySha256':hashlib.sha256(authority).hexdigest(),'infraSha256':hashlib.sha256(infra).hexdigest(),'noAppArtifact':True,'noInstall':True}))
          PY
          seconds=$(python3 -c 'import json,os,time;print(max(1,(json.load(open(os.environ["RUNNER_TEMP"]+"/qa403-keyring-only/clock.json"))["cleanup"]-int(time.time()*1000))//1000))')
          deadline=$(python3 -c 'import json,os;print(json.load(open(os.environ["RUNNER_TEMP"]+"/qa403-keyring-only/clock.json"))["work"])')
          set +e
          setsid timeout --signal=TERM --kill-after=1s "$seconds" python3 "$RUNNER_TEMP/qa403-keyring-only/observe.py" "$RUNNER_TEMP/qa403-keyring-only" "$deadline" > "$RUNNER_TEMP/qa403-keyring-only/observer.log" 2>&1
          echo "status=$?" >> "$GITHUB_OUTPUT"
      - name: Own command closure and original upload budget
        if: always()
        id: budget
        shell: bash
        run: |
          python3 - <<'PY'
          import json,os,pathlib,time
          root=pathlib.Path(os.environ['RUNNER_TEMP'])/'qa403-keyring-only'
          c=json.loads((root/'clock.json').read_bytes());r=json.loads((root/'observations.json').read_bytes())
          assert int(time.time()*1000)<=c['cleanup']  # Partial/uncertain closure proof may upload; final status still fails.
          with open(os.environ['GITHUB_OUTPUT'],'a') as f:f.write('ready=true\\n')
          PY
      - name: Retain only observed facts inside the original two minutes
        if: always() && steps.budget.outputs.ready == 'true'
        id: proof
        timeout-minutes: 1
        uses: actions/upload-artifact@v4
        with:
          name: qa403-readonly-keyring-observations
          path: ${{ runner.temp }}/qa403-keyring-only
          include-hidden-files: true
          compression-level: 0
          if-no-files-found: error
      - name: Truthful observation-only status
        if: always()
        shell: bash
        env:
          WORK_STATUS: ${{ steps.work.outputs.status }}
          UPLOAD_STATUS: ${{ steps.proof.outcome }}
        run: |
          test "$WORK_STATUS" = 0
          test "$UPLOAD_STATUS" = success
          python3 - <<'PY'
          import json,os,time
          root=os.environ['RUNNER_TEMP']+'/qa403-keyring-only/'
          c=json.load(open(root+'clock.json'));r=json.load(open(root+'observations.json'))
          assert int(time.time()*1000)<=c['upload'] and r['observationsComplete'] and r['ownCommandsClosed'] and r['consumerEligible'] is False
          PY
'''
workflow=workflow.replace('@OBSERVER@',base64.b64encode(observer).decode()).replace('@AUTHORITY@',base64.b64encode(authority).decode()).replace('@OBSERVER_SHA@',sha(observer)).replace('@AUTHORITY_SHA@',sha(authority)).replace('@INFRA@',base64.b64encode(infra).decode()).replace('@INFRA_SHA@',sha(infra))
for path in [HERE/'workflow.disabled.yml',ROOT/'.github/workflows/office-tab-focus.yml']:path.write_text(workflow,encoding='utf-8',newline='\n')
request=json.loads((HERE/'request.disabled.json').read_bytes());assert request['observerSha256']==sha(observer) and not any(request[k] for k in ['executionApproved','reviewApproved','allocationApproved'])
for p in HERE.glob('*.py'):ast.parse(p.read_bytes(),filename=str(p))
files={p.relative_to(ROOT).as_posix():sha(p.read_bytes()) for p in sorted(HERE.rglob('*')) if p.is_file() and p.name!='manifest.json'}
files['.github/workflows/office-tab-focus.yml']=sha((ROOT/'.github/workflows/office-tab-focus.yml').read_bytes())
manifest={'schema':'issue403-keyring-preflight-manifest-v1','files':files,'originalConsumer':'15691df508a98f0bc3d7ff087d175f288f2e9473','originalConsumerRun':47333031624,'executionApproved':False,'budgetSeconds':{'work':40,'cleanup':50,'upload':120},'artifactTransfer':False,'install':False}
(HERE/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8',newline='\n');print(json.dumps({'manifestSha256':sha((HERE/'manifest.json').read_bytes()),'inputs':len(files)}))
