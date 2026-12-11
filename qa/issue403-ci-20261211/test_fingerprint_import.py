"""Actual stock dynamic-import regression. No app, driver, browser, ELF or network launch."""
import hashlib,importlib.util,json,pathlib,subprocess,sys,unittest
from unittest.mock import patch
import fingerprint
ROOT=fingerprint.ROOT;SCRIPTS=ROOT/'scripts';BASE='dec07104f9c833830f3173d68e00fc3a17c0ced8'
class ImportClosure(unittest.TestCase):
    def setUp(self):
        self.path=list(sys.path);self.modules={n:sys.modules.get(n) for n in ['matrix_kenmerken','writer_glyphs']}
        sys.path[:]=[p for p in sys.path if pathlib.Path(p or '.').resolve().name!='scripts']
        for n in self.modules:sys.modules.pop(n,None)
        self.addCleanup(self.restore)
    def restore(self):
        sys.path[:]=self.path
        for name,value in self.modules.items():
            if value is None:sys.modules.pop(name,None)
            else:sys.modules[name]=value
    def test_exact_frozen_old_dynamic_import_reproduces_missing_matrix_without_any_launch(self):
        old=subprocess.check_output(['git','show',BASE+':qa/issue403-ci-20261211/fingerprint.py'],cwd=ROOT).decode()
        statement="spec=importlib.util.spec_from_file_location('stock403',ROOT/'scripts/proef-native-editorbatch.py');stock=importlib.util.module_from_spec(spec);spec.loader.exec_module(stock)"
        self.assertIn(statement,old)
        with patch.object(fingerprint.subprocess,'Popen') as spawn,patch.object(fingerprint,'urlopen') as network:
            with self.assertRaises(ModuleNotFoundError) as error:exec(statement,{'importlib':importlib,'ROOT':ROOT})
            self.assertEqual(error.exception.name,'matrix_kenmerken');spawn.assert_not_called();network.assert_not_called()
    def test_actual_fixed_loader_imports_stock_and_exact_trusted_three_module_closure(self):
        with patch.object(fingerprint.subprocess,'Popen') as spawn,patch.object(fingerprint,'urlopen') as network:
            stock,witnesses=fingerprint.load_stock();spawn.assert_not_called();network.assert_not_called()
        self.assertTrue(callable(stock.WebKit));self.assertEqual(set(witnesses),{'scripts/proef-native-editorbatch.py','scripts/matrix_kenmerken.py','scripts/writer_glyphs.py','scripts/vergelijk_pakketten.py'})
        for name,witness in witnesses.items():
            actual=(ROOT/name).read_bytes();canonical=subprocess.check_output(['git','show','HEAD:'+name],cwd=ROOT)
            self.assertTrue(actual==canonical or actual==canonical.replace(b'\n',b'\r\n'))
            self.assertEqual(witness['sha256'],hashlib.sha256(actual).hexdigest());self.assertEqual(witness['bytes'],len(actual))
        self.assertEqual(pathlib.Path(sys.modules['matrix_kenmerken'].__file__).resolve(),(SCRIPTS/'matrix_kenmerken.py').resolve())
        self.assertEqual(pathlib.Path(sys.modules['writer_glyphs'].__file__).resolve(),(SCRIPTS/'writer_glyphs.py').resolve())
        self.assertEqual(pathlib.Path(sys.modules['matrix_kenmerken'].pakketten.__file__).resolve(),(SCRIPTS/'vergelijk_pakketten.py').resolve())
    def test_actual_loader_rejects_foreign_cached_helper_origins_before_any_launch(self):
        fingerprint.load_stock()
        for module in [sys.modules['matrix_kenmerken'],sys.modules['writer_glyphs'],sys.modules['matrix_kenmerken'].pakketten]:
            with patch.object(module,'__file__',str(SCRIPTS/'proef-native-editorbatch.py')),patch.object(fingerprint.subprocess,'Popen') as spawn,patch.object(fingerprint,'urlopen') as network:
                with self.assertRaisesRegex(AssertionError,'Foreign stock helper module'):fingerprint.load_stock()
                spawn.assert_not_called();network.assert_not_called()
if __name__=='__main__':unittest.main()
