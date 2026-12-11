"""Pure local generation. Preserve the normal job bytes; add only private opt-in wiring."""
from pathlib import Path
import subprocess
R=Path(__file__).resolve().parents[2]
D=R/'qa/writer-paste-round-20261211'
base=subprocess.check_output(['git','show','6b3affdc39376ae0d99e43db52381f40e791bf4e:.github/workflows/office-tab-focus.yml'],cwd=R).decode()
inputs='''    inputs:
      writer_private_qa:
        description: Private reviewed Writer-only round (root allocation required)
        required: false
        type: boolean
        default: false
      writer_purpose:
        description: Explicit acceptance or diagnostic unchanged-production baseline only
        required: false
        type: choice
        default: acceptance
        options: [acceptance, baseline435]
      writer_request_base64:
        description: Exact root-issued fresh request bytes as canonical base64
        required: false
        type: string
      writer_request_sha256:
        description: SHA256 of the exact root-issued request bytes
        required: false
        type: string
'''
base=base.replace('  workflow_dispatch:\n','  workflow_dispatch:\n'+inputs,1)
base=base.replace('  browser:\n','  browser:\n    if: github.event_name != \'workflow_dispatch\' || !inputs.writer_private_qa\n',1)
bootstrap=(D/'authority.mjs').read_text()
job='''  writer-private:
    if: github.event_name == 'workflow_dispatch' && inputs.writer_private_qa == true
    strategy:
      fail-fast: false
      matrix:
        os: ${{ inputs.writer_purpose == 'baseline435' && fromJSON('["ubuntu-22.04"]') || fromJSON('["ubuntu-22.04","windows-latest","macos-latest"]') }}
    runs-on: ${{ matrix.os }}
    timeout-minutes: 45
    env:
      WRITER_REQUEST_BASE64: ${{ inputs.writer_request_base64 }}
      WRITER_REQUEST_SHA256: ${{ inputs.writer_request_sha256 }}
      WRITER_PURPOSE: ${{ inputs.writer_purpose }}
    defaults:
      run:
        shell: bash
    steps:
      - name: Root authority and first absolute clock BEFORE any checkout
        timeout-minutes: 1
        env:
          WRITER_BOOTSTRAP: '1'
        run: |
          node --input-type=module <<'WRITER_AUTHORITY'
'''
job+=''.join(('          '+line if line else '')+'\n' for line in bootstrap.splitlines())
job+='''          WRITER_AUTHORITY
      - uses: actions/checkout@v4
        timeout-minutes: 2
        with:
          ref: ${{ fromJSON(format('{0}', '{}')) }}
          path: app
          persist-credentials: false
      - uses: actions/checkout@v4
        timeout-minutes: 2
        with:
          ref: ${{ github.sha }}
          path: control
          persist-credentials: false
      - name: Qualify immutable APP and QA, full input trees and remaining reserve
        working-directory: control
        run: node qa/writer-paste-round-20261211/qualify.mjs ../app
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
        run: node control/qa/writer-paste-round-20261211/checkpoint.mjs work 1200000
      - uses: dtolnay/rust-toolchain@stable
        timeout-minutes: 3
        with:
          targets: wasm32-unknown-unknown
      - name: Install original APP dependencies inside original work clock
        run: node control/qa/writer-paste-round-20261211/command.mjs app-install app
      - name: Materialize QA dependencies from that same offline pnpm store
        run: node control/qa/writer-paste-round-20261211/command.mjs qa-install app
      - name: Install Chromium inside original work clock
        run: node control/qa/writer-paste-round-20261211/command.mjs browser-install app
      - name: Build source-bound original APP at root route
        run: node control/qa/writer-paste-round-20261211/command.mjs build-root app
      - name: Build source-bound original APP at hosted route
        if: inputs.writer_purpose == 'acceptance'
        run: node control/qa/writer-paste-round-20261211/command.mjs build-hosted app
      - name: Execute the explicitly selected Writer purpose without fallback
        run: node control/qa/writer-paste-round-20261211/run.mjs app
      - name: Require full upload reserve on the original first-step clock
        if: always() && env.WRITER_ALLOCATION_FILE != ''
        id: writer_upload_gate
        run: |
          node --input-type=module <<'WRITER_UPLOAD_AUTHORITY'
__UPLOAD_BODY__
          WRITER_UPLOAD_AUTHORITY
      - uses: actions/upload-artifact@v4
        if: always() && steps.writer_upload_gate.outcome == 'success'
        timeout-minutes: 3
        with:
          name: writer-private-20261211-${{ runner.os }}
          path: |
            app/.local/writer-paste-round/
            app/.local/writer-paste-tabs-*/
            app/.local/writer-combination-*/
            app/.local/writer-paste-dist.build.json
            app/.local/writer-paste-dist-hosted.build.json
            control/.local/writer-paste-parent/
            ${{ env.WRITER_ALLOCATION_FILE }}
            ${{ env.WRITER_ROOT_REQUEST_FILE }}
          include-hidden-files: true
'''
# Decode/validate request in the first step; expose only its validated immutable APP pin.
job=job.replace("${{ fromJSON(format('{0}', '{}')) }}", "${{ env.WRITER_APP_SOURCE }}")
upload_body=bootstrap+'''\nconst { readFileSync } = await import('node:fs');
const retainedPlan = JSON.parse(readFileSync(process.env.WRITER_ALLOCATION_FILE));
verifyPersistedPlan(retainedPlan, { raw: Buffer.from(process.env.WRITER_REQUEST_BASE64, 'base64'),
  expectedHash: process.env.WRITER_REQUEST_SHA256, env: process.env, phase: 'upload', minimumMs: 180000 });
'''
job=job.replace('__UPLOAD_BODY__',''.join(('          '+line if line else '')+'\n' for line in upload_body.splitlines()).rstrip('\n'))
(R/'.github/workflows/office-tab-focus.yml').write_text(base+job,encoding='utf-8',newline='\n')
