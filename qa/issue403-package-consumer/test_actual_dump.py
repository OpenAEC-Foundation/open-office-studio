"""Original apt-config bytes plus exact bad-policy mutations. No APT execution."""
import copy,json,pathlib,tempfile,unittest
from unittest import mock
from apt_scope import create_scope,verify_dump
ROOT=pathlib.Path(__file__).resolve().parents[2]
RAW=ROOT/'docs/tests/issue403-consumer-47344581870/raw'
class ActualDumpTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.scope=create_scope(self.temp.name,'a'*32,b'SYNTHETIC KEY, NOT A CRYPTOGRAPHIC CHECK');old=json.loads((RAW/'owned-apt/binding.json').read_bytes());self.raw=(RAW/'owned-apt-effective-config.log').read_bytes()
        # Only the nonce-work directory is projected into the synthetic own scope; policy lines remain original.
        self.raw=self.raw.replace(old['base'].encode(),self.scope['base'].replace('\\','/').encode());self.raw=self.raw.replace(self.scope['base'].encode(),self.scope['base'].replace('\\','/').encode())
    def tearDown(self):self.temp.cleanup()
    def test_exact_actual_languages_subtree_and_all_other_policy_scalars(self):verify_dump(self.scope,self.raw)
    def test_literal_original_dump_parser_without_a_Linux_filesystem_claim(self):
        original=json.loads((RAW/'owned-apt/binding.json').read_bytes())
        with mock.patch('apt_scope.verify_scope'):verify_dump(original,(RAW/'owned-apt-effective-config.log').read_bytes())
    def test_actual_scope_binding_not_generalized(self):
        with self.assertRaises(AssertionError):verify_dump(self.scope,self.raw.replace(b'/state/lists";',b'/stale/lists";'))
    def test_unknown_extra_missing_duplicate_or_scalar_language_refused(self):
        bad=[self.raw.replace(b'Acquire::Languages:: "none";',b'Acquire::Languages:: "en";'),self.raw+b'Acquire::Languages:: "fr";\n',self.raw+b'Acquire::Languages:: "none";\n',self.raw+b'Acquire::Languages::named "none";\n',self.raw.replace(b'Acquire::Languages:: "none";\n',b''),self.raw.replace(b'Acquire::Languages "";\nAcquire::Languages:: "none";',b'Acquire::Languages "none";'),self.raw+b'Acquire::Languages "";\n']
        for data in bad:
            with self.subTest(last=data[-70:]),self.assertRaises(AssertionError):verify_dump(self.scope,data)
    def test_security_and_source_policy_stay_exact(self):
        for old,new in [(b'Acquire::AllowInsecureRepositories "false";',b'Acquire::AllowInsecureRepositories "true";'),(b'Acquire::Check-Valid-Until "true";',b'Acquire::Check-Valid-Until "false";'),(b'Acquire::https::Verify-Peer "true";',b'Acquire::https::Verify-Peer "false";'),(b'APT::Get::AllowUnauthenticated "false";',b'APT::Get::AllowUnauthenticated "true";')]:
            assert old in self.raw
            with self.subTest(old=old),self.assertRaises(AssertionError):verify_dump(self.scope,self.raw.replace(old,new))
if __name__=='__main__':unittest.main()
