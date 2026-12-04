"""Create-new signed Ubuntu sources and caches. This module never executes APT."""
import hashlib,json,pathlib,re,stat
sha=lambda b:hashlib.sha256(b).hexdigest()

def sources_for(base):
    keyring=(base/'ubuntu-archive-keyring.gpg').as_posix()
    return ''.join('deb [arch=amd64 signed-by='+keyring+'] '+uri+' '+suite+' main restricted universe multiverse\n' for uri,suite in [('https://archive.ubuntu.com/ubuntu','jammy'),('https://archive.ubuntu.com/ubuntu','jammy-updates'),('https://security.ubuntu.com/ubuntu','jammy-security')]).encode()

def render(values):return ''.join(key+' "'+value+'";\n' for key,value in values.items()).encode()

def create_scope(work,nonce,keyring):
    assert re.fullmatch('[0-9a-f]{32}',nonce) and isinstance(keyring,bytes) and keyring
    work=pathlib.Path(work).resolve();assert work.is_dir() and not work.is_symlink()
    base=work/('apt-'+nonce);base.mkdir(mode=0o755,exist_ok=False)
    directories=['sourceparts','configparts','preferencesparts','trustedparts','authparts','state','state/lists','cache','cache/archives','log']
    for name in directories:(base/name).mkdir(mode=0o755)
    files={'empty-main.conf':b'','preferences':b'','auth.conf':b'','state/extended_states':b'','ubuntu-archive-keyring.gpg':keyring}
    path=lambda name:(base/name).as_posix()
    values={'Dir::Etc':base.as_posix(),'Dir::Etc::parts':path('configparts'),'Dir::Etc::main':path('empty-main.conf'),'Dir::Etc::sourcelist':path('sources.list'),'Dir::Etc::sourceparts':path('sourceparts'),'Dir::Etc::preferences':path('preferences'),'Dir::Etc::preferencesparts':path('preferencesparts'),'Dir::Etc::trusted':path('ubuntu-archive-keyring.gpg'),'Dir::Etc::trustedparts':path('trustedparts'),'Dir::Etc::netrc':path('auth.conf'),'Dir::Etc::netrcparts':path('authparts'),'Dir::State':path('state'),'Dir::State::status':'/var/lib/dpkg/status','Dir::State::extended_states':path('state/extended_states'),'Dir::State::lists':path('state/lists'),'Dir::Cache':path('cache'),'Dir::Cache::archives':path('cache/archives'),'Dir::Cache::pkgcache':path('cache/pkgcache.bin'),'Dir::Cache::srcpkgcache':path('cache/srcpkgcache.bin'),'Dir::Log':path('log'),'Dir::Log::Terminal':path('log/term.log'),'Dir::Log::History':path('log/history.log'),'APT::Architecture':'amd64','APT::Get::AllowUnauthenticated':'false','APT::Get::Fix-Broken':'false','APT::Get::Fix-Missing':'false','Acquire::AllowInsecureRepositories':'false','Acquire::AllowWeakRepositories':'false','Acquire::AllowDowngradeToInsecureRepositories':'false','Acquire::Check-Date':'true','Acquire::Check-Valid-Until':'true','Acquire::https::Verify-Peer':'true','Acquire::https::Verify-Host':'true','Acquire::Languages':'none','APT::Update::Error-Mode':'any'}
    for key,value in values.items():assert not any(c in value for c in ['"','\\','\n','\r']),key
    files['sources.list']=sources_for(base);files['bootstrap.conf']=render(values)
    for name,data in files.items():
        with (base/name).open('xb') as f:f.write(data)
        (base/name).chmod(0o644)
    empty=['sourceparts','configparts','preferencesparts','trustedparts','authparts']
    static={name:sha(data) for name,data in files.items() if name!='state/extended_states'}
    result={'schema':'issue403-owned-apt-v1','work':str(work),'nonce':nonce,'base':str(base),'config':path('bootstrap.conf'),'values':values,'static':static,'emptyDirectories':empty,'initialListsAndArchivesEmpty':not list((base/'state/lists').iterdir()) and not list((base/'cache/archives').iterdir()),'globalStatusOnly':'/var/lib/dpkg/status','globalSourceMutation':False}
    assert result['initialListsAndArchivesEmpty'];verify_scope(result);return result

def verify_scope(scope):
    base=pathlib.Path(scope['base']).resolve();assert base.is_dir() and not pathlib.Path(scope['base']).is_symlink()
    assert re.fullmatch('[0-9a-f]{32}',scope['nonce']) and base==pathlib.Path(scope['work']).resolve()/('apt-'+scope['nonce'])
    assert (base/'bootstrap.conf').read_bytes()==render(scope['values']) and (base/'sources.list').read_bytes()==sources_for(base),'changed config/argv source binding'
    for name,digest in scope['static'].items():
        p=base/name;assert p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(base) and sha(p.read_bytes())==digest,name
    for name in scope['emptyDirectories']:
        p=base/name;assert p.is_dir() and not p.is_symlink() and not list(p.iterdir()),name
    for name in ['state/lists','cache','cache/archives','log']:assert (base/name).is_dir() and not (base/name).is_symlink()

def apt_argv(scope,tool,args):
    verify_scope(scope);assert (tool,args[0]) in [('apt-get','update'),('apt-get','install'),('apt-cache','policy'),('apt-config','dump')]
    if tool=='apt-get' and args[0]=='install':assert args[:3]==['install','-y','--no-install-recommends'] and len(args)>3 and all(re.fullmatch('[a-z0-9][a-z0-9+.-]*',p) for p in args[3:])
    elif tool=='apt-cache':assert len(args)>1 and all(re.fullmatch('[a-z0-9][a-z0-9+.-]*',p) for p in args[1:])
    else:assert len(args)==1
    result=['env','APT_CONFIG='+scope['config'],'DEBIAN_FRONTEND=noninteractive',tool,'-c',scope['config']]
    for key,value in scope['values'].items():result+=['-o',key+'='+value]
    return result+args

def verify_dump(scope,raw):
    verify_scope(scope);actual={}
    for key,value in re.findall(r'^([^\s]+) "([^"\n]*)";$',raw.decode('utf-8'),re.M):actual.setdefault(key.lower(),[]).append(value)
    for key,value in scope['values'].items():
        if key=='Acquire::Languages':
            assert value=='none' and actual.get(key.lower())==[''],key
            children={k:v for k,v in actual.items() if k.startswith(key.lower()+'::')}
            assert children=={'acquire::languages::':['none']},'unexpected Languages subtree'
        else:assert actual.get(key.lower())==[value],key

def lists_inventory(scope):
    verify_scope(scope);root=pathlib.Path(scope['base'])/'state/lists';result={}
    for p in root.rglob('*'):
        assert not p.is_symlink(),str(p)
        if p.is_file():result[p.relative_to(root).as_posix()]={'bytes':p.stat().st_size,'sha256':sha(p.read_bytes())}
    return result

def retain_static(scope,out):
    verify_scope(scope);out=pathlib.Path(out);out.mkdir(exist_ok=False)
    for name in scope['static']:
        p=out/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes((pathlib.Path(scope['base'])/name).read_bytes())
    (out/'binding.json').write_text(json.dumps(scope,indent=2)+'\n')

if __name__=='__main__':
    import argparse
    p=argparse.ArgumentParser();p.add_argument('--scope',type=pathlib.Path,required=True);a=p.parse_args();print(json.dumps(lists_inventory(json.loads(a.scope.read_bytes())),sort_keys=True))
