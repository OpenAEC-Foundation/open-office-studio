"""Pure local generation. Preserve the normal job bytes; add only private opt-in wiring."""
from pathlib import Path
import subprocess
R=Path(__file__).resolve().parents[2]
D=R/'qa/feature-round-20261215'
base=subprocess.check_output(['git','show','f7681531b1921820d84f06d5c2f50e32cb772f3f:.github/workflows/office-tab-focus.yml'],cwd=R).decode()
inputs='''    inputs:
      feature_private_qa:
        description: Private reviewed Navigator447 + Spreadsheet448 round (root allocation required)
        required: false
        type: boolean
        default: false
      feature_purpose:
        description: Fixed Navigator447 + Spreadsheet448 production UI purpose only
        required: false
        type: choice
        default: feature447448
        options: [feature447448]
      feature_request_base64:
        description: Exact root-issued fresh request bytes as canonical base64
        required: false
        type: string
      feature_request_sha256:
        description: SHA256 of the exact root-issued request bytes
        required: false
        type: string
'''
base=base.replace('  workflow_dispatch:\n','  workflow_dispatch:\n'+inputs,1)
base=base.replace('  browser:\n','  browser:\n    if: github.event_name != \'workflow_dispatch\' || !inputs.feature_private_qa\n',1)
bootstrap=(D/'authority.mjs').read_text()
job='''  feature-private:
    if: github.event_name == 'workflow_dispatch' && inputs.feature_private_qa == true
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-22.04, windows-latest, macos-latest]
    runs-on: ${{ matrix.os }}
    timeout-minutes: 45
    env:
      GIT_CONFIG_COUNT: '1'
      GIT_CONFIG_KEY_0: core.autocrlf
      GIT_CONFIG_VALUE_0: 'false'
      FEATURE_REQUEST_BASE64: ${{ inputs.feature_request_base64 }}
      FEATURE_REQUEST_SHA256: ${{ inputs.feature_request_sha256 }}
      FEATURE_PURPOSE: ${{ inputs.feature_purpose }}
    defaults:
      run:
        shell: bash
    steps:
      - name: Root authority and first absolute clock BEFORE any checkout
        timeout-minutes: 1
        env:
          FEATURE_BOOTSTRAP: '1'
        run: |
          node --input-type=module <<'FEATURE_AUTHORITY'
'''
job+=''.join(('          '+line if line else '')+'\n' for line in bootstrap.splitlines())
job+='''          FEATURE_AUTHORITY
      - uses: actions/checkout@v4
        timeout-minutes: 2
        with:
          ref: ${{ fromJSON(format('{0}', '{}')) }}
          path: .local/app
          fetch-depth: 8
          persist-credentials: false
      - uses: actions/checkout@v4
        timeout-minutes: 2
        with:
          ref: ${{ github.sha }}
          path: .local/control
          fetch-depth: 16
          persist-credentials: false
      - name: Qualify immutable APP and QA, full input trees and remaining reserve
        working-directory: .local/control
        run: node qa/feature-round-20261215/qualify.mjs ../app
      - uses: actions/setup-node@v4
        timeout-minutes: 2
        with:
          node-version: 22
      - uses: actions/setup-python@v5
        timeout-minutes: 2
        with:
          python-version: '3.12'
      - uses: pnpm/action-setup@v4
        timeout-minutes: 2
        with:
          version: 11.25.0
      - name: Recheck original reserve before toolchain setup
        run: node .local/control/qa/feature-round-20261215/checkpoint.mjs work 1500000
      - uses: dtolnay/rust-toolchain@stable
        timeout-minutes: 3
        with:
          targets: wasm32-unknown-unknown
      - name: Install original APP dependencies inside original work clock
        run: node .local/control/qa/feature-round-20261215/command.mjs app-install .local/app
      - name: Materialize QA dependencies from that same offline pnpm store
        run: node .local/control/qa/feature-round-20261215/command.mjs qa-install .local/app
      - name: Fetch only four pinned preflight source objects into the isolated QA clone
        run: node .local/control/qa/feature-round-20261215/command.mjs preflight-objects .local/app
      - name: Require all parent controls on this runner before build or browser input
        run: node .local/control/qa/feature-round-20261215/command.mjs parent-checks .local/app
      - name: Install Chromium inside original work clock
        run: node .local/control/qa/feature-round-20261215/command.mjs browser-install .local/app
      - name: Build source-bound original APP at root route
        run: node .local/control/qa/feature-round-20261215/command.mjs build-root .local/app
      - name: Build source-bound original APP at hosted route
        run: node .local/control/qa/feature-round-20261215/command.mjs build-hosted .local/app
      - name: Execute the fixed reviewed Navigator447 + Spreadsheet448 case on both routes
        run: node .local/control/qa/feature-round-20261215/round-entry.mjs --run .local/app
      - name: Require full upload reserve on the original first-step clock
        if: always() && env.FEATURE_ALLOCATION_FILE != ''
        id: feature_upload_gate
        run: |
          node --input-type=module <<'FEATURE_UPLOAD_AUTHORITY'
__UPLOAD_BODY__
          FEATURE_UPLOAD_AUTHORITY
      - uses: actions/upload-artifact@v4
        if: always() && steps.feature_upload_gate.outcome == 'success'
        timeout-minutes: 3
        with:
          name: feature-private-20261215-${{ runner.os }}
          path: |
            .local/app/.local/feature-round/
            .local/app/.local/feature-round-dist.build.json
            .local/app/.local/feature-round-dist-hosted.build.json
            .local/control/.local/feature-round-parent/
            ${{ env.FEATURE_ALLOCATION_FILE }}
            ${{ env.FEATURE_ROOT_REQUEST_FILE }}
          include-hidden-files: true
'''
# Decode/validate request in the first step; expose only its validated immutable APP pin.
job=job.replace("${{ fromJSON(format('{0}', '{}')) }}", "${{ env.FEATURE_APP_SOURCE }}")
upload_body=bootstrap+'''\nconst { readFileSync } = await import('node:fs');
const retainedPlan = JSON.parse(readFileSync(process.env.FEATURE_ALLOCATION_FILE));
verifyPersistedPlan(retainedPlan, { raw: Buffer.from(process.env.FEATURE_REQUEST_BASE64, 'base64'),
  expectedHash: process.env.FEATURE_REQUEST_SHA256, env: process.env, phase: 'upload', minimumMs: 180000 });
'''
job=job.replace('__UPLOAD_BODY__',''.join(('          '+line if line else '')+'\n' for line in upload_body.splitlines()).rstrip('\n'))
(R/'.github/workflows/office-tab-focus.yml').write_text(base+job,encoding='utf-8',newline='\n')
