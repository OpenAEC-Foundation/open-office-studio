"""Leescontrole van drie afgekeurde eigen opnamen; wijzigt geen bestanden."""
from pathlib import Path
import gzip
import hashlib
import json
import tarfile

root = Path.cwd()
verslag = json.loads((root / 'docs/tests/2026-12-04-writer-afgekeurde-opnamen-compressie.json').read_text())
sha = lambda data: hashlib.sha256(data).hexdigest()
assert verslag['alleen_eigen_expliciet_afgekeurde_opnamen']
assert len(verslag['opnamen']) == 3
archieven = {}
for opname in verslag['opnamen']:
    origineel = root / opname['oorspronkelijk_pad']
    gecomprimeerd = root / opname['gzip_pad']
    assert origineel.name == 'rapport.json'
    assert gecomprimeerd == origineel.with_name('rapport.json.gz')
    data = gecomprimeerd.read_bytes()
    assert len(data) == opname['gzip_bytes'] and sha(data) == opname['gzip_sha256']
    hersteld = gzip.decompress(data)
    assert len(hersteld) == opname['bytes'] and sha(hersteld) == opname['sha256']
    # Een eventueel later teruggezette werkkopie moet ook exact blijven.
    if origineel.exists():
        assert origineel.read_bytes() == hersteld
    archief = root / opname['archief']
    if archief not in archieven:
        archieven[archief] = sha(archief.read_bytes())
    assert archieven[archief] == opname['archief_sha256']
    with tarfile.open(archief) as tar:
        inhoud = json.load(tar.extractfile('inhoud-sha256.json'))
        lid = opname['oorspronkelijk_pad']
        assert inhoud[lid]['sha256'] == opname['sha256']
        assert tar.extractfile(lid).read() == hersteld
assert verslag['netto_bestandsbytes_bespaard'] == sum(x['bytes'] - x['gzip_bytes'] for x in verslag['opnamen'])
print('Drie gzip-opnamen exact terugleesbaar en bytegelijk aan de ongewijzigde bewijsarchieven.')
print('Bespaarde bestandsbytes:', verslag['netto_bestandsbytes_bespaard'])
