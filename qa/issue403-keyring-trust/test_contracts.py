import copy,hashlib,pathlib,stat,unittest
from qualify_public import qualify
from trust import POLICY,POLICY_BYTES,EMPTY,opt_in,qualify_source,qualify_private_copy
HERE=pathlib.Path(__file__).parent
def record(path=POLICY['sourcePath'],uid=0,gid=0,mode=0o100777):
    s={'device':1,'inode':100,'mode':mode,'uid':uid,'gid':gid,'size':7399,'mtimeNs':1000,'ctimeNs':1001}
    return {'path':path,'realpathBefore':path,'realpathAfter':path,'lstatBefore':copy.deepcopy(s),'fdBefore':copy.deepcopy(s),'fdAfter':copy.deepcopy(s),'lstatAfter':copy.deepcopy(s)}
class Contracts(unittest.TestCase):
    def setUp(self):
        raw=HERE/'official-ubuntu';self.page=(raw/'publication.html').read_bytes();self.deb=(raw/'ubuntu-keyring_2021.03.26_all.deb').read_bytes();self.key=(raw/'ubuntu-archive-keyring.gpg').read_bytes();self.r={'keyringTrust':{'approved':True,'mode':POLICY['name'],'policySha256':hashlib.sha256(POLICY_BYTES).hexdigest()}};self.pkg={'status':'ubuntu-keyring installed 2021.03.26 all\n','verifyExit':0,'verifyStdoutSha256':EMPTY,'verifyStderrSha256':EMPTY,'search':'ubuntu-keyring: /usr/share/keyrings/ubuntu-archive-keyring.gpg\n'}
    def test_exact_primary_publication_and_package_yield_actual_stock_bytes(self):self.assertEqual(qualify(self.page,self.deb),self.key);self.assertEqual(len(self.key),7399)
    def test_changed_publication_or_deb_refused_without_execution(self):
        for page,deb in [(self.page+b'X',self.deb),(self.page,self.deb[:-1]+bytes([self.deb[-1]^1]))]:
            with self.assertRaises(AssertionError):qualify(page,deb)
    def test_optin_never_implicit_or_generic(self):
        self.assertFalse(opt_in({}));self.assertFalse(opt_in({'keyringTrust':None}))
        for field,value in [('approved',False),('approved',1),('approved',0),('approved','true'),('approved',None),('mode','allow-world-writable'),('policySha256','other')]:
            r=copy.deepcopy(self.r);r['keyringTrust'][field]=value
            with self.assertRaises(AssertionError):opt_in(r)
    def test_exact_authenticated_0777_or_0644_source_only(self):
        for mode in [0o100777,0o100644]:self.assertFalse(qualify_source(self.r,record(mode=mode),self.key,self.pkg)['consumerAuthorization'])
    def test_other_modes_are_not_wildcard_accepted(self):
        for mode in [0o100666,0o100755,0o100664,0o100600]:
            with self.assertRaises(AssertionError):qualify_source(self.r,record(mode=mode),self.key,self.pkg)
    def test_nonregular_or_symlink_refused(self):
        for mode in [stat.S_IFLNK|0o777,stat.S_IFDIR|0o777]:
            with self.assertRaises(AssertionError):qualify_source(self.r,record(mode=mode),self.key,self.pkg)
    def test_source_root_owner_and_group_are_still_required(self):
        for uid,gid in [(1001,0),(0,1001)]:
            with self.assertRaises(AssertionError):qualify_source(self.r,record(uid=uid,gid=gid),self.key,self.pkg)
    def test_changed_FD_path_or_timestamp_refused_even_for_correct_bytes(self):
        for field in ['lstatBefore','fdBefore','fdAfter','lstatAfter']:
            r=record();r[field]['inode']=101
            with self.assertRaises(AssertionError):qualify_source(self.r,r,self.key,self.pkg)
        r=record();r['realpathAfter']='/tmp/other'
        with self.assertRaises(AssertionError):qualify_source(self.r,r,self.key,self.pkg)
    def test_extra_missing_or_changed_key_bytes_refused(self):
        for raw in [self.key+b'X',self.key[:-1],bytes([self.key[0]^1])+self.key[1:]]:
            with self.assertRaises(AssertionError):qualify_source(self.r,record(),raw,self.pkg)
    def test_wrong_version_arch_verify_or_owner_search_refused(self):
        for field,value in [('status','ubuntu-keyring installed 2023.11.28.1 all\n'),('status','ubuntu-keyring installed 2021.03.26 amd64\n'),('verifyExit',1),('verifyStdoutSha256','nonempty'),('verifyStderrSha256','nonempty'),('search','other: /usr/share/keyrings/ubuntu-archive-keyring.gpg\n')]:
            p=copy.deepcopy(self.pkg);p[field]=value
            with self.assertRaises(AssertionError):qualify_source(self.r,record(),self.key,p)
    def test_private_copy_is_owned_0644_in_protected_0755_dir(self):
        r=record('/owned/apt-nonce/ubuntu-archive-keyring.gpg',1001,1001,0o100644);directory={'path':'/owned/apt-nonce','uid':1001,'mode':0o40755};result=qualify_private_copy(r,self.key,directory,1001);self.assertFalse(result['consumerAuthorization']);self.assertEqual(result['copyModeOctal'],'0o644')
    def test_private_copy_cannot_inherit_0777_or_foreign_owner(self):
        directory={'path':'/owned/apt-nonce','uid':1001,'mode':0o40755}
        for r in [record('/owned/apt-nonce/ubuntu-archive-keyring.gpg',1001,1001,0o100777),record('/owned/apt-nonce/ubuntu-archive-keyring.gpg',999,999,0o100644)]:
            with self.assertRaises(AssertionError):qualify_private_copy(r,self.key,directory,1001)
        r=record('/owned/apt-nonce/ubuntu-archive-keyring.gpg',1001,1001,0o100644);directory['mode']=0o40777
        with self.assertRaises(AssertionError):qualify_private_copy(r,self.key,directory,1001)
if __name__=='__main__':unittest.main()
