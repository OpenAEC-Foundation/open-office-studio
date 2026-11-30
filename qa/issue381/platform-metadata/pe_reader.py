# Static reader reused from retained f96e66 inventory; never loads PE.
import hashlib
import struct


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
