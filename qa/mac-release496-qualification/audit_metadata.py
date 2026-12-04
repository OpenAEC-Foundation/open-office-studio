"""Read retained official metadata and Git objects only; no network/package/UI.

A PASS here is metadata/source qualification, never a downloaded/signed/native
application acceptance. Run against this directory's captured JSON evidence.
"""
from pathlib import Path
from datetime import datetime
import hashlib,json,subprocess

HERE=Path(__file__).resolve().parent
REPO=HERE.parents[1]
SOURCE='460c5dd9fb22db337cbfcb00f49d68a88cb253d1'
TREE='81857cb3072bd83259e61a71314b2f33e4ea312a'
SHA='3ebfb6b03ef449654ba3f813ffceacb29597cf7e9483b789cf1c9878fc2a88e9'

def require(value,message):
    if not value:raise ValueError(message)
def read(name):return json.loads((HERE/'evidence'/(name+'.json')).read_bytes())
def git(*args):return subprocess.check_output(['git','-C',str(REPO),*args])
def utc(s):return datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()
def digest(raw):return hashlib.sha256(raw).hexdigest()

def audit():
    release=read('release-49.6');tag=read('release-tag-ref');asset=read('office-dmg-asset')
    require(release['id']==468767133 and release['tag_name']=='v2026.49.6' and release['target_commitish']==SOURCE,'Wrong released source')
    require(release['draft'] is False and release['prerelease'] is False and release['published_at'],'Not the observed public stable release')
    annotated=read('annotated-release-tag')
    require(tag['ref']=='refs/tags/v2026.49.6' and tag['object']['type']=='tag' and tag['object']['sha']==annotated['sha']=='90eb99baa5a25eea341eb739e3daa940404b0651','Wrong annotated tag object')
    require(annotated['tag']=='v2026.49.6' and annotated['object']=={'sha':SOURCE,'type':'commit','url':'https://api.github.com/repos/OpenAEC-Foundation/open-office-studio/git/commits/'+SOURCE},'Wrong immutable peeled tag target')
    require(git('rev-parse',SOURCE+'^{tree}').decode().strip()==TREE,'Wrong canonical release tree')
    for candidate in [asset,*[a for a in release['assets'] if a['id']==830794952]]:
        require(candidate['id']==830794952 and candidate['name']=='Open.Office.Studio_2026.49.6_aarch64.dmg','Wrong exact Office download')
        require(candidate['size']==74639643 and candidate['digest']=='sha256:'+SHA and candidate['state']=='uploaded','Wrong Office byte metadata')
        require(candidate['browser_download_url']=='https://github.com/OpenAEC-Foundation/open-office-studio/releases/download/v2026.49.6/Open.Office.Studio_2026.49.6_aarch64.dmg','Wrong public download URL')
    require(len([a for a in release['assets'] if a['id']==830794952])==1 and len([a for a in release['assets'] if a['name']==asset['name']])==1,'Duplicate/missing Office asset')
    studios=json.loads(git('show',SOURCE+':assets/studios.json'))
    expected_names={s['naam'].replace(' ','.')+'_2026.49.6_aarch64.dmg' for s in studios}
    require(len(studios)==len(expected_names)==7 and {a['name'] for a in release['assets'] if a['name'].endswith('.dmg')}==expected_names,'Released seven-product Mac coverage differs from actual registry')
    run=read('producer-run');jobs=read('producer-jobs');artifacts=read('producer-artifacts')
    require(run['id']==47271903268 and run['head_sha']==SOURCE and run['run_attempt']==1 and run['event']=='push' and run['path']=='.github/workflows/release.yml' and run['conclusion']=='success','Wrong producer source/attempt/workflow/result')
    require(run['repository']['full_name']=='OpenAEC-Foundation/open-office-studio','Foreign producer')
    require(jobs['total_count']<=100 and artifacts['total_count']<=100,'Unqualified API pagination')
    mac=[j for j in jobs['jobs'] if j['id']==144837109283]
    require(len(mac)==1 and mac[0]['conclusion']=='success' and mac[0]['run_id']==run['id'] and mac[0]['run_attempt']==1,'Own Mac job not uniquely successful')
    mac=mac[0]
    def step(name):
        matches=[s for s in mac['steps'] if s['name']==name]
        require(len(matches)==1 and matches[0]['conclusion']=='success','Missing successful producer step: '+name)
        return matches[0]
    gates=[step(n) for n in ['Ondertekening beschikbaar','Pakket bouwen (macOS, ondertekend en genotariseerd)','DMG-inhoud en ondertekening controleren (macOS)','Writer, Spreadsheet en Presentation bewerken, opslaan en heropenen']]
    require(next(s for s in mac['steps'] if s['name']=='Pakket bouwen (onondertekend)')['conclusion']=='skipped','Unsigned build must not substitute for signed producer')
    upload=step('Run actions/upload-artifact@v4')
    parent=[a for a in artifacts['artifacts'] if a['name']=='uitgave-macOS']
    require(len(parent)==1,'Ambiguous producer Mac artifact');parent=parent[0]
    require(parent['id']==15813724188 and parent['size_in_bytes']==486711572 and parent['digest']=='sha256:c246dcb5dd5e4dbd6775f24af8c41a6cfeb2c4028f2e7737fc6bb6a435bb0e97' and parent['expired'] is False,'Wrong producer parent metadata')
    require(parent['workflow_run']['id']==run['id'] and parent['workflow_run']['head_sha']==SOURCE,'Wrong parent source')
    require(max(utc(s['completed_at']) for s in gates)<=utc(upload['started_at'])<=utc(upload['completed_at'])<=utc(mac['completed_at']),'Invalid own producer gate/upload interval')
    require(utc(upload['started_at'])<=utc(parent['created_at'])<=utc(mac['completed_at']),'Artifact outside its own upload/job interval')
    sources=json.loads((HERE/'source-hashes.json').read_bytes())
    for row in sources:
        raw=git('show',row['commit']+':'+row['path'])
        require(len(raw)==row['bytes'] and digest(raw)==row['sha256'],'Changed canonical source reference: '+row['path'])
    return {'status':'OFFICIAL_METADATA_AND_CANONICAL_SOURCE_QUALIFIED_ONLY',
      'source':SOURCE,'tree':TREE,'version':'2026.49.6','releaseId':release['id'],'producerRun':run['id'],'attempt':1,'macJob':mac['id'],
      'publicAsset':{'id':asset['id'],'name':asset['name'],'bytes':asset['size'],'sha256':SHA},
      'sourceReferencesVerified':len(sources),'publicMacInstallerNamesQualified':len(expected_names),
      'annotatedTagObject':annotated['sha'],'tagSignatureVerification':annotated['verification'],
      'producerMacSigningSteps':'SUCCESS observed in API; command semantics checked in exact source',
      'nativeUIAcceptance':False,'packageBytesDownloaded':0,'actualBundleCodesignRead':False,'SwiftCompiled':False,
      'limits':['No local whole DMG, Info/MachO/inventory/Team/entitlement or notarization-ticket observation.',
        'Producer engine test is Node/WASM, not native edit/save/fullquit/newPID evidence.',
        'Signed/notarized step success and public release metadata are not substituted for future actual bundle checks.',
        'Old C3/unsealed-CI scopes and historical native passes confer no authority on this release.']}

if __name__=='__main__':
    print(json.dumps(audit(),indent=2))
