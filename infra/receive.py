"""Comando forçado do Verão SC. Uso por SSH sem terminal e sem shell interativo."""
import errno
import fcntl
import hashlib
import json
import os
import re
import shutil
import signal
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path('/srv/verao-sc')
RELEASES = ROOT / 'releases'
CURRENT = ROOT / 'current'
ID = r'[a-f0-9]{16}'
HASH = r'[a-f0-9]{64}'
REQUIRED = {'index.html', 'guias/verao-sc.pdf', 'guias/parques-aquaticos.pdf'}
EXTENSIONS = {'.html', '.txt', '.xml', '.svg', '.woff2', '.js', '.css', '.webp',
              '.pdf', '.png', '.ico', '.jpg'}
MAX_FILES = 10_000
MAX_FILE = 100_000_000
MAX_BYTES = 8 << 30
MAX_MANIFEST = 64 << 20
MAX_BLOCKS = 750_000
MAX_BATCH = 128 << 20
MAX_ITEMS = 65_536
MAX_SESSIONS = 4
TTL = 48 * 3600
RETAIN = 3
GEAR = tuple(int.from_bytes(hashlib.sha256(bytes([i])).digest()[:4], 'little')
             for i in range(256))


def require(valid, message='operação inválida'):
    if not valid:
        raise ValueError(message)


def compact(data):
    return json.dumps(data, separators=(',', ':'))


def digest(data):
    return hashlib.sha256(data).hexdigest()


def checksum(path):
    require(not path.is_symlink() and path.is_file())
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def unique(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs))
    return obj


def save(path, data):
    require(not path.is_symlink())
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        tmpfile = Path(tmp) / 'data'
        with tmpfile.open('x', encoding='ascii') as f:
            f.write(compact(data))
            f.flush()
            os.fsync(f.fileno())
        tmpfile.replace(path)


def private():
    control = ROOT / '.transfer'
    require(not control.is_symlink() and not RELEASES.is_symlink())
    return control


def session(version):
    folder = private() / version
    require(not folder.is_symlink())
    return folder


def current():
    if not CURRENT.is_symlink():
        require(not CURRENT.exists())
        return 'none'
    target = CURRENT.readlink()
    require(target.parent == RELEASES and re.fullmatch(ID, target.name))
    require(not target.is_symlink() and target.is_dir())
    return target.name


def history():
    path = private() / 'history.json'
    require(not path.is_symlink())
    state = json.loads(path.read_bytes()) if path.exists() else {'history': [], 'gc': []}
    for key in ['history', 'gc']:
        require(all(re.fullmatch(ID, rev) for rev in state[key]))
    pending = state.get('pending')
    # A queda entre o diário e a troca, ou no fim de uma reversão, deixa a base ativa.
    if pending and current() == pending['base']:
        state.pop('pending')
    return state


def write_history(state):
    private().mkdir(mode=0o700, exist_ok=True)
    save(private() / 'history.json', state)


def capacity():
    disk = shutil.disk_usage(ROOT)
    free = disk.free
    reserve = max(2 << 30, disk.total // 10)
    inodes = None
    if hasattr(os, 'statvfs'):
        info = os.statvfs(ROOT)
        if info.f_files:
            inodes = info.f_favail
    return dict(freeBytes=free, reserveBytes=reserve, freeInodes=inodes)


def enough(space, size, count):
    return (space['freeBytes'] >= size + space['reserveBytes']
            and (space['freeInodes'] is None or space['freeInodes'] >= count + 10_000))


def room(size, count):
    require(enough(capacity(), size, count), 'espaço ou inodes insuficientes')


def safe_name(name):
    require(isinstance(name, str) and re.fullmatch(r'[-a-zA-Z0-9_./]{1,500}', name))
    require(all(part and len(part) <= 255 and not part.startswith('.') for part in name.split('/')))
    require(Path(name).suffix in EXTENSIONS)


def identity(pairs):
    return digest(compact(sorted(pairs)).encode())


def verify(folder, expected, files=None):
    require(not folder.is_symlink() and folder.is_dir())
    actual = {}
    for item in folder.rglob('*'):
        require(not item.is_symlink())
        if item.is_dir():
            continue
        name = item.relative_to(folder).as_posix()
        safe_name(name)
        require(len(actual) < MAX_FILES and item.is_file())
        size = item.stat().st_size
        require(0 < size <= MAX_FILE)
        actual[name] = (checksum(item), size)
    require(REQUIRED <= actual.keys() and sum(s for _, s in actual.values()) <= MAX_BYTES)
    require(identity([(k, h) for k, (h, _) in actual.items()])[:16] == expected)
    if files is not None:
        require(actual == {f['path']: (f['hash'], f['size']) for f in files})
    return actual


def parse_manifest(stream, version):
    raw = stream.read(MAX_MANIFEST + 1)
    require(0 < len(raw) <= MAX_MANIFEST)
    data = json.loads(raw.decode('ascii'), object_pairs_hook=unique)
    require(isinstance(data, dict) and set(data) == {'files'})
    files = data['files']
    require(type(files) is list and 3 <= len(files) <= MAX_FILES)
    sizes, paths, recipes = {}, set(), {}
    total = refs = 0
    for f in files:
        require(type(f) is dict and set(f) in ({'path', 'hash', 'size'},
                                               {'path', 'hash', 'size', 'blocks'}))
        name, h, size = f['path'], f['hash'], f['size']
        safe_name(name)
        require(name not in paths and type(size) is int and 0 < size <= MAX_FILE)
        require(re.fullmatch(HASH, h) and sizes.setdefault(h, size) == size)
        paths.add(name)
        total += size
        require(total <= MAX_BYTES)
        if 'blocks' in f:
            blocks = f['blocks']
            require(name.endswith('.pdf') and type(blocks) is list and blocks)
            refs += len(blocks)
            require(refs <= MAX_BLOCKS)
            length = 0
            for i, block in enumerate(blocks):
                require(type(block) is list and len(block) == 2)
                key, n = block
                require(re.fullmatch(HASH, key) and type(n) is int and 0 < n <= 65536)
                require(n >= 4096 or i == len(blocks) - 1)
                require(sizes.setdefault(key, n) == n)
                length += n
            require(length == size and recipes.setdefault(h, blocks) == blocks)
    require(REQUIRED <= paths)
    for path in paths:
        require(not any(p.as_posix() in paths for p in Path(path).parents))
    files.sort(key=lambda f: f['path'])
    fingerprint = identity([(f['path'], f['hash']) for f in files])
    require(fingerprint[:16] == version, 'identidade da revisão divergente')
    return files, total, fingerprint


def split_pdf(path):
    # gear-v1: SHA-256 de um byte, UInt32LE. O primeiro teste é no índice 4095.
    data = path.read_bytes()
    start = 0
    while start < len(data):
        end = min(start + 65536, len(data))
        value = 0
        for i in range(start + 4095, end):
            value = ((value << 1) + GEAR[data[i]]) & 16383
            if not value:
                end = i + 1
                break
        yield [digest(data[start:end]), end - start]
        start = end


def block_map(version):
    return private() / (version + '.gear1.json')


def seed_history(versions, index_count=RETAIN):
    """Importação administrativa única, fora do protocolo SSH e sob a mesma trava."""
    with (ROOT / '.publish.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        require(1 <= len(versions) <= 64 and len(set(versions)) == len(versions))
        require(0 <= index_count <= RETAIN)
        require(versions[0] == current() and not (private() / 'history.json').exists())
        private().mkdir(mode=0o700, exist_ok=True)
        cached = {}
        for i, version in enumerate(versions):
            require(re.fullmatch(ID, version))
            folder = RELEASES / version
            index = {}
            for name, (h, _) in verify(folder, version).items():
                path = folder / name
                if os.name == 'posix':
                    path.chmod(0o444)
                if i < index_count and name.endswith('.pdf'):
                    if h not in cached:
                        cached[h] = list(split_pdf(path))
                    index[h] = cached[h]
            save(block_map(version), index)
        write_history(dict(history=versions, gc=[]))


def inventory(base, files):
    """Somente cópias verificadas do site, jamais diretórios arbitrários de releases."""
    hashes = {f['hash'] for f in files}
    parts = {h for f in files for h, _ in f.get('blocks', [])}
    whole, blocks, previous = {}, {}, {}
    for rev in dict.fromkeys([base, *history()['history'][:RETAIN]]):
        if rev == 'none':
            continue
        folder = RELEASES / rev
        known = verify(folder, rev)
        if rev == base:
            previous = known
        index = {}
        if parts:
            path = block_map(rev)
            require(not path.is_symlink())
            if path.exists():
                index = json.loads(path.read_bytes())
        for name, (h, size) in known.items():
            path = folder / name
            if h in hashes or h in parts:
                whole.setdefault(h, (path, 0, size))
            if parts and name.endswith('.pdf'):
                offset = 0
                for key, n in index.get(h, []):
                    if key in parts:
                        blocks.setdefault(key, (path, offset, n))
                    offset += n
    return previous, whole, blocks


def wants(files, whole):
    needed = {}
    for f in files:
        if f['hash'] not in whole:
            needed.update(f.get('blocks', [[f['hash'], f['size']]]))
    return {key: n for key, n in needed.items() if key not in whole}


def load_session(version):
    path = session(version) / 'session.json'
    require(not path.is_symlink() and path.is_file())
    state = json.loads(path.read_bytes())
    require(state['protocol'] == 2 and state['id'] == version)
    return state


def sessions():
    if private().is_dir():
        for item in private().iterdir():
            if re.fullmatch(ID, item.name) and not item.is_symlink() and item.is_dir():
                data = item / 'session.json'
                if data.is_file() and not data.is_symlink():
                    yield item, load_session(item.name), time.time() - item.stat().st_mtime > TTL


def staged(folder, wanted):
    for key, n in wanted.items():
        path = folder / key
        require(not path.is_symlink())
        if path.exists():
            if path.stat().st_size == n and checksum(path) == key:
                yield key, (path, 0, n)


def retained(state, version, base):
    order = [version, base, *state['history']]
    return list(dict.fromkeys(i for i in order if i != 'none'))[:RETAIN]


def plan(stream, version, base, persist):
    files, total, fingerprint = parse_manifest(stream, version)
    state = history()
    active = current()
    pending = state.get('pending')
    require(active == base or active == version, 'origem mudou')
    if persist:
        require(not pending or pending == {'id': version, 'base': base}, 'troca sem confirmação')
    final = RELEASES / version
    require(not final.is_symlink())
    assembled = final.exists()
    if assembled:
        verify(final, version, files)
    if active == version:
        previous = {f['path']: (f['hash'], f['size']) for f in files}
        whole, blocks = {}, {}
    else:
        previous, whole, blocks = inventory(base, files)
    folder = session(version)
    needed = {} if assembled else wants(files, whole)
    if (folder / 'session.json').exists():
        old = load_session(version)
        require(old['fingerprint'] == fingerprint)
    elif folder.exists():
        require(not any(folder.iterdir()))
    ready = dict(staged(folder, needed))
    missing = {h: n for h, n in needed.items() if h not in blocks and h not in ready}
    transfer = sum(missing.values())
    # Limite superior com cópias independentes, inclusive se um link físico falhar.
    count = len(files) + len(missing) + len({p for f in files for p in Path(f['path']).parents})
    required = 0 if assembled else (total + transfer + 4096 * count
                                      + len(compact(files)) * 3 + len(missing) * 80 + (1 << 20))
    space = capacity()
    fits = assembled or enough(space, required, count)
    if persist and not assembled:
        require(fits, 'espaço ou inodes insuficientes')
        private().mkdir(mode=0o700, exist_ok=True)
        others = list(sessions())
        require(sum(item != folder and not expired for item, _, expired in others) < MAX_SESSIONS)
        for item, info, expired in others:
            if expired and item != folder and item.name != active:
                shutil.rmtree(item)
        folder.mkdir(mode=0o700, exist_ok=True)
        accepted = {**missing, **{h: needed[h] for h in ready}}
        save(folder / 'session.json', dict(protocol=2, id=version, base=base,
                                          fingerprint=fingerprint, files=files, missing=accepted))
    paths = {f['path'] for f in files}
    changed = sum(f['path'] in previous and previous[f['path']][0] != f['hash'] for f in files)
    new = len(paths - previous.keys())
    keep = retained(state, version, base)
    return compact(dict(id=version, base=base, fingerprint=fingerprint, missing=list(missing),
                        bytes=total, transferBytes=transfer, files=len(files),
                        added=new, changed=changed, reused=len(files) - changed - new,
                        removed=len(previous.keys() - paths), assembled=assembled, active=active == version,
                        requiredBytes=required, requiredInodes=count, fits=fits, **space,
                        wouldRemove=[v for v in state['history'] if v not in keep]))


def copy_bytes(stream, out, size):
    while size:
        chunk = stream.read(min(1 << 20, size))
        require(chunk, 'envio interrompido')
        out.write(chunk)
        size -= len(chunk)


def send(stream, version):
    folder = session(version)
    state = load_session(version)
    require(current() in (state['base'], version), 'origem mudou')
    seen = set()
    total = 0
    for _ in range(MAX_ITEMS + 1):
        line = stream.readline(96)
        if line == b'END\n':
            return version
        match = re.fullmatch(rb'(\d{1,10}) ([a-f0-9]{64})\n', line)
        require(match and len(seen) < MAX_ITEMS)
        size, key = int(match[1]), match[2].decode('ascii')
        total += size
        require(key not in seen and state['missing'].get(key) == size and total <= MAX_BATCH)
        seen.add(key)
        dest = folder / key
        require(not dest.is_symlink())
        if dest.exists() and checksum(dest) != key:
            dest.unlink()
        if dest.exists():
            check = hashlib.sha256()
            while size:
                chunk = stream.read(min(1 << 20, size))
                require(chunk)
                check.update(chunk)
                size -= len(chunk)
            require(check.hexdigest() == key)
            continue
        room(size + 4096, 2)
        with tempfile.NamedTemporaryFile(dir=folder, delete=False) as out:
            tmp = Path(out.name)
            try:
                copy_bytes(stream, out, size)
                out.close()
                require(checksum(tmp) == key, 'hash divergente')
                if os.name == 'posix':
                    tmp.chmod(0o444)
                tmp.rename(dest)
            finally:
                out.close()
                tmp.unlink(missing_ok=True)
    raise ValueError('limite de lote')


def link_or_copy(source, target):
    # Arquivos do legado sem importação podem continuar graváveis. Nunca os vincule.
    if os.name != 'posix' or not (source.stat().st_mode & 0o222):
        try:
            os.link(source, target)
            return
        except OSError as e:
            if e.errno not in (errno.EXDEV, errno.EPERM, errno.EOPNOTSUPP, errno.EMLINK):
                raise
    room(source.stat().st_size, 1)
    shutil.copyfile(source, target)
    if os.name == 'posix':
        target.chmod(0o444)


def check_parts(path, blocks):
    with path.open('rb') as pdf:
        for key, n in blocks:
            part = pdf.read(n)
            require(len(part) == n and digest(part) == key, 'bloco incorreto no PDF')
        require(not pdf.read(1))


def assemble(version, base):
    require(current() in (base, version), 'origem mudou')
    folder = session(version)
    final = RELEASES / version
    require(not final.is_symlink())
    if final.exists():
        info = load_session(version) if folder.exists() else None
        verify(final, version, info['files'] if info else None)
        return version
    info = load_session(version)
    require(info['base'] == base and not history().get('pending'))
    files = info['files']
    room(sum(f['size'] for f in files) + len(files) * 8192 + len(compact(files)), len(files) * 2)
    _, whole, blocks = inventory(base, files)
    needed = wants(files, whole)
    uploaded = dict(staged(folder, needed))
    require(needed.keys() <= (uploaded.keys() | blocks.keys()), 'envio incompleto')
    sources = {**blocks, **whole, **uploaded}
    index = {}
    built = {}
    # O índice aponta para trechos dos PDFs finais. Não há um segundo acervo de blocos.
    with tempfile.TemporaryDirectory(dir=RELEASES) as tmp:
        work = Path(tmp)
        for f in files:
            h = f['hash']
            dest = work / f['path']
            dest.parent.mkdir(parents=True, exist_ok=True)
            if h in built:
                link_or_copy(built[h], dest)
            elif h in whole or h in uploaded:
                link_or_copy(sources[h][0], dest)
            else:
                with dest.open('xb') as out:
                    for key, n in f.get('blocks', [[h, f['size']]]):
                        path, offset, length = sources[key]
                        require(n == length)
                        with path.open('rb') as source:
                            source.seek(offset)
                            part = source.read(n)
                        require(len(part) == n and digest(part) == key, 'bloco inválido')
                        out.write(part)
                if os.name == 'posix':
                    dest.chmod(0o444)
            if 'blocks' in f and h not in index:
                check_parts(dest, f['blocks'])
                index[h] = f['blocks']
            built[h] = dest
        verify(work, version, files)
        save(block_map(version), index)
        work.chmod(0o755)
        work.rename(final)
    return version


def activate(version, base):
    state = history()
    change = {'id': version, 'base': base}
    now = current()
    pending = state.get('pending')
    require(version != base)
    if now == version and (pending == change or state.get('confirmed') == change):
        return now
    require(now == base, 'origem mudou')
    undo = pending == {'id': base, 'base': version}
    require(not pending or undo, 'troca anterior ainda não confirmada')
    require(version != 'none' or undo, 'remoção da edição ativa proibida')
    if version != 'none':
        verify(RELEASES / version, version)
    if not undo and version != 'none':
        # O registro antecede a troca para que um SSH interrompido seja recuperável.
        state['pending'] = change
        write_history(state)
    if version == 'none':
        CURRENT.unlink()
    else:
        with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
            link = Path(tmp) / 'next'
            link.symlink_to(RELEASES / version)
            link.replace(CURRENT)
    if undo or version == 'none':
        state.pop('pending', None)
        write_history(state)
    return current()


def cleanup(state, version):
    protected = set(state['history'])
    report = state['cleanup']
    for folder, info, expired in list(sessions()):
        if folder.name == version or expired:
            shutil.rmtree(folder)
        else:
            protected.update([folder.name, info['base']])
    for old in list(state['gc']):
        if old in protected or old == current():
            report['skipped'].append(old)
            continue
        folder = RELEASES / old
        try:
            # Só as versões registradas, completas e novamente verificadas podem sair.
            verify(folder, old)
            require(current() == version)
            with tempfile.TemporaryDirectory(dir=RELEASES) as tmp:
                folder.rename(Path(tmp) / old)
            block_map(old).unlink(missing_ok=True)
            state['gc'].remove(old)
            report['removed'].append(old)
        except (OSError, ValueError):
            report['warning'] = True
            report['skipped'].append(old)
    known = protected | set(state['gc'])
    report['unknown'] = sum(item.name not in known for item in RELEASES.iterdir())


def confirm(version, base):
    require(current() == version)
    state = history()
    change = {'id': version, 'base': base}
    if not state.get('pending') and state.get('confirmed') == change:
        if not state.get('gc') and not state.get('cleanup', {}).get('warning'):
            return version
    else:
        require(state.get('pending') == change, 'confirmação não corresponde à troca')
    verify(RELEASES / version, version)
    keep = retained(state, version, base)
    previous = dict.fromkeys(state['history'] + state['gc'])
    state = dict(history=keep, confirmed=change, gc=[v for v in previous if v not in keep],
                 cleanup=dict(removed=[], skipped=[], warning=True))
    write_history(state)
    # Depois deste ponto uma falha de limpeza não invalida a confirmação.
    try:
        state['cleanup']['warning'] = False
        cleanup(state, version)
        write_history(state)
    except (OSError, ValueError, TypeError, KeyError):
        print('Publicação confirmada. Limpeza pendente.', file=sys.stderr)
    return version


def upload(stream, version):
    """Compatibilidade com o pacote integral do protocolo anterior."""
    final = RELEASES / version
    require(not final.exists() and not final.is_symlink())
    remaining = 1024**3
    with tempfile.TemporaryDirectory(dir=RELEASES) as tmp:
        work = Path(tmp)
        for _ in range(MAX_FILES + 1):
            line = stream.readline(550)
            if line == b'END\n':
                break
            match = re.fullmatch(rb'(\d{1,10}) ([-a-zA-Z0-9_./]{1,500})\n', line)
            require(match)
            size, name = int(match[1]), match[2].decode('ascii')
            safe_name(name)
            remaining -= size
            require(0 < size <= MAX_FILE and remaining >= 0)
            room(size, 1)
            dest = work / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            with dest.open('xb') as out:
                copy_bytes(stream, out, size)
        else:
            raise ValueError('limite de arquivos')
        verify(work, version)
        work.chmod(0o755)
        work.rename(final)


def run(command, stream):
    require(not RELEASES.is_symlink() and RELEASES.is_dir())
    if command == 'status':
        return current()
    if command == 'capabilities':
        state = history()
        return compact(dict(protocol=2, gear=1, current=current(), maxBytes=MAX_BYTES,
                            maxFileBytes=MAX_FILE, maxFiles=MAX_FILES, maxManifestBytes=MAX_MANIFEST,
                            maxBlocks=MAX_BLOCKS, maxBatchBytes=MAX_BATCH, maxBatchItems=MAX_ITEMS,
                            maxSessions=MAX_SESSIONS, sessionSeconds=TTL, retain=RETAIN,
                            pending=state.get('pending'), history=state['history'],
                            cleanup=state.get('cleanup'), **capacity()))
    match = re.fullmatch(rf'(put|verify|send) ({ID})', command)
    if match:
        action, version = match.groups()
        if action == 'put':
            upload(stream, version)
        elif action == 'send':
            return send(stream, version)
        else:
            verify(RELEASES / version, version)
        return version
    match = re.fullmatch(rf'(plan|estimate|assemble|confirm|activate) ({ID}|none) ({ID}|none)', command)
    require(match)
    action, version, base = match.groups()
    if action == 'activate':
        return activate(version, base)
    require(version != 'none')
    if action in ('plan', 'estimate'):
        return plan(stream, version, base, action == 'plan')
    if action == 'assemble':
        return assemble(version, base)
    return confirm(version, base)


def timeout(*_):
    raise TimeoutError()


if __name__ == '__main__':
    os.umask(0o022)
    signal.signal(signal.SIGALRM, timeout)
    signal.alarm(30 * 60)
    try:
        with (ROOT / '.publish.lock').open('a') as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            print(run(os.environ.get('SSH_ORIGINAL_COMMAND', ''), sys.stdin.buffer))
    except (OSError, ValueError, TypeError, KeyError, RecursionError):
        sys.exit('Operação recusada ou revisão inválida.')
