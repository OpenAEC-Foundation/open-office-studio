"""Static PE / short-import COFF checks. Never loads a DLL or invokes a tool."""
import hashlib
import struct


def require(condition, message):
    if not condition:
        raise ValueError(message)


def exports(data):
    def read(fmt, pos):
        require(0 <= pos <= len(data)-struct.calcsize(fmt), 'PE bounds')
        return struct.unpack_from(fmt, data, pos)

    def string(pos):
        require(0 <= pos < len(data), 'PE string bounds')
        end = data.find(b'\0', pos)
        require(end >= pos, 'PE string termination')
        return data[pos:end].decode('ascii')

    require(data[:2] == b'MZ', 'MZ')
    pe = read('<I', 0x3c)[0]
    require(data[pe:pe+4] == b'PE\0\0', 'PE signature')
    machine, count, _, _, _, size, flags = read('<HHIIIHH', pe+4)
    require(machine == 0x8664 and flags & 0x2000, 'Expected x64 DLL')
    optional = pe+24
    require(size >= 240 and read('<H', optional)[0] == 0x20b, 'PE32+')
    sections = []
    for n in range(count):
        pos = optional+size+40*n
        vs, va, rs, raw = read('<IIII', pos+8)
        characteristic = read('<I', pos+36)[0]
        require(raw+rs <= len(data), 'section bounds')
        sections.append((va, vs, raw, rs, characteristic))

    def locate(rva, length=1):
        candidates = [(raw+rva-va, flag) for va, vs, raw, rs, flag in sections
                      if va <= rva and rva+length <= va+rs]
        require(len(candidates) == 1, 'Unmapped/ambiguous export RVA')
        return candidates[0]

    directory, directory_size = read('<II', optional+112)
    pos, _ = locate(directory, 40)
    name, base, functions, names, eat, ent, eot = read('<IIIIIII', pos+12)
    require(0 < functions <= 4096 and functions == names, 'Unqualified ordinal-only/hole/empty exports')
    eat = locate(eat, functions*4)[0]
    ent = locate(ent, names*4)[0]
    eot = locate(eot, names*2)[0]
    result = []
    for n in range(names):
        symbol = string(locate(read('<I', ent+4*n)[0])[0])
        require(symbol and all(33 <= ord(c) <= 126 and c not in '";=\\' for c in symbol), 'Unsafe symbol')
        index = read('<H', eot+2*n)[0]
        require(index < functions, 'Invalid ordinal index')
        rva = read('<I', eat+4*index)[0]
        require(rva and not directory <= rva < directory+directory_size, 'Forwarded/null export not qualified')
        _, section_flags = locate(rva)
        kind = 'code' if section_flags & 0x20000000 else 'data'
        require(section_flags & 0x40000000, 'Unreadable export section')
        result.append({'name': symbol, 'ordinal': base+index, 'rva': rva, 'kind': kind,
                       'sectionFlags': hex(section_flags)})
    require(len({x['name'] for x in result}) == names, 'Duplicate export name')
    require(len({x['ordinal'] for x in result}) == names, 'Duplicate ordinal alias')
    require(all(1 <= x['ordinal'] <= 65535 for x in result), 'Ordinal range')
    return {'machine': machine, 'dll': string(locate(name)[0]),
            'sha256': hashlib.sha256(data).hexdigest(), 'exports': sorted(result, key=lambda x: x['ordinal'])}


def validate_table(actual, expected):
    require(actual == expected, 'Original DLL/export/machine/ordinal/data contract changed')


def definition(table):
    require(table['machine'] == 0x8664 and table['dll'] == 'revenge.dll', 'Unqualified target')
    records = table['exports']
    require(len({x['name'] for x in records}) == len(records) and len({x['ordinal'] for x in records}) == len(records), 'Duplicate export')
    require(all(x['name'] and all(33 <= ord(c) <= 126 and c not in '";=\\' for c in x['name'])
                and type(x['ordinal']) is int and 1 <= x['ordinal'] <= 65535
                and x['kind'] in {'code','data'} for x in records), 'Unsafe export definition')
    # Provenance ordinals/RVAs stay in the unchanged source table, not in this
    # derived named-only DEF. No quote bytes, @ordinal fields, aliases or NONAME.
    return 'LIBRARY revenge.dll\nEXPORTS\n'+''.join(
        f'  {x["name"]}'+(' DATA' if x['kind'] == 'data' else '')+'\n'
        for x in table['exports'])


def validate_import_records(records, table):
    expected = {x['name']: x for x in table['exports']}
    require(len(records) == len(expected), 'Import count')
    require({x['name'] for x in records} == set(expected), 'Missing/extra import name')
    for record in records:
        source = expected[record['name']]
        require(record['machine'] == 0x8664 and record['dll'] == 'revenge.dll', 'Import machine/DLL')
        require(record['nameType'] == 1, 'Import must preserve the complete named export')
        require(record['kind'] == source['kind'], 'Function/data import mismatch')
        # For named import objects this union field is a hint, not the published ordinal.
        require(0 <= record['hint'] <= 65535, 'Import hint bounds')


def validate_archive(data, table, *, descriptor_metadata=None):
    require(data.startswith(b'!<arch>\n'), 'COFF archive signature')
    metadata_report = None
    if descriptor_metadata is not None:
        # An explicit frozen request opts into exactly one pinned tool profile.
        # Check all three complete descriptor objects before admitting .debug$S;
        # the ordinary import/name/data/index checks below remain mandatory.
        from descriptor_debug_proposal import validate_disclosure, describe_descriptors, check_proposed_envelope
        validate_disclosure(descriptor_metadata)
        require(table['sha256'] == descriptor_metadata['originalDllSha256']
                and len(table['exports']) == 190, 'Metadata profile original PE/count')
        metadata_report = check_proposed_envelope(describe_descriptors(data))
    pos, records, indices, member_offsets, member_symbols = 8, [], [], set(), {}
    scaffold = {'__IMPORT_DESCRIPTOR_revenge', '__NULL_IMPORT_DESCRIPTOR', '\x7frevenge_NULL_THUNK_DATA'}
    descriptor_symbols = set()
    while pos < len(data):
        member_offsets.add(pos)
        require(pos+60 <= len(data) and data[pos+58:pos+60] == b'`\n', 'Archive header')
        name = data[pos:pos+16].decode('ascii').strip()
        size = int(data[pos+48:pos+58].decode('ascii').strip())
        start, end = pos+60, pos+60+size
        require(end <= len(data), 'Archive member bounds')
        body = data[start:end]
        provided = set()
        if name == '/':
            indices.append(body)
        elif name != '//':
            require(len(body) >= 20, 'COFF object bounds')
            if body[:4] == b'\0\0\xff\xff':
                _, _, version, machine, _, length, hint, info = struct.unpack_from('<HHHHIIHH', body)
                require(version == 0 and 20+length == len(body) and info >> 5 == 0, 'Short import header')
                strings = body[20:].split(b'\0')
                require(len(strings) == 3 and strings[-1] == b'', 'Import strings/export-as not qualified')
                kind = {0:'code', 1:'data'}.get(info & 3)
                require(kind is not None, 'Unknown/constant import type')
                records.append({'name': strings[0].decode('ascii'), 'dll': strings[1].decode('ascii'),
                                'machine': machine, 'kind': kind, 'nameType': (info >> 2) & 7, 'hint': hint})
                provided = {records[-1]['name'], '__imp_'+records[-1]['name']}
            else:
                machine, count, _, ptr, symbols, optional, _ = struct.unpack_from('<HHIIIHH', body)
                require(machine == 0x8664 and optional == 0 and 0 < count <= 8, 'Descriptor COFF header')
                require(20+count*40 <= len(body) and ptr+symbols*18+4 <= len(body), 'Descriptor bounds')
                for n in range(count):
                    section = body[20+n*40:60+n*40]
                    label = section[:8].rstrip(b'\0').decode('ascii')
                    require(label in {'.idata$2','.idata$3','.idata$4','.idata$5','.idata$6','.idata$7'}
                            or (metadata_report is not None and label == '.debug$S'), 'Unexpected implementation section')
                    require(not struct.unpack_from('<I', section,36)[0] & 0x20, 'Code in descriptor object')
                strings = body[ptr+symbols*18:]
                require(struct.unpack_from('<I', strings)[0] <= len(strings), 'COFF string table')
                n = 0
                while n < symbols:
                    entry = body[ptr+18*n:ptr+18*(n+1)]
                    symbol = entry[:8].rstrip(b'\0').decode('ascii') if entry[:4] != b'\0'*4 else strings[struct.unpack_from('<I',entry,4)[0]:].split(b'\0',1)[0].decode('ascii')
                    if entry[16] == 2:
                        require(symbol in scaffold, 'Unknown descriptor public symbol')
                        if struct.unpack_from('<h',entry,12)[0] > 0:
                            descriptor_symbols.add(symbol)
                            provided.add(symbol)
                    n += 1+entry[17]
                require(n == symbols, 'COFF auxiliary symbols')
        member_symbols[pos] = provided
        pos = end+(size & 1)
    require(pos == len(data) and len(indices) == 2 and descriptor_symbols == scaffold, 'Archive linker/descriptor contract')
    validate_import_records(records, table)
    # Validate both global name indices; no hidden extra public symbols.
    first = indices[0]; count = struct.unpack_from('>I',first)[0]
    require(4+4*count <= len(first), 'First linker index')
    offsets = struct.unpack_from('>'+str(count)+'I',first,4)
    require(set(offsets) <= member_offsets, 'First linker member offsets')
    names1 = first[4+4*count:].split(b'\0'); require(names1[-1] == b'', 'First names termination')
    names1 = [x.decode('ascii') for x in names1[:-1]]
    require(len(names1) == count, 'First names count')
    require(len(set(names1)) == count and all(name in member_symbols[offset] for name,offset in zip(names1,offsets)), 'First symbol/member mapping')
    second = indices[1]; members = struct.unpack_from('<I',second)[0]
    require(4+members*4+4 <= len(second), 'Second linker index')
    offsets2 = struct.unpack_from('<'+str(members)+'I',second,4)
    require(set(offsets2) <= member_offsets, 'Second linker offsets')
    count2 = struct.unpack_from('<I',second,4+members*4)[0]; start2 = 8+members*4
    require(start2+count2*2 <= len(second), 'Second symbol index')
    mapping = struct.unpack_from('<'+str(count2)+'H',second,start2)
    require(all(1 <= x <= members for x in mapping), 'Second member indices')
    names2 = second[start2+count2*2:].split(b'\0'); require(names2[-1] == b'', 'Second names termination')
    names2 = [x.decode('ascii') for x in names2[:-1]]
    require(len(names2) == count2 and len(set(names2)) == count2, 'Second names count/uniqueness')
    require(all(name in member_symbols[offsets2[index-1]] for name,index in zip(names2,mapping)), 'Second symbol/member mapping')
    expected = {x['name'] for x in table['exports']}
    required = {'__imp_'+x for x in expected} | {x['name'] for x in table['exports'] if x['kind']=='code'} | scaffold
    allowed = expected | {'__imp_'+x for x in expected} | scaffold
    require(len(names2) == count2 and set(names1) == set(names2), 'Linker index name disagreement')
    require(required <= set(names1) <= allowed, 'Missing/unknown library symbol')
    result = {'imports':len(records),'machine':'x64','namedImportsOnly':True,'implementationRebuilt':False}
    if metadata_report is not None:
        result['descriptorMetadata'] = metadata_report
    return result
