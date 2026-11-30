"""Synthetic wire-format rejection tests only; no producer or native PASS."""
import base64,copy,json,plistlib,unittest
from contract import APP,TREE,sha
from producer_witness import stream,inventory,decode


def wire(raw):return {'bytes':len(raw),'sha256':sha(raw),'base64':base64.b64encode(raw).decode(),'utf8':raw.decode('utf-8',errors='replace')}
def result(argv,raw):return {'argv':argv,'exitCode':0,'timedOut':False,'stdout':wire(raw),'stderr':wire(b'')}
def fixture():
    info=plistlib.dumps({'CFBundleIdentifier':'org.openaec.office-studio','CFBundleShortVersionString':'2026.48.2','CFBundleExecutable':'open-office-studio'})
    binary=b'SYNTHETIC NONEXECUTABLE BYTES'
    rows=[{'path':'.','mode':0o755,'kind':'directory'},
      {'path':'Contents','mode':0o755,'kind':'directory'},
      {'path':'Contents/Info.plist','mode':0o644,'kind':'file','bytes':len(info),'sha256':sha(info)},
      {'path':'Contents/MacOS','mode':0o755,'kind':'directory'},
      {'path':'Contents/MacOS/open-office-studio','mode':0o755,'kind':'file','bytes':len(binary),'sha256':sha(binary)}]
    inv={'schema':'full-app-root-path-mode-link-file-sha256-v1','entries':rows,'sha256':sha(json.dumps(rows,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode())}
    p={'runId':46420878522,'infoPlistSha256':sha(info),'producerWitness':{'bytes':0,'sha256':'0'*64,'scriptSha256':'1'*64,'configSha256':'2'*64,'inventorySha256':inv['sha256'],'mainMachOSha256':sha(binary)}}
    v={'schemaVersion':1,'kind':'MACOS_PRODUCER_BUNDLE_IDENTITY_WITNESS','collectionComplete':True,'errors':[],'bundleEntriesUnchanged':True,'identityMatchesExpected':True,
      'nativeFunctionalAcceptance':False,'releaseSignatureAcceptance':False,'appWriteOrLaunchRequested':False,'signatureClassification':'NOT_CLASSIFIED_RAW_COMMAND_RESULTS_ONLY',
      'scriptSha256':'1'*64,'configSha256':'2'*64,'producer':{'GITHUB_SHA':APP,'GITHUB_RUN_ID':str(p['runId']),'GITHUB_RUN_ATTEMPT':'1','GITHUB_JOB':'desktop','RUNNER_OS':'macOS','RUNNER_ARCH':'ARM64'},
      'sourceHead':result(['/usr/bin/git','rev-parse','HEAD'],APP.encode()+b'\n'),'sourceTree':result(['/usr/bin/git','rev-parse','HEAD^{tree}'],TREE.encode()+b'\n'),
      'expected':{'identifier':'org.openaec.office-studio','version':'2026.48.2','executable':'open-office-studio'},
      'infoPlist':{'identifier':'org.openaec.office-studio','version':'2026.48.2','executable':'open-office-studio','bytes':len(info),'sha256':sha(info),'rawBase64':base64.b64encode(info).decode()},
      'mainMachO':{'path':'Contents/MacOS/open-office-studio','bytes':len(binary),'sha256':sha(binary),'recognizedMachOMagic':True},'inventory':inv,'inventoryAfterSha256':inv['sha256']}
    return v,p
def encode(v,p):
    raw=json.dumps(v,sort_keys=True).encode();p['producerWitness'].update(bytes=len(raw),sha256=sha(raw));return raw


class ProducerWitness(unittest.TestCase):
    def test_pure_synthetic_format_join_only(self):
        v,p=fixture();raw=encode(v,p);self.assertEqual(decode(raw,p),v)
        self.assertFalse(v['nativeFunctionalAcceptance'])
    def test_raw_original_member_and_complete_pins_required(self):
        v,p=fixture();raw=encode(v,p)
        with self.assertRaises(ValueError):decode(raw+b' ',p)
        for key in ['sha256','scriptSha256','configSha256','inventorySha256','mainMachOSha256']:
            q=copy.deepcopy(p);q['producerWitness'][key]=None
            with self.subTest(key=key),self.assertRaises(ValueError):decode(raw,q)
    def test_stream_raw_hash_count_text_and_base64(self):
        good=wire(b'original\n');self.assertEqual(stream(good),b'original\n')
        for key,value in [('bytes',True),('bytes',99),('sha256','0'*64),('base64','!'),('utf8','changed')]:
            bad=copy.deepcopy(good);bad[key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):stream(bad)
    def test_source_attempt_runtime_and_complete_observation_are_strict(self):
        for key,value in [('GITHUB_SHA','0'*40),('GITHUB_RUN_ID','1'),('GITHUB_RUN_ATTEMPT','2'),('GITHUB_JOB','other'),('RUNNER_ARCH','X64')]:
            v,p=fixture();v['producer'][key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):decode(encode(v,p),p)
        for key,value in [('collectionComplete',False),('bundleEntriesUnchanged',False),('errors',['unreadable']),('nativeFunctionalAcceptance',True),('releaseSignatureAcceptance',True),('appWriteOrLaunchRequested',True)]:
            v,p=fixture();v[key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):decode(encode(v,p),p)
        v,p=fixture();v['sourceTree']['stdout']=wire(b'0'*40+b'\n')
        with self.assertRaises(ValueError):decode(encode(v,p),p)
    def test_inventory_cannot_omit_root_mode_or_duplicate_a_path(self):
        for fault in ['root','mode','duplicate','kind','hash','traversal']:
            v,p=fixture();inv=v['inventory']
            if fault=='root':inv['entries']=inv['entries'][1:]
            if fault=='mode':inv['entries'][0]['mode']=True
            if fault=='duplicate':inv['entries'].append(copy.deepcopy(inv['entries'][0]))
            if fault=='kind':inv['entries'][0]['kind']='fifo'
            if fault=='hash':inv['sha256']='0'*64
            if fault=='traversal':inv['entries'][1]['path']='../other'
            with self.subTest(fault=fault),self.assertRaises(ValueError):inventory(inv)
    def test_info_and_main_are_joined_to_full_inventory(self):
        v,p=fixture();v['mainMachO']['bytes']+=1
        with self.assertRaises(ValueError):decode(encode(v,p),p)
        v,p=fixture();v['infoPlist']['identifier']='other'
        with self.assertRaises(ValueError):decode(encode(v,p),p)
    def test_info_count_and_boolean_schema_cannot_pass_rehashed_synthetic_envelope(self):
        v,p=fixture();v['inventory']['entries'][2]['bytes']+=1
        h=sha(json.dumps(v['inventory']['entries'],sort_keys=True,separators=(',',':'),ensure_ascii=True).encode())
        v['inventory']['sha256']=h;v['inventoryAfterSha256']=h;p['producerWitness']['inventorySha256']=h
        with self.assertRaisesRegex(ValueError,'Info bytes/hash'):decode(encode(v,p),p)
        v,p=fixture();v['schemaVersion']=True
        with self.assertRaisesRegex(ValueError,'witness type'):decode(encode(v,p),p)


if __name__=='__main__':unittest.main()
