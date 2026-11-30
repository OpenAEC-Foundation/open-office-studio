"""Exact frozen CI artifact's FAILED bundle seal. Never a valid-signature class."""
from contract import APP,TREE,CI_MODE,require

BINDING_READY=False  # Exact C3 identity witness has not arrived.
EXPECTED={'runId':46420878522,'attempt':1,'jobId':141855423378,'artifactId':None,
 'zipBytes':None,'zipSha256':None,'dmgMember':None,'dmgBytes':None,'dmgSha256':None,'infoPlistSha256':None}
CDHASH=None
ERROR='code has no resources but signature indicates they must be present'

def scope(request,package,actual_dmg_sha):
    require(BINDING_READY is True,"C3 artifact and signature identity witness pending")
    require(request.get('signatureQualificationMode')==CI_MODE and request.get('allowCIUnsealedFunctional') is True,'Explicit exact CI-as-is mode required')
    require(request.get('appCommit')==APP and request.get('appTree')==TREE and request.get('version')=='2026.48.2','Wrong CI-as-is source')
    require(request.get('package')==package and all(type(package.get(k)) is type(v) and package[k]==v for k,v in EXPECTED.items()),'CI-as-is exception is limited to one frozen producer artifact')
    require(actual_dmg_sha==EXPECTED['dmgSha256'],'Wrong actual CI DMG')

def failed_stub(verify_code,display_code,verification,display,app,exe):
    require(BINDING_READY is True and isinstance(CDHASH,str),"C3 signature phenotype is not frozen")
    require(type(verify_code) is int and type(display_code) is int and verify_code==1 and display_code==0,'Exact completed failed-seal/display status required')
    require(verification.strip()==str(app)+': '+ERROR,'Unknown/inconsistent signature failure remains blocked')
    lines=display.strip().splitlines()
    expected=['Executable='+str(exe),'Identifier=open_office_studio',
      'Format=app bundle with Mach-O thin (arm64)',
      'CodeDirectory v=20400 size=697304 flags=0x20002(adhoc,linker-signed) hashes=21787+0 location=embedded',
      'CandidateCDHashFull sha256='+CDHASH,'Signature=adhoc','Info.plist=not bound',
      'TeamIdentifier=not set','Sealed Resources=none','Internal requirements=none']
    require(all(lines.count(line)==1 for line in expected),'CI stub phenotype differs from original authenticated failure')
    extra=['VersionPlatform=1','VersionMin=720896','VersionSDK=1705216','Hash type=sha256 size=32',
      'CandidateCDHash sha256='+CDHASH[:40],'Hash choices=sha256','CMSDigest='+CDHASH,'CMSDigestType=2',
      'Executable Segment base=0','Executable Segment limit=81592320','Executable Segment flags=0x1',
      'Page size=4096','CDHash='+CDHASH[:40]]
    require(len(lines)==len(expected)+len(extra) and set(lines)==set(expected+extra),'Unknown/extra signing output remains blocked')
    require(not any(line.startswith('Authority=') for line in lines),'Developer signer cannot use failed-CI lane')
    for key in ['Executable=','Identifier=','Format=','CodeDirectory ','CandidateCDHashFull ', 'Signature=','Info.plist=','TeamIdentifier=','Sealed Resources=','Internal requirements=']:
        require(sum(line.startswith(key) for line in lines)==1,'Ambiguous CI signature field')
    return {'signatureType':CI_MODE,'signatureVerificationPassed':False,'validAdhocBundle':False,
      'signatureValidation':'FAIL_UNSEALED_CI_BUNDLE','signedReleaseAcceptance':False,
      'observedCodeDirectoryHashFull':CDHASH,'codeDirectoryHashIsWholeMachOHash':False}
