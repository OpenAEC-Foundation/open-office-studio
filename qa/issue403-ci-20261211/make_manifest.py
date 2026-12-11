"""Pure canonical source/consumer/builder inventory; excludes itself's output and generated test receipts."""
import hashlib,json,pathlib,subprocess
ROOT=pathlib.Path(__file__).resolve().parents[2];HERE=pathlib.Path(__file__).resolve().parent
paths=['.github/workflows/desktop.yml','package.json','pnpm-lock.yaml','src-tauri/Cargo.toml','src-tauri/Cargo.lock','src-tauri/tauri.conf.json','src-tauri/build.rs','assets/lettertypen.json','assets/woordenboeken.json','scripts/kopieer-assets.mjs','scripts/haal-lettertypen.mjs','scripts/haal-woordenboeken.mjs','scripts/gebruik-ubuntu-hoofdarchief.py','scripts/proef-native-editorbatch.py','scripts/presentatieengine-compatibiliteit.ts','scripts/presentatie-woordwissen.ts','scripts/issue403-save-trace.ts','src/editors.tsx','src/opslag.ts','src/OfficeStudio.tsx','src/werkbestand.ts','src/presentatie/saveTrace.ts','src/presentatie/notitiesSessie.ts','src/presentatie/dianummers.ts','src/presentatie/weergaveSnapshot.ts','vite.config.ts','tests/fixtures/presentatie-403.pptx']
paths+=subprocess.check_output(['git','ls-tree','-r','--name-only','HEAD','--','qa/issue403-research-20261211'],cwd=ROOT).decode().splitlines()
paths += ['qa/issue403-ci-20261211/index-qualifier/Cargo.toml','qa/issue403-ci-20261211/index-qualifier/Cargo.lock','qa/issue403-ci-20261211/index-qualifier/src/main.rs']
paths += ['src-tauri/tauri.linux.conf.json','src-tauri/src/main.rs', 'qa/issue403-ci-20261211/native-index-boundary/rust-qualifier/Cargo.toml','qa/issue403-ci-20261211/native-index-boundary/rust-qualifier/Cargo.lock','qa/issue403-ci-20261211/native-index-boundary/rust-qualifier/src/main.rs']
paths += ['scripts/matrix_kenmerken.py','scripts/writer_glyphs.py','scripts/vergelijk_pakketten.py']
paths += ['pnpm-workspace.yaml','tsconfig.json','scripts/kopieer-licenties.mjs','scripts/bouw-spelling-wasm.mjs','src/spelling/rust/Cargo.toml','src/spelling/rust/Cargo.lock']
paths += ['qa/issue403-ci-20261211/history/index.json','qa/issue403-research-20261211/driver_provenance.py','qa/issue403-research-20261211/test_driver_provenance.py','qa/issue403-research-20261211/index_contract.py','qa/issue403-research-20261211/test_index_contract.py','qa/issue403-research-20261211/test_provider_closure.py']
paths += [p.relative_to(ROOT).as_posix() for p in HERE.iterdir() if p.is_file() and p.name not in ['manifest.json','results.json','tests.txt','workflow-result.json']]
rows=[]
for path in sorted(set(paths)):
    raw=(ROOT/path).read_bytes()
    # Respect intentional Git -text witnesses (including retained CRLF JSON); do not silently normalize them.
    attr=subprocess.check_output(['git','check-attr','text','--',path],cwd=ROOT).decode().strip().rsplit(': ',1)[-1]
    if attr!='unset':raw=raw.replace(b'\r\n',b'\n')
    rows.append(dict(path=path,bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest()))
data=(json.dumps(dict(schema='ISSUE403_PRIVATE_INPUTS_V1',observerBase='60eb71bdd9fb5b21feefe0c6658a01ac06021fe4',inputs=rows),indent=2)+'\n').encode()
(HERE/'manifest.json').write_bytes(data);print(json.dumps(dict(inputs=len(rows),sha256=hashlib.sha256(data).hexdigest())))
