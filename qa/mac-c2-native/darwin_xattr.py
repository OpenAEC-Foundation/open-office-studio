"""Read-only Darwin xattr ABI. No set/remove symbols, grants or app attachment.

Apple listxattr(2)/getxattr(2), sys/xattr.h: 4/6 arguments, NOFOLLOW=1.
No API is loaded at import time; synthetic tests mock the library explicitly.
"""
import ctypes as C
import errno,os,platform,sys
from contract import require,sha

MAX_BYTES=65536
NOFOLLOW=0x0001
QUARANTINE='com.apple.quarantine'
LIBRARY='/usr/lib/libSystem.B.dylib'

class DarwinXattrReader:
    def __init__(self):
        require(sys.platform=='darwin' and platform.machine()=='arm64','Darwin ARM64 metadata reader only; no fallback')
        require(C.sizeof(C.c_void_p)==C.sizeof(C.c_ssize_t)==8,'Unsupported Darwin ABI width')
        lib=C.CDLL(LIBRARY,mode=C.RTLD_LOCAL,use_errno=True)
        try:self.list_call=lib.listxattr;self.get_call=lib.getxattr
        except AttributeError as error:raise ValueError('Darwin read-only xattr symbols unavailable') from error
        require(callable(self.list_call) and callable(self.get_call),'Invalid Darwin xattr ABI symbols')
        self.list_call.argtypes=[C.c_char_p,C.c_void_p,C.c_size_t,C.c_int]
        self.get_call.argtypes=[C.c_char_p,C.c_char_p,C.c_void_p,C.c_size_t,C.c_uint32,C.c_int]
        self.list_call.restype=self.get_call.restype=C.c_ssize_t
        self.library=lib;self.list_reads=0;self.value_reads=0

    @staticmethod
    def path_bytes(path):
        raw=os.fsencode(path);require(bool(raw) and b'\0' not in raw,'Invalid metadata path')
        return raw

    def read_raw(self,path,*,value=False):
        encoded=self.path_bytes(path)
        def call(buffer,size):
            C.set_errno(0)
            n=self.get_call(encoded,QUARANTINE.encode(),buffer,size,0,NOFOLLOW) if value else self.list_call(encoded,buffer,size,NOFOLLOW)
            require(type(n) is int,'Invalid native ssize_t result')
            if n<0:
                error=C.get_errno();raise OSError(error or errno.EIO,'Darwin read-only xattr call failed',os.fsdecode(encoded))
            require(n<=MAX_BYTES,'Native xattr result exceeds bounded buffer')
            return n
        size=call(None,0)
        if size==0:return b''
        buffer=C.create_string_buffer(size);actual=call(buffer,size)
        require(actual==size,'Metadata changed size during read; no retry or partial result')
        return bytes(buffer.raw[:actual])

    def names(self,path):
        raw=self.read_raw(path);self.list_reads+=1
        if not raw:return ()
        require(raw.endswith(b'\0'),'Incomplete native attribute-name list')
        names=raw[:-1].split(b'\0')
        require(all(0<len(name)<=127 for name in names) and len(names)==len(set(names)),'Invalid/ambiguous native attribute names')
        return tuple(sorted(name.decode('utf-8','strict') for name in names))

    def read_quarantine(self,path):
        before=self.names(path)
        value=None
        if QUARANTINE in before:
            value=self.read_raw(path,value=True);self.value_reads+=1
        after=self.names(path)
        require(before==after,'Native attribute names changed during read; state is ambiguous')
        return value

    def preflight(self,own_existing_file):
        value=self.read_quarantine(own_existing_file)
        return {'reader':'Darwin listxattr/getxattr read-only ABI','library':LIBRARY,
          'platform':sys.platform,'machine':platform.machine(),'options':NOFOLLOW,
          'getxattrPosition':0,'bufferLimit':MAX_BYTES,'nameListReadsObserved':self.list_reads,
          'getxattrSymbolResolved':True,'positiveValueReadObserved':self.value_reads>0,
          'ownFileQuarantinePresentInAccessibleNames':value is not None,
          'ownValueBytes':len(value) if value is not None else None,
          'ownValueSha256':sha(value) if value is not None else None,
          'attributesWritten':False,'appStarted':False,
          'limits':['No positive native get-value PASS when no quarantine attribute is listed.',
                    'Any errno, unavailable symbol, malformed name, size/name race or unreadable state blocks; no absence fallback.',
                    'This reads the accessible named quarantine state, not universal OS grants or app functionality.']}
