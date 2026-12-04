import copy,types,unittest
from driver_tool import verify_records,identity
class DriverTests(unittest.TestCase):
    def setUp(self):self.install=b'Installed package `tauri-driver v2.1.0` (executable `tauri-driver`)\n';self.list=b'tauri-driver v2.1.0:\n    tauri-driver\n';self.r={'path':'/own/bin/tauri-driver','resolved':'/own/bin/tauri-driver','which':'/own/bin/tauri-driver','expected':'/own/bin/tauri-driver','binEntries':['tauri-driver'],'regular':True,'symlink':False,'uid':1001,'runnerUID':1001,'mode':0o755,'stable':True,'bytes':100,'sha256':'a'*64,'elfAMD64':True}
    def test_exact_pinned_ownroot_qualification(self):self.assertEqual(verify_records(self.install,self.list,self.r)['version'],'2.1.0')
    def test_wrong_version_extra_package_missing_or_failed_install_refused(self):
        for install,listing in [(self.install.replace(b'2.1.0',b'2.0.0'),self.list),(self.install,self.list.replace(b'2.1.0',b'2.2.0')),(self.install,self.list+b'other v1.0.0:\n    other\n'),(b'Error: --version unused',self.list),(self.install+self.install,self.list)]:
            with self.assertRaises(AssertionError):verify_records(install,listing,self.r)
    def test_wrong_path_symlink_unowned_modified_or_invalid_binary_refused(self):
        for key,value in [('which','/usr/bin/tauri-driver'),('resolved','/other'),('binEntries',['other','tauri-driver']),('uid',0),('mode',0o777),('stable',False),('symlink',True),('elfAMD64',False),('sha256','unknown')]:
            r=copy.deepcopy(self.r);r[key]=value
            with self.subTest(key=key),self.assertRaises(AssertionError):verify_records(self.install,self.list,r)
    def test_own_read_atime_is_not_a_content_identity_field_but_mtime_is(self):
        a=types.SimpleNamespace(**{k:1 for k in ['st_dev','st_ino','st_mode','st_uid','st_gid','st_size','st_mtime_ns','st_ctime_ns','st_atime_ns']});b=copy.deepcopy(a);b.st_atime_ns=2;self.assertEqual(identity(a),identity(b));b.st_mtime_ns=2;self.assertNotEqual(identity(a),identity(b))
if __name__=='__main__':unittest.main()
