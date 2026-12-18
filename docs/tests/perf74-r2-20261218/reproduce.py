"""Reproduce the exact Linux fixture from the existing generator; no browser or WASM."""
from hashlib import sha256
from pathlib import Path
import struct
import subprocess
import sys
from zipfile import ZipFile

out = Path('.local/proof74/fixture')
subprocess.run([sys.executable, 'scripts/maak-rekenbladprestatie.py', str(out)], check=True)
source = out / '100k-rijen-30-kolommen.xlsx'
data = bytearray(source.read_bytes())
with ZipFile(source) as workbook:
    offset = workbook.start_dir
    for part in workbook.infolist():
        assert data[offset:offset+4] == b'PK\x01\x02'
        assert data[offset+5] == part.create_system and part.create_system in (0, 3)
        # Platform byte of the central directory's "version made by" field.
        data[offset+5] = 3
        offset += 46 + sum(struct.unpack_from('<HHH', data, offset+28))
expected = '73ca1c568aca5cca41ff71870c75502a3474abcba4d7d33af484583049849df8'
if sha256(data).hexdigest() != expected:
    raise ValueError('Different fixture bytes; stop before the production guard test')
(out / 'runner.xlsx').write_bytes(data)
print('Verified R2 input', expected)
