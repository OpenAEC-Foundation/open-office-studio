"""Exact frozen CI artifact's FAILED bundle seal. Never a valid-signature class."""
from contract import APP,TREE,CI_MODE,require

EXPECTED={
    'runId':46400351205,'attempt':1,'jobId':141784912246,'artifactId':15371702613,
    'event':'workflow_dispatch','branch':'codex/integratie-20261130-c2','zipBytes':374318546,
    'zipSha256':'55ad10c32dac6c076ef5e9d06187ef44e52e2362770ce1c0986488d9e04fa8f1',
    'dmgMember':'dmg/Open Office Studio_2026.48.2_aarch64.dmg',
    'dmgBytes':374319830,'dmgCRC32':1061517404,
    'dmgSha256':'955440b030cfb53080e4dcce3b70fd5c8368f8ae028b8f86d9dcdc776938eb35',
    'infoPlistSha256':'8b20e08322ebd50cd095cbf7784ce0b0148afe79c6410efdf2053c05359f2e13',
    'reportArtifactId':15371128107,'reportZipBytes':820,
    'reportZipSha256':'f4b4e7da77768a5a95735950646a271d820d287e2fc258849663a0b1710edb14',
    'expectedDeveloperIDTeam':None}
CDHASH='335fd0e54fb71973e281f183f2b86db46f9857fed2695ba242f0dfc7d2b5cddd'
ERROR='code has no resources but signature indicates they must be present'

def scope(request,package,actual_dmg_sha):
    require(request.get('signatureQualificationMode')==CI_MODE and request.get('allowCIUnsealedFunctional') is True,'Explicit exact CI-as-is mode required')
    require(request.get('appCommit')==APP and request.get('appTree')==TREE and request.get('version')=='2026.48.2','Wrong CI-as-is source')
    require(request.get('package')==package and all(type(package.get(k)) is type(v) and package[k]==v for k,v in EXPECTED.items()),'CI-as-is exception is limited to one frozen producer artifact')
    require(actual_dmg_sha==EXPECTED['dmgSha256'],'Wrong actual CI DMG')

def failed_stub(verify_code,display_code,verification,display,app,exe):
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
