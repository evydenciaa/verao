"""Comando forçado do Verão SC. Uso por SSH sem terminal e sem shell interativo."""
import fcntl
import hashlib
import json
import os
import re
import sys
import tempfile
from pathlib import Path

ROOT = Path('/srv/verao-sc')
RELEASES = ROOT / 'releases'
CURRENT = ROOT / 'current'
ID = r'[a-f0-9]{16}'


def require(valid):
    if not valid:
        raise ValueError('operação inválida')


def current():
    if not CURRENT.is_symlink():
        require(not CURRENT.exists())
        return 'none'
    target = CURRENT.readlink()
    require(target.parent == RELEASES and re.fullmatch(ID, target.name))
    return target.name


def verify(folder, expected):
    files = []
    for item in sorted(folder.rglob('*'), key=lambda f: f.relative_to(folder).as_posix()):
        require(not item.is_symlink())
        if item.is_file():
            with item.open('rb') as f:
                files.append([item.relative_to(folder).as_posix(), hashlib.file_digest(f, 'sha256').hexdigest()])
    for name in ['index.html', 'guias/verao-sc.pdf', 'guias/parques-aquaticos.pdf']:
        require((folder / name).is_file())
    manifest = json.dumps(files, separators=(',', ':')).encode()
    require(hashlib.sha256(manifest).hexdigest()[:16] == expected)


def upload(stream, version):
    final = RELEASES / version
    require(not final.exists())
    remaining = 1024**3
    with tempfile.TemporaryDirectory(dir=RELEASES) as tmp:
        work = Path(tmp)
        for _ in range(10001):
            line = stream.readline(550)
            if line == b'END\n':
                break
            match = re.fullmatch(rb'(\d{1,10}) ([-a-zA-Z0-9_./]{1,500})\n', line)
            require(match)
            size, name = int(match[1]), match[2].decode('ascii')
            require(all(part and not part.startswith('.') for part in name.split('/')))
            require(Path(name).suffix in {'.html', '.txt', '.xml', '.svg', '.woff2', '.js',
                                          '.css', '.webp', '.pdf', '.png', '.ico', '.jpg'})
            remaining -= size
            require(0 < size <= 100_000_000 and remaining >= 0)
            dest = work / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            with dest.open('xb') as out:
                while size:
                    chunk = stream.read(min(1 << 20, size))
                    require(chunk)
                    out.write(chunk)
                    size -= len(chunk)
        else:
            raise ValueError('limite de arquivos')
        verify(work, version)
        work.chmod(0o755)
        work.rename(final)


def run(command, stream):
    if command == 'status':
        return current()
    match = re.fullmatch(rf'(put|verify) ({ID})', command)
    if match:
        action, version = match.groups()
        if action == 'put':
            upload(stream, version)
        else:
            verify(RELEASES / version, version)
        return version
    change = re.fullmatch(rf'activate ({ID}|none) ({ID}|none)', command)
    require(change)
    version, previous = change.groups()
    require(current() == previous)
    if version == 'none':
        require(previous != 'none')
        CURRENT.unlink()
    else:
        verify(RELEASES / version, version)
        with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
            link = Path(tmp) / 'next'
            link.symlink_to(RELEASES / version)
            link.replace(CURRENT)
    return current()


if __name__ == '__main__':
    os.umask(0o022)
    try:
        with (ROOT / '.publish.lock').open('a') as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            print(run(os.environ.get('SSH_ORIGINAL_COMMAND', ''), sys.stdin.buffer))
    except (OSError, ValueError):
        sys.exit('Operação recusada ou revisão inválida.')
