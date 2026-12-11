"""Pure private-job generation; the ordinary three-platform producer stays byte-preserved."""
from pathlib import Path
import subprocess
ROOT=Path(__file__).resolve().parents[2];HERE=Path(__file__).resolve().parent
base=subprocess.check_output(['git','show','60eb71bdd9fb5b21feefe0c6658a01ac06021fe4:.github/workflows/desktop.yml'],cwd=ROOT).decode()
base=base.replace('  workflow_dispatch:\n','''  workflow_dispatch:
    inputs:
      private403:
        description: Private Linux Suite403 research only; explicit root allocation required
        required: false
        type: boolean
        default: false
      issue403_request_base64:
        description: Exact root-issued fresh approved request as canonical base64
        required: false
        type: string
      issue403_request_sha256:
        description: SHA256 of root request bytes
        required: false
        type: string
''',1)
old="    if: github.event_name == 'workflow_dispatch' || !github.event.pull_request.draft\n"
new="    if: (github.event_name == 'workflow_dispatch' || !github.event.pull_request.draft) && !(github.event_name == 'workflow_dispatch' && inputs.private403)\n"
assert base.count(old)==1;base=base.replace(old,new,1)
authority=(HERE/'authority.py').read_text()
indent=lambda s:''.join(('          '+line if line else '')+'\n' for line in s.splitlines())
job='''  private403:
    if: github.event_name == 'workflow_dispatch' && inputs.private403 == true
    runs-on: ubuntu-22.04
    timeout-minutes: 70
    env:
      ISSUE403_REQUEST_BASE64: ${{ inputs.issue403_request_base64 }}
      ISSUE403_REQUEST_SHA256: ${{ inputs.issue403_request_sha256 }}
      CARGO_PROFILE_DEV_DEBUG: '0'
      CARGO_PROFILE_TEST_DEBUG: '0'
    defaults:
      run:
        shell: bash
    steps:
      - name: Root authority and first whole-job clock BEFORE checkout
        timeout-minutes: 1
        env:
          ISSUE403_BOOTSTRAP: '1'
        run: |
          python3 - <<'ISSUE403_AUTHORITY'
'''+indent(authority)+'''          ISSUE403_AUTHORITY
      - uses: actions/checkout@v4
        timeout-minutes: 3
        with:
          ref: ${{ github.sha }}
          fetch-depth: 0
          persist-credentials: false
      - uses: actions/setup-node@v4
        timeout-minutes: 2
        with:
          node-version: 22
      - uses: pnpm/action-setup@v4
        timeout-minutes: 2
        with:
          version: 11.25.0
      - uses: dtolnay/rust-toolchain@stable
        timeout-minutes: 3
        with:
          targets: wasm32-unknown-unknown
      - uses: actions/setup-python@v5
        timeout-minutes: 2
        with:
          python-version: '3.12'
      - uses: actions/cache@v4
        timeout-minutes: 2
        with:
          path: .local/lettertypen-cache
          key: lettertypen-${{ hashFiles('assets/lettertypen.json') }}
      - uses: actions/cache@v4
        timeout-minutes: 2
        with:
          path: .local/woordenboeken-cache
          key: woordenboeken-${{ hashFiles('assets/woordenboeken.json') }}
      - name: Fresh owned prerequisites and exact assets under setup deadline
        run: python qa/issue403-ci-20261211/controller.py prepare
      - name: One full Suite DEB with exact readonly403 observer flag and QA identity
        run: python qa/issue403-ci-20261211/controller.py build
      - name: Whole DEB, independent payload and installed ELF qualification
        run: python qa/issue403-ci-20261211/controller.py package
      - name: Separate readonly native fingerprint then unchanged shared-context pair
        run: python qa/issue403-ci-20261211/controller.py native
      - name: Close only recorded owned sessions and retain cleanup status
        if: always() && env.ISSUE403_PLAN != ''
        timeout-minutes: 2
        run: python qa/issue403-ci-20261211/controller.py cleanup
      - name: Require original full upload reserve even after failure
        if: always() && env.ISSUE403_PLAN != ''
        id: issue403_upload
        run: |
          python3 - <<'ISSUE403_UPLOAD_AUTHORITY'
'''+indent(authority+'''\nraw=base64.b64decode(os.environ['ISSUE403_REQUEST_BASE64'],validate=True)
p=decode(pathlib.Path(os.environ['ISSUE403_PLAN']).read_bytes())
verify(p,raw,os.environ['ISSUE403_REQUEST_SHA256'],os.environ,int(time.time()*1000),'upload',240000)
''')+'''          ISSUE403_UPLOAD_AUTHORITY
      - uses: actions/upload-artifact@v4
        if: always() && steps.issue403_upload.outcome == 'success'
        timeout-minutes: 4
        with:
          name: issue403-private-linux-suite-deb
          path: |
            .local/issue403-ci/
            ${{ env.ISSUE403_PLAN }}
            ${{ env.ISSUE403_RAW_REQUEST }}
          include-hidden-files: true
          if-no-files-found: warn
'''
(ROOT/'.github/workflows/desktop.yml').write_text(base+job,encoding='utf-8',newline='\n')
