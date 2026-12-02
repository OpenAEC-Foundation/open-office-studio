"""Read retained inputs only; no download, DLL load, converter, build or signing.

Usage: python inventory-existing-inputs.py WORKSPACE_ROOT SIGN_INPUT_JSON OUTPUT
The PE reader is deliberately limited to static header/import/export inventory.
It does not establish compiler provenance, complete ABI or MSI member equality.
"""
import hashlib
import json
import struct
import sys
from pathlib import Path


def digest(path):
    with path.open('rb') as source:
        return hashlib.file_digest(source, 'sha256').hexdigest()


def binding(path):
    return {'path': str(path.resolve()), 'bytes': path.stat().st_size,
            'sha256': digest(path)}


def pe_inventory(path):
    data = path.read_bytes()

    def unpack(fmt, offset):
        size = struct.calcsize(fmt)
        if offset < 0 or offset + size > len(data):
            raise ValueError('PE structure outside file')
        return struct.unpack_from(fmt, data, offset)

    def string(offset):
        if offset < 0 or offset >= len(data):
            raise ValueError('PE string outside file')
        end = data.index(b'\0', offset)
        return data[offset:end].decode('ascii')

    assert data[:2] == b'MZ'
    head = unpack('<I', 0x3c)[0]
    assert data[head:head+4] == b'PE\0\0'
    machine, count, timestamp, _, _, optional_size, flags = unpack('<HHIIIHH', head+4)
    optional = head + 24
    assert unpack('<H', optional)[0] == 0x20b, 'only observed PE32+ is supported'
    assert optional_size >= 240 and unpack('<I', optional+108)[0] >= 16
    assert machine == 0x8664 and flags & 0x2000, 'expected x64 DLL'
    sections = []
    for n in range(count):
        pos = optional + optional_size + 40*n
        virtual_size, virtual, raw_size, raw = unpack('<IIII', pos+8)
        assert raw + raw_size <= len(data)
        sections.append((virtual, virtual_size, raw, raw_size))

    def offset(rva):
        for virtual, virtual_size, raw, raw_size in sections:
            if virtual <= rva < virtual + max(virtual_size, raw_size):
                delta = rva-virtual
                assert delta < raw_size, 'RVA has no file bytes'
                return raw + delta
        raise ValueError('RVA not mapped to section')

    directories = [unpack('<II', optional+112+8*n) for n in range(16)]
    exports = []
    export_name = None
    if directories[0][0]:
        exp = offset(directories[0][0])
        export_name = string(offset(unpack('<I', exp+12)[0]))
        names_count = unpack('<I', exp+24)[0]
        names = offset(unpack('<I', exp+32)[0])
        exports = [string(offset(unpack('<I', names+4*n)[0])) for n in range(names_count)]
    imports = []
    if directories[1][0]:
        pos = offset(directories[1][0])
        while True:
            descriptor = unpack('<IIIII', pos)
            if not any(descriptor):
                break
            imports.append(string(offset(descriptor[3])))
            pos += 20
    return {**binding(path), 'machine': hex(machine), 'sectionCount': count,
            'coffTimestamp': timestamp, 'characteristics': hex(flags),
            'linkerVersion': list(unpack('<BB', optional+2)),
            'exportDllName': export_name, 'exports': exports,
            'imports': imports, 'delayImportDirectory': list(directories[13]),
            'securityDirectory': list(directories[4]),
            'limit': 'Linker/CRT versions do not identify the exact source compiler/toolchain.'}


def main():
    root, sign_input, output = map(Path, sys.argv[1:])
    work = root / 'work'
    runtime = work / 'oos-formats-30/src-tauri/resources/kantoorruntime'
    msi = work / 'oos-formats-30/.local/kantoorruntime-cache/LibreOffice_26.8.2_Win_x86-64.msi'
    expected = 'ff4b911403b67ee9e6249f820f9782c44bb32c94fdaa45b0da53a8e419e5307a'
    assert digest(msi) == expected
    binaries = [pe_inventory(runtime / 'program' / name) for name in ['wps.dll', 'revenge.dll']]
    assert len(binaries[0]['exports']) == 3
    assert all('@WPSDocument@libwps@@' in name for name in binaries[0]['exports'])
    comparisons = []
    for candidate in [work / 'oos-spreadsheet-a1ac/.local/tools/libreoffice-files/SourceDir/LibreOffice/program/wps.dll',
                      work / 'oos-writer-44-45-51-9d3b/.local/tools/libreoffice/program/wps.dll']:
        if candidate.is_file():
            entry = binding(candidate)
            entry['sameAsInventoriedWps'] = entry['sha256'] == binaries[0]['sha256']
            assert entry['sameAsInventoriedWps']
            comparisons.append(entry)
    signs = json.loads(sign_input.read_text(encoding='utf-8-sig'))
    for entry in signs:
        assert digest(runtime / 'program' / entry['name']) == entry['sha256']
    table_file = sign_input.with_name('windows-existing-msi-file-table-20261130.json')
    table = json.loads(table_file.read_text(encoding='utf-8-sig'))
    assert {row['fileName'] for row in table} == {'wps.dll', 'revenge.dll'}
    for row in table:
        assert row['bytes'] == (runtime / 'program' / row['fileName']).stat().st_size
        assert row['version'] == '26.8.2.2'
    mac = work / 'oos-release-prep-2026-11-20-9635/.local/resume-2026-11-24/mac-preparer-45351696628'
    descriptor_file = mac / 'suite-descriptor/suite-support-descriptor.json'
    receipt_file = mac / 'parent-receipt/producer-receipt.json'
    descriptor = json.loads(descriptor_file.read_text(encoding='utf-8'))
    receipt = json.loads(receipt_file.read_text(encoding='utf-8'))
    assert descriptor['officialParentArtifact']['run'] == receipt['run']['id'] == 45195055147
    assert descriptor['producerWorkflow']['commit'] == receipt['run']['head_sha']
    own = work / 'oos-fix-381-wq2-vlookup-9d3b'
    plan = json.loads((own / 'docs/tests/issue381-20261130/runtime-integration-plan.json').read_text(encoding='utf-8'))
    proof = own / 'docs/tests/issue381-20261124/runtime-45404556426'
    build_path = proof / 'build-proof/build.json'
    build = json.loads(build_path.read_text(encoding='utf-8'))
    for relative, expected_hash in plan['retainedBindings'].items():
        assert digest(own / relative) == expected_hash
    linux_files = []
    for label, filename in [('packaged', 'packaged.so'), ('rebuilt-control', 'rebuilt-control.so'), ('patched', 'patched.so')]:
        path = own / '.local/issue381/actual-45404556426/raw/.local/issue381/build-proof' / filename
        entry = binding(path)
        assert entry['sha256'] == build['variants'][label]['sha256']
        entry.update(variant=label, originalArtifactMember='.local/issue381/build-proof/'+filename,
                     sourceSha256=build['variants'][label].get('sourceSha256'))
        linux_files.append(entry)
    review_path = work / 'oos-review-381-proof-20261130/.local/review-receipt.json'
    assert digest(review_path) == plan['independentReview']['receiptSha256']
    result = {
        'issue': 381, 'date': '2026-11-30',
        'scope': 'READ_ONLY_EXISTING_INPUTS_NOT_COMPONENT_OR_PLATFORM_ACCEPTANCE',
        'python': sys.version,
        'linuxReuseReceipt': {
            'state': 'REVIEWED_PRIVATE_COMPONENT_INPUT_ELIGIBLE_FOR_REUSE_NOT_PRODUCTION_PIN',
            'proofCommit': plan['linuxEvidence']['proofCommit'],
            'productPatchCommit': plan['productPatchCommit'],
            'run': 45404556426, 'job': 138481622164, 'attempt': 1,
            'qaCommit': plan['linuxEvidence']['qaCommit'],
            'frozenSource': '81d065aec275e0e74208f1a877446f4f9f8848d0',
            'officialArtifact': {'id': 14925097859, 'bytes': 29454092,
                                 'sha256': plan['linuxEvidence']['zipSha256']},
            'completeBuildRecord': binding(build_path),
            'retainedSourceBindings': plan['retainedBindings'],
            'upstream': plan['upstream'], 'compiler': build['compiler'],
            'configure': build['configure'], 'patchesInOrder': build['patches'],
            'originalParentRuntime': build['parentRuntime'],
            'canonicalRuntime': build['canonicalRuntime'],
            'librevengeRuntimeSha256': build['librevengeSha256'],
            'libraries': linux_files,
            'abiContract': {'policySha256': plan['retainedBindings']['qa/issue381/abi-symbol-policy.json'],
                            'completeDynamicSymbolsVersionsAndLddRecord': binding(build_path),
                            'versionRequirements': plan['linuxEvidence']['libraryVersions'],
                            'scope': 'Existing bounded ABI/loader result only; not a full ABI proof.'},
            'proofBindings': [binding(proof / name) for name in ['proof.json', 'original-run-request.json',
                               'request-verification.json', 'independent-audit.json', 'official-artifact.json']],
            'independentReview': binding(review_path),
            'notProductionInputs': ['QA observer executable', 'six private runtime font UUIDs',
                                    'private fontconfig caches', 'DERIVED-prefix metadata'],
            'remaining': ['Official component packaging/identity and source-offer integration',
                          'Frozen new application/component/package binding',
                          'Actual native IPC/full app quit/fresh PID and supported browser acceptance']},
        'windows': {'originalMsi': binding(msi), 'matchesPinnedSourceArchive': True,
                    'runtimeReceipt': binding(runtime / 'meta/receipt.json'),
                    'selectedPE': binaries, 'independentCacheComparisons': comparisons,
                    'signatureObservationFile': binding(sign_input), 'signInputs': signs,
                    'readOnlyMsiFileTableObservation': binding(table_file), 'msiFileRows': table,
                    'limits': ['Existing MSI plus receipt and matching extracted caches; no fresh MSI member extraction performed.',
                               'Actual compiler flags, import libraries and original source-build witness are absent.',
                               'Local signature status is a host trust observation, not a new installer or production acceptance.']},
        'mac': {'retainedDescriptor': binding(descriptor_file), 'retainedProducerReceipt': binding(receipt_file),
                'source': descriptor['source'], 'producerWorkflow': descriptor['producerWorkflow'],
                'parentArtifact': descriptor['officialParentArtifact'], 'suitePackage': descriptor['suitePackage'],
                'limits': ['Retained transfer/source receipts only; no current libwps Mach-O bytes or original LibreOffice DMG cached in the inspected workspace.',
                           'Older 2026.46.2 application DMGs are outside the qualified 26.8.2.2 input chain and were not used.',
                           'No compiler, SDK, dylib install-name/dependency/exports or component signature qualification yet.']},
        'remainingArchitectures': {'win32-arm64': 'OPEN', 'linux-arm64': 'OPEN', 'darwin-x64': 'OPEN'},
        'actions': {'downloads': 0, 'builds': 0, 'componentExecutions': 0, 'appStarts': 0,
                    'signing': 0, 'manifestWrites': 0, 'ciDispatches': 0}}
    output.write_text(json.dumps(result, indent=2, ensure_ascii=False)+'\n', encoding='utf-8')
    print(json.dumps({'status': 'INVENTORIED_WITH_EXPLICIT_GAPS', 'output': str(output),
                      'windowsExports': [len(x['exports']) for x in binaries],
                      'matchingExtractedCaches': len(comparisons)}, indent=2))


if __name__ == '__main__':
    main()
