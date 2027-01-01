"""Ensaio opcional do receptor real em pasta local. Requer Python 3.11+ e 3 GiB livres."""
import hashlib
import io
import json
import runpy
import shutil
import sys
import tempfile
import types
from pathlib import Path

if sys.platform == 'win32':
    sys.modules['fcntl'] = types.SimpleNamespace()
run = runpy.run_path('infra/receive.py')['run']
with tempfile.TemporaryDirectory(prefix='verao-cota-') as tmp:
    root = Path(tmp)
    if shutil.disk_usage(root).free < 3 << 30:
        raise SystemExit('Libere 3 GiB para o ensaio')
    releases = root / 'releases'
    releases.mkdir()
    run.__globals__.update(ROOT=root, RELEASES=releases, CURRENT=root / 'current',
                           capacity=lambda: dict(freeBytes=32 << 30, reserveBytes=2 << 30,
                                                 freeInodes=1_000_000))
    names = ['index.html', 'guias/verao-sc.pdf', 'guias/parques-aquaticos.pdf']
    names.extend('fotos/%02d.webp' % i for i in range(16))
    def content(i):
        return bytes([i + 1]) * (512 if not i else 60 * 1024 * 1024)

    files = []
    for i, name in enumerate(names):
        data = content(i)
        files.append(dict(path=name, hash=hashlib.sha256(data).hexdigest(), size=len(data)))
        del data
    rev = run.__globals__['identity']([(f['path'], f['hash']) for f in files])[:16]
    body = json.dumps(dict(files=files)).encode()
    plan = json.loads(run('plan ' + rev + ' none', io.BytesIO(body)))
    assert plan['transferBytes'] == plan['bytes'] > 1 << 30
    for i, f in enumerate(files):
        buf = io.BytesIO()
        buf.write(('%d %s\n' % (f['size'], f['hash'])).encode())
        buf.write(content(i))
        buf.write(b'END\n')
        buf.seek(0)
        assert run('send ' + rev, buf) == rev
        buf.close()
    assert not json.loads(run('plan ' + rev + ' none', io.BytesIO(body)))['missing']
    assert run('assemble ' + rev + ' none', io.BytesIO()) == rev
    assert run('verify ' + rev, io.BytesIO()) == rev
    assert run('status', io.BytesIO()) == 'none'
    print(plan['transferBytes'], 'bytes em', len(files), 'lotes locais. Montagem e hashes conferidos.')
