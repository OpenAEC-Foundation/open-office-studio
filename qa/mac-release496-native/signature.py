"""Pure classification of COMPLETED actual Apple verification commands only."""
import json,plistlib,re
from contract import require,sha,SIGNATURE_MODE,pins,HERE,under,APP,VERSION

def known_leaf(der,certificates):
    p=pins();rule=p['signerReference'];path=HERE/rule['file'];require(not path.is_symlink(),'Signer reference symlink refused');file=under(path,HERE)
    require(file.is_file(),'Missing fixed signer reference')
    raw=file.read_bytes();require(sha(raw)==rule['sha256'],'Changed hashed signer reference')
    reference=json.loads(raw);package=p['package']
    require(type(reference.get('schemaVersion')) is int and reference['schemaVersion']==1,'Wrong signer reference schema')
    require(reference['appCommit']==APP and reference['version']==VERSION and reference['assetId']==package['assetId'] and reference['assetBytes']==package['bytes'] and reference['assetSha256']==package['sha256'],'Signer reference belongs to another source/asset')
    path=HERE/reference['leafFile'];require(not path.is_symlink(),'Reference DER symlink refused');fixture=under(path,HERE)
    require(fixture.is_file() and fixture.stat().st_size==1498,'Missing/bounded actual public reference DER')
    expected=fixture.read_bytes()
    require(type(der) is bytes and len(expected)==len(der)==reference['leafBytes']==1498 and sha(expected)==sha(der)==reference['leafSha256']==certificates[0] and der==expected,'Actual exported leaf differs from exact same-asset reference DER')
    cn,ou,uid=[reference[k] for k in ['subjectCommonName','subjectOrganizationalUnit','subjectUserId']]
    require(all(isinstance(x,str) and x and x==x.strip() for x in [cn,ou,uid]) and ou==uid and cn.endswith(' ('+ou+')'),'Ambiguous offline-verified subject reference')
    return {'leafDerSha256':reference['leafSha256'],'leafSubjectCommonName':cn,'leafSubjectOrganizationalUnit':ou,'leafSubjectUserId':uid,
      'leafDerByteIdenticalToReference':True,'signerReferenceSha256':rule['sha256'],
      'leafSubjectObservation':'Exact actual DER byte-match to hash-bound offline X509 field reference; no runtime decoder or substitute for Apple trust checks'}

def one(lines,prefix):
    values=[line[len(prefix):] for line in lines if line.startswith(prefix)]
    require(len(values)==1 and bool(values[0].strip()),'Missing/ambiguous signature field: '+prefix)
    return values[0]

def entitlements(stdout,stderr):
    if stdout.strip():
        value=plistlib.loads(stdout);require(isinstance(value,dict),'Entitlements must be a dictionary')
        if 'com.apple.security.get-task-allow' in value:
            require(type(value['com.apple.security.get-task-allow']) is bool and value['com.apple.security.get-task-allow'] is False,'Explicit/ambiguous debug grant blocks this scope')
        return value,'PARSED_ACTUAL_STDOUT'
    require(not any(marker in stderr for marker in [b'<plist',b'<?xml',b'bplist']), 'Entitlement XML on unexpected stream is ambiguous; no absence fallback')
    return None,'EMPTY_STDOUT_LIMITED_OBSERVATION_NO_UNIVERSAL_GRANT_ABSENCE_CLAIM'

def classify(app,identifier,verify_code,display_code,display,assess_code,assessment,staple_code,ent_code,ent_out,ent_err,certificates,leaf_der):
    require(all(type(code) is int and code==0 for code in [verify_code,display_code,assess_code,staple_code,ent_code]),'Every actual signature/assessment/notary/entitlement command must exit0')
    lines=display.strip().splitlines();team=one(lines,'TeamIdentifier=')
    require(team==team.strip() and team not in ('not set','none') and not any(c.isspace() for c in team),'Actual nonempty Team required')
    require(one(lines,'Identifier=')==identifier,'Signed bundle identifier differs from actual CF identity')
    authorities=[line[len('Authority='):] for line in lines if line.startswith('Authority=')]
    require(len(authorities)>=2 and authorities[0].startswith('Developer ID Application: ') and authorities[0].endswith(' ('+team+')'),'Current Developer ID certificate leaf/Team must be coherent')
    require(len(set(authorities))==len(authorities) and sum(x.startswith('Developer ID Application: ') for x in authorities)==1,'Ambiguous signing authority chain')
    require(1<=len(certificates)<=8 and all(re.fullmatch('[a-f0-9]{64}',x) for x in certificates),'Actual extracted certificate bytes required')
    subject=known_leaf(leaf_der,certificates)
    require(authorities[0]==subject['leafSubjectCommonName'] and team==subject['leafSubjectOrganizationalUnit']==subject['leafSubjectUserId'],'Actual DER reference CN/OU/UID differs from codesign Authority/Team')
    require(not any('Signature=adhoc' in line for line in lines),'No ad-hoc/unsealed exception')
    signature_size=one(lines,'Signature size=');require(signature_size.isdecimal() and int(signature_size)>0,'Actual CMS signature required')
    code=[line for line in lines if line.startswith('CodeDirectory ')];require(len(code)==1,'One CodeDirectory required')
    flags=re.findall(r'\bflags=(0x[0-9a-fA-F]+)\(',code[0]);require(len(flags)==1,'One raw hardened flag field required')
    flags=int(flags[0],16);require(flags&0x10000 and not flags&0x2,'Actual hardened runtime required; no ad-hoc flags')
    require(not any('Info.plist=not bound' in line or 'Sealed Resources=none' in line for line in lines),'Info and resources must be sealed')
    require(len([line for line in lines if line.startswith('Info.plist entries=')])==1 and len([line for line in lines if line.startswith('Sealed Resources version=')])==1,'Bound Info and resource seal records required')
    full=[]
    for prefix in ['CandidateCDHashFull sha256=','CDHashFull=']:
        values=[line[len(prefix):] for line in lines if line.startswith(prefix)]
        require(len(values)<=1,'Duplicate full CodeDirectory hash')
        full+=values
    require(full and len(set(full))==1 and re.fullmatch('[a-f0-9]{64}',full[0]),'Complete consistent CodeDirectory SHA256 required')
    short=one(lines,'CDHash=');require(re.fullmatch('[a-f0-9]{40}',short) and full[0].startswith(short),'CodeDirectory short/full digest differs')
    assess=assessment.strip().splitlines()
    require(assess.count(str(app)+': accepted')==1 and assess.count('source=Notarized Developer ID')==1,'Actual Apple assessment must accept this exact notarized app')
    origins=[line[len('origin='):] for line in assess if line.startswith('origin=')]
    base=[str(app)+': accepted','source=Notarized Developer ID']
    require(len(origins)<=1,'Duplicate assessor origin')
    if origins:
        require(origins[0]==subject['leafSubjectCommonName'] and origins[0]==authorities[0],'Present assessor origin differs from DER/codesign certificate')
        require(assessment=='\n'.join(base+['origin='+origins[0]])+'\n','Unknown assessor origin/source format')
    else:
        require(assessment=='\n'.join(base)+'\n','Only exact observed two-line notarized assessor output may omit origin')
    parsed,observation=entitlements(ent_out,ent_err)
    return {'signatureType':SIGNATURE_MODE,'signatureVerificationPassed':True,'notarized':True,'hardenedRuntime':True,
      'teamIdentifier':team,'certificateAuthorities':authorities,'certificateSha256':certificates,**subject,
      'assessorOriginDisplayPresent':bool(origins),'assessorOrigin':origins[0] if origins else None,
      'assessorTeamDirectlyDisplayed':bool(origins),
      'assessorOriginObservation':'Present exact DER/codesign leaf match' if origins else 'Absent in exact observed two-line output; no origin or assessor Team invented',
      'codeDirectoryHashFull':full[0],'entitlementsStdoutSha256':sha(ent_out),'entitlementsStdoutBytes':len(ent_out),
      'parsedEntitlements':parsed,'entitlementsObservation':observation,'signedReleaseAcceptance':False,
      'limits':['Team is actually read from the exact hash-bound official asset, not guessed from publisher or historical P5.',
        'Empty entitlement stdout is a limited observation, not universal grant absence.',
        'Valid Apple/notary checks do not prove native edit/save/lifecycle functionality or authorize release/main changes.']}
