"""Real own-temp filesystem/argv tests only; never invokes APT or a host."""
import copy,json,pathlib,tempfile,unittest
from apt_scope import create_scope,apt_argv,verify_scope,verify_dump,lists_inventory

class OwnedAPTTests(unittest.TestCase):
    def setUp(self):self.temp=tempfile.TemporaryDirectory();self.root=pathlib.Path(self.temp.name);self.scope=create_scope(self.root,'a'*32,b'SYNTHETIC PUBLIC KEY BYTES, NOT A TRUSTED RUNTIME KEY')
    def tearDown(self):self.temp.cleanup()
    def test_create_new_owned_empty_sources_lists_cache(self):
        s=self.scope;base=pathlib.Path(s['base']);self.assertTrue(s['initialListsAndArchivesEmpty']);self.assertEqual(lists_inventory(s),{});self.assertEqual(base.parent,self.root.resolve())
        text=(base/'sources.list').read_text();self.assertEqual(text.count('deb [arch=amd64 signed-by='),3);self.assertIn('https://archive.ubuntu.com/ubuntu jammy ',text);self.assertIn('https://security.ubuntu.com/ubuntu jammy-security ',text);self.assertNotIn('trusted=yes',text);self.assertNotIn('mirror+file',text)
    def test_existing_scope_is_never_reused_or_removed(self):
        with self.assertRaises(FileExistsError):create_scope(self.root,'a'*32,b'other')
        self.assertTrue(pathlib.Path(self.scope['base']).is_dir())
    def test_seeded_sourceparts_rejected_before_any_command(self):
        (pathlib.Path(self.scope['base'])/'sourceparts/foreign.list').write_text('deb file:/tmp/foreign jammy main')
        with self.assertRaises(AssertionError):apt_argv(self.scope,'apt-cache',['policy','zenity'])
    def test_seeded_global_config_parts_rejected(self):
        (pathlib.Path(self.scope['base'])/'configparts/99foreign.conf').write_text('Dir::State::lists "/var/lib/apt/lists";')
        with self.assertRaises(AssertionError):verify_scope(self.scope)
    def test_mutated_source_or_bootstrap_rejected(self):
        for name in ['sources.list','bootstrap.conf']:
            with tempfile.TemporaryDirectory() as t:
                s=create_scope(t,'b'*32,b'FAKE-KEY');p=pathlib.Path(s['base'])/name;p.write_bytes(p.read_bytes()+b'// changed\n')
                with self.subTest(name=name),self.assertRaises(AssertionError):verify_scope(s)
    def test_cli_values_cannot_silently_disagree_with_config(self):
        self.scope['values']['Dir::State::lists']='/var/lib/apt/lists'
        with self.assertRaises(AssertionError):apt_argv(self.scope,'apt-get',['update'])
    def test_all_three_operations_share_exact_binding(self):
        commands=[apt_argv(self.scope,'apt-get',['update']),apt_argv(self.scope,'apt-cache',['policy','zenity']),apt_argv(self.scope,'apt-get',['install','-y','--no-install-recommends','zenity'])]
        # Only the tool and terminal operation change; all config/Dir overrides are identical.
        self.assertEqual(commands[0][:3],commands[1][:3]);self.assertEqual(commands[0][:3],commands[2][:3]);length=6+2*len(self.scope['values']);self.assertEqual(commands[0][4:length],commands[1][4:length]);self.assertEqual(commands[0][4:length],commands[2][4:length])
        self.assertTrue(commands[0][1].startswith('APT_CONFIG='));self.assertNotIn('/etc/apt/sources.list',' '.join(commands[0]));self.assertNotIn('/var/cache/apt',' '.join(commands[0]))
    def test_no_late_overrides_or_insecure_install_options(self):
        for tool,args in [('apt-get',['update','-o','Dir::State::lists=/var/lib/apt/lists']),('apt-get',['install','-y','--no-install-recommends','--allow-unauthenticated','zenity']),('apt-cache',['policy','-c','/etc/apt/apt.conf']),('apt-get',['update','--allow-insecure-repositories'])]:
            with self.subTest(args=args),self.assertRaises(AssertionError):apt_argv(self.scope,tool,args)
    def test_security_and_normal_system_status_binding(self):
        v=self.scope['values'];self.assertEqual(v['Dir::State::status'],'/var/lib/dpkg/status');self.assertEqual(v['Acquire::Check-Valid-Until'],'true');self.assertEqual(v['Acquire::AllowInsecureRepositories'],'false');self.assertEqual(v['APT::Get::AllowUnauthenticated'],'false');self.assertEqual(v['APT::Update::Error-Mode'],'any')
        for key in ['Dir::State::lists','Dir::Cache','Dir::Cache::archives','Dir::Cache::pkgcache','Dir::Cache::srcpkgcache','Dir::Etc::parts','Dir::Etc::sourceparts']:self.assertTrue(v[key].startswith(pathlib.Path(self.scope['base']).as_posix()+'/'))
    def test_effective_dump_exact_values_only(self):
        raw=''.join((k+' "";\n'+k+':: "none";\n') if k=='Acquire::Languages' else k+' "'+v+'";\n' for k,v in self.scope['values'].items()).encode();verify_dump(self.scope,raw)
        for changed in [raw.replace(b'Acquire::AllowInsecureRepositories "false"',b'Acquire::AllowInsecureRepositories "true"'),raw+b'Dir::State::lists "/var/lib/apt/lists";\n']:
            with self.assertRaises(AssertionError):verify_dump(self.scope,changed)
    def test_lists_can_only_be_fresh_owned_files(self):
        base=pathlib.Path(self.scope['base']);p=base/'state/lists/archive.ubuntu.com_ubuntu_dists_jammy_InRelease';p.write_bytes(b'SYNTHETIC SIGNED-METADATA PLACEHOLDER, NOT RUNTIME VALIDATED');inventory=lists_inventory(self.scope);self.assertEqual(set(inventory),{p.name});self.assertTrue(self.scope['initialListsAndArchivesEmpty'])
if __name__=='__main__':unittest.main()
