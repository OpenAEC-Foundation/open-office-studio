"""Reviewable, opt-in metadata hook; no tool invocation or ABI acceptance."""
import hashlib
import struct

from export_contract import require

DEBUG_SHA = 'af556089b2cfc586e1d2befcee0f8d215feaf9b549b4680dc54ffb013f62df91'
DISCLOSURE = {
    'profile': 'issue381-msvc1444-three-descriptor-debug-v1',
    'originalDllSha256': '1dde32bfcba3223295a71e337b86d649dfd2fb30e7a917cbb400e8314e973b83',
    'libToolSha256': 'fde148a275981855689c45f932dda56b10dc9289a0290826a0fb93478da34929',
    'linkToolSha256': 'a364af801a8539e4324d9489313dbf001d959128451fc99a27b24676bbac058f',
    'sourceWitnessLibrarySha256': 'cb5e37d7e95b696a3fd65e2873071425d036b0c29a430fd47ceaefe9a1530f7c',
    'debugBytesEach': 65,
    'debugFlags': '0x42100040',
    'debugSha256': DEBUG_SHA,
}
ROLES = {
    '__IMPORT_DESCRIPTOR_revenge': {'.debug$S','.idata$2','.idata$6'},
    '__NULL_IMPORT_DESCRIPTOR': {'.debug$S','.idata$3'},
    '\x7frevenge_NULL_THUNK_DATA': {'.debug$S','.idata$5','.idata$4'},
}


def validate_disclosure(disclosure):
    require(type(disclosure) is dict and disclosure == DISCLOSURE
            and all(type(disclosure[key]) is type(value) for key, value in DISCLOSURE.items()),
            'Exact frozen descriptor metadata disclosure and pinned LIB/link required')


def describe_descriptors(data):
    require(data[:8] == b'!<arch>\n','Archive signature')
    result, pos = [], 8
    while pos < len(data):
        require(pos+60 <= len(data) and data[pos+58:pos+60] == b'`\n','Archive bounds')
        name=data[pos:pos+16].decode('ascii').strip();size=int(data[pos+48:pos+58])
        body=data[pos+60:pos+60+size];require(len(body)==size,'Member bounds')
        if name not in {'/','//'} and body[:4] != b'\0\0\xff\xff':
            require(len(body)>=20,'COFF header')
            machine,count,_,ptr,total,optional,_=struct.unpack_from('<HHIIIHH',body)
            require(machine==0x8664 and optional==0 and 0<count<=8,'Descriptor header')
            require(20+count*40<=len(body) and ptr+total*18+4<=len(body),'COFF tables')
            strings=body[ptr+total*18:];length=struct.unpack_from('<I',strings)[0]
            require(4<=length<=len(strings),'String table')
            symbols={};i=0
            while i<total:
                entry=body[ptr+i*18:ptr+(i+1)*18]
                if entry[:4]==b'\0'*4:
                    offset=struct.unpack_from('<I',entry,4)[0];require(4<=offset<length,'String offset')
                    end=strings.find(b'\0',offset);require(offset<=end<length,'Symbol terminator')
                    symbol=strings[offset:end].decode('ascii')
                else:symbol=entry[:8].rstrip(b'\0').decode('ascii')
                symbols[i]={'name':symbol,'section':struct.unpack_from('<h',entry,12)[0],
                            'storageClass':entry[16],'aux':entry[17]}
                i+=1+entry[17]
            require(i==total,'Auxiliary symbol bounds')
            sections=[]
            for n in range(count):
                header=body[20+n*40:60+n*40]
                label=header[:8].rstrip(b'\0').decode('ascii')
                raw_size,raw,reloc,lines,nreloc,nlines,flags=struct.unpack_from('<IIIIHHI',header,16)
                require(raw+raw_size<=len(body) and reloc+nreloc*10<=len(body),'Section/relocation bounds')
                references=[]
                for r in range(nreloc):
                    _,target,_=struct.unpack_from('<IIH',body,reloc+r*10)
                    require(target in symbols,'Relocation to unknown/auxiliary symbol')
                    references.append(symbols[target]['section'])
                sections.append({'name':label,'index':n+1,'rawStart':raw,'rawEnd':raw+raw_size,
                                 'bytes':raw_size,'sha256':hashlib.sha256(body[raw:raw+raw_size]).hexdigest(),
                                 'flags':flags,'relocationPointer':reloc,'linePointer':lines,
                                 'relocations':nreloc,'lines':nlines,'referencedSections':references})
            result.append({'memberOffset':pos,'machine':machine,'headerEnd':20+count*40,
                           'symbolTableStart':ptr,'sections':sections,'symbols':list(symbols.values())})
        pos+=60+size+(size&1)
    require(pos==len(data),'Archive end')
    return result


def check_proposed_envelope(descriptors):
    require(len(descriptors)==3,'Exactly three descriptor objects only')
    seen=set()
    for descriptor in descriptors:
        require(descriptor['machine']==0x8664,'Descriptor machine')
        sections=descriptor['sections'];symbols=descriptor['symbols']
        public={s['name'] for s in symbols if s['storageClass']==2 and s['section']>0}
        require(all(s['storageClass']!=2 or s['name'] in ROLES for s in symbols),'Only declared descriptor public references')
        require(len(public)==1 and next(iter(public)) in ROLES,'Descriptor public role')
        role=next(iter(public));require(role not in seen,'Duplicate descriptor role');seen.add(role)
        require({s['name'] for s in sections}==ROLES[role] and len(sections)==len(ROLES[role]),'Exact descriptor section set')
        debug=[s for s in sections if s['name']=='.debug$S'];require(len(debug)==1,'One debug section per descriptor')
        debug=debug[0]
        require(debug['bytes']==65 and debug['flags']==0x42100040 and debug['sha256']==DEBUG_SHA,'Exact pinned debug metadata')
        require(not debug['flags'] & (0x20|0x20000000|0x80000000),'No code/execute/write flags')
        require(debug['relocationPointer']==0 and debug['linePointer']==0 and debug['relocations']==0 and debug['lines']==0,'No debug relocation/line entries')
        require(descriptor['headerEnd']<=debug['rawStart']<debug['rawEnd']<=descriptor['symbolTableStart'],'Debug outside headers/symbol table')
        require(debug['rawEnd']-debug['rawStart']==65,'Exact debug raw span')
        require(all(s['section']!=debug['index'] for s in symbols),'No public/static symbol addresses debug section')
        require(all(s['name']!='.debug$S' for s in symbols),'No direct/undefined debug symbol target')
        for section in sections:
            require(not section['flags'] & (0x20|0x20000000),'No implementation code in descriptors')
            require(debug['index'] not in section['referencedSections'],'No relocation from any descriptor section into debug')
            if section is not debug and section['bytes']:
                require(section['rawEnd']<=debug['rawStart'] or section['rawStart']>=debug['rawEnd'],'Debug/data raw overlap')
    require(seen==set(ROLES),'All three exact roles')
    return {'status':'BOUNDED_DESCRIPTOR_METADATA_ONLY_NOT_LIBRARY_ADMISSION',
            'descriptorCount':3,'debugBytesEach':65}
