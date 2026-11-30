"""Fake C ABI tests ONLY. No macOS availability or native metadata PASS."""
import ctypes as C
import errno
from contextlib import contextmanager
from types import SimpleNamespace
from unittest.mock import patch
import unittest
import darwin_xattr as d

class Function:
    def __init__(self,fn):self.fn=fn;self.calls=[]
    def __call__(self,*args):self.calls.append(args);return self.fn(*args)

class FakeLibrary:
    def __init__(self,names=b'com.apple.quarantine\0',value=b'own synthetic metadata'):
        self.names=names;self.value=value;self.name_queue=[]
        self.listxattr=Function(self.list);self.getxattr=Function(self.get)
    @staticmethod
    def copy(raw,buffer,size):
        if buffer is None:return len(raw)
        if len(raw)>size:C.set_errno(errno.ERANGE);return -1
        C.memmove(buffer,raw,len(raw));return len(raw)
    def list(self,path,buffer,size,options):
        raw=self.name_queue.pop(0) if self.name_queue else self.names
        return self.copy(raw,buffer,size)
    def get(self,path,name,buffer,size,position,options):return self.copy(self.value,buffer,size)

@contextmanager
def fake_reader(lib):
    # The platform and native-library loader are explicitly synthetic here.
    # This cannot be presented as evidence that the API exists on a real Mac.
    with patch.object(d.sys,'platform','darwin'),patch.object(d.platform,'machine',return_value='arm64'),patch.object(d.C,'CDLL',return_value=lib):
        yield d.DarwinXattrReader()

class DarwinABI(unittest.TestCase):
    def test_fake_present_empty_value_is_distinct_from_absence(self):
        lib=FakeLibrary(value=b'')
        with fake_reader(lib) as reader:
            self.assertEqual(reader.read_quarantine('/own/file'),b'')
            self.assertEqual(reader.value_reads,1)
    def test_fake_positive_darwin_width_signatures_and_nofollow(self):
        lib=FakeLibrary()
        with fake_reader(lib) as reader:self.assertEqual(reader.read_quarantine('/own/file'),lib.value)
        self.assertEqual(lib.listxattr.argtypes,[C.c_char_p,C.c_void_p,C.c_size_t,C.c_int])
        self.assertEqual(lib.getxattr.argtypes,[C.c_char_p,C.c_char_p,C.c_void_p,C.c_size_t,C.c_uint32,C.c_int])
        self.assertEqual(lib.listxattr.restype,C.c_ssize_t);self.assertEqual(lib.getxattr.restype,C.c_ssize_t)
        self.assertTrue(all(len(args)==4 and args[-1]==1 for args in lib.listxattr.calls))
        self.assertTrue(all(len(args)==6 and args[-2:]==(0,1) and args[1]==b'com.apple.quarantine' for args in lib.getxattr.calls))
    def test_fake_empty_accessible_name_list_is_not_a_get_value_pass(self):
        lib=FakeLibrary(names=b'')
        with fake_reader(lib) as reader:record=reader.preflight('/own/file')
        self.assertFalse(record['positiveValueReadObserved']);self.assertFalse(record['ownFileQuarantinePresentInAccessibleNames'])
        self.assertEqual(record['nameListReadsObserved'],2);self.assertEqual(lib.getxattr.calls,[])
        self.assertFalse(record['attributesWritten'])
    def test_unsupported_platform_stops_before_library_load(self):
        with patch.object(d.sys,'platform','linux'),patch.object(d.C,'CDLL') as loader:
            with self.assertRaises(ValueError):d.DarwinXattrReader()
            loader.assert_not_called()
    def test_missing_abi_or_incorrect_width_has_no_fallback(self):
        with self.assertRaises(ValueError),fake_reader(SimpleNamespace(listxattr=Function(lambda *a:0))):pass
        with patch.object(d.sys,'platform','darwin'),patch.object(d.platform,'machine',return_value='arm64'),patch.object(d.C,'sizeof',return_value=4),patch.object(d.C,'CDLL') as loader:
            with self.assertRaises(ValueError):d.DarwinXattrReader()
            loader.assert_not_called()
    def test_invalid_native_result_bounds_and_path_are_rejected(self):
        for result in [None,True,d.MAX_BYTES+1]:
            lib=FakeLibrary();lib.listxattr=Function(lambda *a:result)
            with self.subTest(result=result),fake_reader(lib) as reader,self.assertRaises(ValueError):reader.names('/own/file')
        lib=FakeLibrary()
        with fake_reader(lib) as reader:
            with self.assertRaises(ValueError):reader.names('invalid\0path')
        self.assertEqual(lib.listxattr.calls,[])
    def test_malformed_duplicate_oversized_or_non_utf8_names_block(self):
        for raw in [b'not-terminated',b'\0',b'a\0a\0',b'x'*128+b'\0',b'\xff\0']:
            lib=FakeLibrary(names=raw)
            with self.subTest(raw=raw),fake_reader(lib) as reader,self.assertRaises((ValueError,UnicodeDecodeError)):reader.read_quarantine('/own/file')
    def test_size_or_name_race_blocks_without_retry(self):
        lib=FakeLibrary();lib.name_queue=[b'a\0',b'longer\0']
        with fake_reader(lib) as reader,self.assertRaises(OSError):reader.names('/own/file')
        lib=FakeLibrary();lib.name_queue=[b'a\0',b'a\0',b'b\0',b'b\0']
        with fake_reader(lib) as reader,self.assertRaises(ValueError):reader.read_quarantine('/own/file')
        lib=FakeLibrary();lib.name_queue=[b'longer\0',b'a\0']
        with fake_reader(lib) as reader,self.assertRaises(ValueError):reader.names('/own/file')
    def test_every_native_read_error_including_disappearance_remains_failure(self):
        for error in [errno.EACCES,errno.ERANGE,93,0]:
            def failure(*args):C.set_errno(error);return -1
            lib=FakeLibrary();lib.getxattr=Function(failure)
            with self.subTest(error=error),fake_reader(lib) as reader,self.assertRaises(OSError):reader.read_quarantine('/own/file')

if __name__=='__main__':unittest.main()
