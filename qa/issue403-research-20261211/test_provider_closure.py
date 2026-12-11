"""Whole-provider closure with real locked archives, isolated temp CARGO_HOME; no compile/network."""
import json,os,pathlib,shutil,tarfile,tempfile,tomllib,unittest
from contextlib import contextmanager
import index_contract as c
@contextmanager
def cargo_home(path):
    previous=os.environ.get('CARGO_HOME');os.environ['CARGO_HOME']=str(path)
    try:yield
    finally:
        if previous is None:os.environ.pop('CARGO_HOME',None)
        else:os.environ['CARGO_HOME']=previous
class WholeProviders(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp=tempfile.TemporaryDirectory(prefix='qa403-provider-');cls.addClassCleanup(cls.temp.cleanup);cls.root=pathlib.Path(cls.temp.name)/'root';cls.home=pathlib.Path(cls.temp.name)/'home';cls.real=pathlib.Path(__file__).resolve().parents[2]
        pins=json.loads((cls.real/c.CI/'serializer-sources.json').read_bytes());cls.pins=pins;cls.lock=tomllib.loads((cls.real/'src-tauri/Cargo.lock').read_text());q=cls.root/c.CI;q.mkdir(parents=True);(q/'serializer-sources.json').write_text(json.dumps(pins));mini=cls.root/c.MINI;mini.mkdir(parents=True)
        selected=next(p for p in cls.lock['package'] if p['name']=='dom_query');(mini/'Cargo.lock').write_text('version = 4\n[[package]]\nname = "dom_query"\nversion = "'+selected['version']+'"\nsource = "'+selected['source']+'"\nchecksum = "'+selected['checksum']+'"\n')
        realhome=pathlib.Path(os.environ.get('CARGO_HOME',str(pathlib.Path.home()/'.cargo')))
        for item in pins['packages']:
            package=item['name']+'-'+item['version'];source=realhome/'registry/cache'/pins['registryDir']/(package+'.crate');raw=source.read_bytes();assert c.sha(raw)==item['checksum'];dest=cls.home/'registry/cache'/pins['registryDir']/(package+'.crate');dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(raw)
            with tarfile.open(source,'r:gz') as archive:
                for member in archive:
                    if not member.isfile():continue
                    relative=pathlib.PurePosixPath(member.name);assert relative.parts[0]==package and '..' not in relative.parts and not relative.is_absolute();target=cls.home/'registry/src'/pins['registryDir']/str(relative);target.parent.mkdir(parents=True,exist_ok=True)
                    with archive.extractfile(member) as f:target.write_bytes(f.read())
    def source(self,name,relative='src/lib.rs'):
        item=next(p for p in self.pins['packages'] if p['name']==name);return self.home/'registry/src'/self.pins['registryDir']/(name+'-'+item['version'])/relative
    def test_actual_whole_graph_union_positive_uses_every_archive_file(self):
        with cargo_home(self.home):proof=c.validate_providers(self.root,self.lock)
        self.assertEqual(proof['totalPackages'],5);self.assertGreater(proof['files'],100);self.assertEqual({p['package'].split('-')[0] for p in proof['packages']},{'tauri','dom_query','html5ever'})
    def test_actual_full_mini_lock_requires_all_54_providers_without_target_fallback(self):
        path=self.root/c.MINI/'Cargo.lock';original=path.read_bytes();actual=(self.real/c.MINI/'Cargo.lock').read_bytes();mini=tomllib.loads(actual.decode())
        required={(p['name'],p['version']) for p in mini['package'] if p.get('source')}|{(p['name'],p['version']) for p in self.pins['packages']}
        self.assertEqual(len(required),54);path.write_bytes(actual)
        try:
            with cargo_home(self.home),self.assertRaises(AssertionError):c.validate_providers(self.root,self.lock)
        finally:path.write_bytes(original)
    def test_actual_unlisted_dom_and_all_tauri_chain_source_edits_are_refused(self):
        for package in ['dom_query','tauri','tauri-codegen','tauri-utils']:
            path=self.source(package);original=path.read_bytes();path.write_bytes(b'compile_error!("must never be accepted");')
            try:
                with cargo_home(self.home),self.assertRaisesRegex(AssertionError,'Changed provider file'):c.validate_providers(self.root,self.lock)
            finally:path.write_bytes(original)
    def test_actual_missing_even_uncompiled_archive_and_extra_source_fail_closed(self):
        item=next(p for p in self.pins['packages'] if p['name']=='dom_query');archive=self.home/'registry/cache'/self.pins['registryDir']/('dom_query-'+item['version']+'.crate');raw=archive.read_bytes();archive.unlink()
        try:
            with cargo_home(self.home),self.assertRaises(AssertionError):c.validate_providers(self.root,self.lock)
        finally:archive.write_bytes(raw)
        extra=self.source('dom_query').parent/'injected.rs';extra.write_bytes(b'not in archive')
        try:
            with cargo_home(self.home),self.assertRaisesRegex(AssertionError,'Unlisted provider files'):c.validate_providers(self.root,self.lock)
        finally:extra.unlink()
    def test_actual_wrong_archive_and_missing_cache_file_refuse(self):
        item=next(p for p in self.pins['packages'] if p['name']=='dom_query');archive=self.home/'registry/cache'/self.pins['registryDir']/('dom_query-'+item['version']+'.crate');original=archive.read_bytes();archive.write_bytes(original+b'changed')
        try:
            with cargo_home(self.home),self.assertRaisesRegex(AssertionError,'Wrong provider archive'):c.validate_providers(self.root,self.lock)
        finally:archive.write_bytes(original)
        path=self.source('dom_query');original=path.read_bytes();path.unlink()
        try:
            with cargo_home(self.home),self.assertRaises(AssertionError):c.validate_providers(self.root,self.lock)
        finally:path.write_bytes(original)
if __name__=='__main__':unittest.main()
