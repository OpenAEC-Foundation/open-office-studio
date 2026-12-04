"""Offline parsing only of the one retained official publication/package; no dpkg or scripts."""
import hashlib,html,io,pathlib,re,tarfile
from trust import POLICY
sha=lambda b:hashlib.sha256(b).hexdigest()
def qualify(page,data):
    assert len(page)<262144 and sha(page)==POLICY['publicationSha256']
    text=' '.join(html.unescape(re.sub('<[^>]+>',' ',page.decode('utf-8'))).split())
    assert 'ubuntu-keyring_2021.03.26_all.deb' in text
    assert re.search(r'SHA256 checksum ([0-9a-f]{64})',text)[1]==POLICY['packageSha256']==sha(data)
    assert int(re.search(r'Exact Size ([0-9]+) Byte',text)[1])==len(data)==POLICY['packageBytes']
    assert data[:8]==b'!<arch>\n';offset=8;members={}
    while offset<len(data):
        header=data[offset:offset+60];assert len(header)==60 and header[58:]==b'`\n';name=header[:16].decode().strip().rstrip('/');length=int(header[48:58]);start=offset+60;body=data[start:start+length];assert len(body)==length and name not in members;members[name]=body;offset=start+length+length%2
    assert offset==len(data) and set(members)=={'debian-binary','control.tar.xz','data.tar.xz'} and members['debian-binary']==b'2.0\n'
    with tarfile.open(fileobj=io.BytesIO(members['control.tar.xz']),mode='r:xz') as archive:
        files=[m for m in archive if m.isfile() and m.name.lstrip('./')=='control'];assert len(files)==1;control=archive.extractfile(files[0]).read().decode()
    for key,value in [('Package','ubuntu-keyring'),('Version','2021.03.26'),('Architecture','all')]:assert re.search('^'+key+': '+re.escape(value)+'$',control,re.M)
    with tarfile.open(fileobj=io.BytesIO(members['data.tar.xz']),mode='r:xz') as archive:
        files=[m for m in archive if m.name.lstrip('./')==POLICY['payloadPath']];assert len(files)==1;m=files[0];assert m.isfile() and m.mode==0o644 and m.uid==m.gid==0 and m.size==POLICY['payloadBytes'];raw=archive.extractfile(m).read();assert sha(raw)==POLICY['payloadSha256']
    return raw
if __name__=='__main__':
    raw=pathlib.Path(__file__).parent/'official-ubuntu';data=qualify((raw/'publication.html').read_bytes(),(raw/'ubuntu-keyring_2021.03.26_all.deb').read_bytes());print('QUALIFIED_OFFICIAL_PACKAGE_PAYLOAD',len(data),sha(data),'NO_EXECUTION')
