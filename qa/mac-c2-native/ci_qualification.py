"""Exact frozen CI artifact's FAILED bundle seal. Never a valid-signature class."""
from contract import APP,TREE,CI_MODE,require

from contract import pins,PACKAGE_MODE,sha
import json,re
BINDING_READY=True
EXPECTED=pins()['package']
CDHASH="f714e9924099901faf32979b82f5866eefad1c84a0b77ae400e65ef691ca0d19"
ERROR='code has no resources but signature indicates they must be present'

def scope(request,package,actual_dmg_sha,parent_binding):
    require(BINDING_READY is True,"C3 artifact and signature identity witness pending")
    require(request.get('signatureQualificationMode')==CI_MODE and request.get('allowCIUnsealedFunctional') is True,'Explicit exact CI-as-is mode required')
    require(request.get('packageQualificationMode')==PACKAGE_MODE and package.get('bindingMode')==PACKAGE_MODE,'Explicit exact C3 parent/member lane required')
    require(request.get('appCommit')==APP and request.get('appTree')==TREE and request.get('version')=='2026.48.2','Wrong CI-as-is source')
    canonical=lambda v:json.dumps(v,sort_keys=True,separators=(',',':'))
    require(canonical(request.get('package'))==canonical(package)==canonical(EXPECTED),'CI-as-is exception is limited to one frozen producer artifact')
    require(package['dmgSha256'] is None,'This C3 lane does not claim a locally preknown inner DMG hash')
    require(isinstance(actual_dmg_sha,str) and re.fullmatch('[a-f0-9]{64}',actual_dmg_sha) is not None,'Actual derived DMG hash required')
    expected={'bindingMode':PACKAGE_MODE,'parentSha256':package['zipSha256'],'parentBytes':package['zipBytes'],
      'officeMembersSha256':package['officeMembersSha256'],'exactMember':package['dmgMember'],'memberBytes':package['dmgBytes'],
      'memberCRC32':package['dmgCRC32'],'actualDmgSha256':actual_dmg_sha,'originalParentFullyVerifiedBeforeEmission':True,
      'completeFrozenMemberListVerified':True,'innerHashDerivedBeforeAttach':True}
    require(canonical(parent_binding)==canonical(expected),'Missing or changed whole-parent/member-to-actual-DMG join')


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
