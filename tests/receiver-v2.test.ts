import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { chunks, type Entry } from '../packages/publishing/transport.ts'

const python = process.platform === 'win32' ? 'python' : 'python3'
const canRun =
  spawnSync(python, ['-B', '-c', 'import sys;sys.exit(sys.version_info<(3,11))']).status === 0
const options = { skip: canRun ? false : 'Python 3.11+' }
const fixture = String.raw`
import os,runpy,sys,types,pathlib,json
if sys.platform == 'win32':
 sys.modules['fcntl']=types.SimpleNamespace(flock=lambda fd, op:None, LOCK_EX=2)
run=runpy.run_path('infra/receive.py')['run']
root=pathlib.Path(sys.argv[1])
current=root/'current'
if sys.platform == 'win32':
 # Emular apenas a ligação current quando o Windows exige privilégio para criá-la.
 original=pathlib.Path.is_symlink
 pathlib.Path.is_symlink=lambda self: self.exists() if self==current else original(self)
 pathlib.Path.readlink=lambda self:pathlib.Path(self.read_text())
 pathlib.Path.symlink_to=lambda self, target:self.write_text(str(target))
g=run.__globals__
g.update(ROOT=root,RELEASES=root/'releases',CURRENT=current,
 capacity=lambda:dict(freeBytes=32<<30,reserveBytes=2<<30,freeInodes=1_000_000))
if sys.argv[3]=='disk':
 g.update(capacity=lambda:dict(freeBytes=2<<30,reserveBytes=2<<30,freeInodes=1_000_000))
if sys.argv[3]=='inodes':
 g.update(capacity=lambda:dict(freeBytes=32<<30,reserveBytes=2<<30,freeInodes=42))
if sys.argv[3]=='copy':
 import errno
 def no_links(*args):
  raise OSError(errno.EXDEV, 'sem links')
 os.link=no_links
if sys.argv[2]=='seed':
 versions=json.load(sys.stdin)
 current.symlink_to(root/'releases'/versions[0])
 g['seed_history'](versions)
else:
 print(run(sys.argv[2],sys.stdin.buffer))
`
function harness(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'verao-protocol-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, 'releases'))
  const invoke = (command: string, input: string | Buffer = '', mode = '') =>
    spawnSync(python, ['-B', '-X', 'utf8', '-c', fixture, root, command, mode], {
      input,
      encoding: 'utf8',
      timeout: 30_000,
    })
  function ok(command: string, input: string | Buffer = '', mode = '') {
    const r = invoke(command, input, mode)
    assert.equal(r.status, 0, command + ' ' + (r.error?.message || r.stderr))
    return r.stdout.trim()
  }
  function fail(command: string, input: string | Buffer = '', mode = '') {
    const r = invoke(command, input, mode)
    assert.equal(r.status, 1, command + ' ' + (r.error?.message || r.stderr))
    assert.match(r.stderr, /ValueError|TypeError|OSError|FileNotFoundError/)
  }
  function inspect(command = 'capabilities', input: string | Buffer = '', mode = '') {
    return JSON.parse(ok(command, input, mode))
  }
  function seed(old: ReturnType<typeof edition>[]) {
    for (const e of old) {
      for (const [name, bytes] of Object.entries(e.data)) {
        const path = join(root, 'releases', e.id, name)
        mkdirSync(dirname(path), { recursive: true })
        writeFileSync(path, bytes)
      }
    }
    ok('seed', JSON.stringify(old.map((e) => e.id)))
  }
  return { root, ok, fail, inspect, seed }
}
const sha = (data: Buffer | string) => createHash('sha256').update(data).digest('hex')
const revision = (files: Entry[]) =>
  sha(JSON.stringify(files.map((f) => [f.path, f.hash]).sort(([a], [b]) => (a < b ? -1 : 1)))).slice(
    0,
    16,
  )
function sample() {
  let x = 17
  return Buffer.from(
    Array.from({ length: 135_000 }, () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) >>> 24),
  )
}
function edition(title: string, pdf = Buffer.from('principal'), extra: Record<string, Buffer> = {}) {
  const data: Record<string, Buffer> = {
    'index.html': Buffer.from(title),
    'guias/verao-sc.pdf': pdf,
    'guias/parques-aquaticos.pdf': Buffer.from('especial'),
    ...extra,
  }
  const parts = new Map<string, Buffer>()
  const files = Object.keys(data)
    .sort()
    .map((path) => {
      const bytes = data[path]
      const f: Entry = { path, size: bytes.length, hash: sha(bytes) }
      if (path.endsWith('.pdf')) {
        f.blocks = [...chunks(bytes)].map((b) => {
          parts.set(sha(b), b)
          return [sha(b), b.length]
        })
      } else parts.set(f.hash, bytes)
      return f
    })
  const id = revision(files)
  const packet = (key: string) => {
    const part = parts.get(key)!
    return Buffer.concat([Buffer.from(part.length + ' ' + key + '\n'), part])
  }
  const batch = (keys: string[]) => Buffer.concat([...keys.map(packet), Buffer.from('END\n')])
  return { id, data, files, body: JSON.stringify({ files }), packet, batch }
}

test(
  'protocolo 2 conserva blocos entre perfis, retoma o lote e monta uma árvore exata',
  options,
  (t) => {
    const { root, ok, fail, inspect, seed } = harness(t)
    const source = sample()
    assert.deepEqual(
      [...chunks(source)].map((b) => b.length),
      [7117, 20467, 33985, 9021, 11439, 51772, 1199],
    )
    const image = Buffer.from('foto')
    const old = edition('ontem', source, {
      'fotos/antes.webp': image,
      'pagina-antiga.html': Buffer.from('antiga'),
    })
    seed([old])
    const pdf = Buffer.concat([source, Buffer.from('nova página')])
    const e = edition('hoje', pdf, {
      'fotos/depois.webp': image,
      'guias/destaques/teste/verao-sc.pdf': pdf,
    })
    const args = e.id + ' ' + old.id
    assert.equal(inspect().protocol, 2)
    assert.deepEqual(inspect().history, [old.id])
    const estimation = inspect('estimate ' + args, e.body)
    assert.equal(estimation.removed, 2)
    assert.equal(
      estimation.transferBytes,
      Buffer.byteLength('hoje') + 1199 + Buffer.byteLength('nova página'),
    )
    assert.equal(estimation.missing.length, 2)
    const session = join(root, '.transfer', e.id)
    assert(!existsSync(session))
    const first = inspect('plan ' + args, e.body)
    assert.deepEqual(first.missing, estimation.missing)
    const [one, two] = first.missing
    fail('send ' + e.id, Buffer.concat([e.packet(one), e.packet(two).subarray(0, -1)]))
    const resumed = inspect('plan ' + args, e.body)
    assert.deepEqual(resumed.missing, [two])
    fail('assemble ' + args)
    const wrong = e.batch([two])
    wrong[wrong.length - 5] ^= 1
    fail('send ' + e.id, wrong)
    fail('send ' + e.id, Buffer.from('1 ' + sha('x') + '\nxEND\n'))
    assert.equal(ok('send ' + e.id, e.batch([one, two])), e.id)
    assert.equal(ok('send ' + e.id, e.batch([two])), e.id)
    assert.deepEqual(inspect('plan ' + args, e.body).missing, [])
    fail('assemble ' + args, '', 'disk')
    assert.equal(ok('assemble ' + args), e.id)
    assert.equal(ok('assemble ' + args), e.id)
    const folder = join(root, 'releases', e.id)
    assert(!existsSync(join(folder, 'pagina-antiga.html')))
    assert(!existsSync(join(folder, 'fotos/antes.webp')))
    for (const [path, bytes] of Object.entries(e.data))
      assert.deepEqual(readFileSync(join(folder, path)), bytes)
    const oldImage = join(root, 'releases', old.id, 'fotos/antes.webp')
    assert.equal(statSync(oldImage).ino, statSync(join(folder, 'fotos/depois.webp')).ino)
    assert.equal(ok('status'), old.id)
    fail('activate ' + e.id + ' none')
    assert.equal(ok('activate ' + args), e.id)
    assert.equal(ok('activate ' + args), e.id)
    assert.deepEqual(inspect().pending, { id: e.id, base: old.id })
    assert.equal(inspect('plan ' + args, e.body).active, true)
    fail('confirm ' + e.id + ' none')
    fail('activate none ' + e.id)
    assert.equal(ok('activate ' + old.id + ' ' + e.id), old.id)
    assert.equal(inspect().pending, null)
    assert.equal(ok('activate ' + args), e.id)
    assert.equal(ok('confirm ' + args), e.id)
    assert.equal(ok('confirm ' + args), e.id)
    fail('activate none ' + e.id)
    assert.deepEqual(inspect().history, [e.id, old.id])
    assert(!existsSync(session))
    assert.equal(inspect('estimate ' + e.id + ' ' + e.id, e.body).transferBytes, 0)
  },
)

test('protocolo 2 limita manifesto, caminhos, espaço e blocos antes do envio', options, (t) => {
  const { ok, fail, inspect, root } = harness(t)
  const e = edition('nova', sample())
  const command = 'plan ' + e.id + ' none'
  fail(command, JSON.stringify({ files: e.files, private: true }))
  fail(command, '{"files":[],"files":[]}')
  fail(command, JSON.stringify({ files: [...e.files, e.files[0]] }))
  for (const path of [
    '../fora.html',
    './.pasta/teste.html',
    '//arquivo.txt',
    'a//b.jpg',
    'x.php',
    'dados.json',
    '/index.html',
    'pasta\\x.txt',
  ]) {
    const files = [...e.files, { path, hash: sha('x'), size: 1 }]
    fail('plan ' + revision(files) + ' none', JSON.stringify({ files }))
  }
  const broken = structuredClone(e.files)
  const item = broken.find((f) => f.path === 'guias/verao-sc.pdf')!
  item.blocks![0][1]++
  fail(command, JSON.stringify({ files: broken }))
  fail(command, e.body, 'disk')
  fail(command, e.body, 'inodes')
  assert.equal(inspect('estimate ' + e.id + ' none', e.body, 'disk').fits, false)
  assert(!existsSync(join(root, '.transfer')))
  // Doze caminhos sintéticos, sem criar ou enviar 1,2 GB de dados.
  const huge = [
    ...e.files,
    ...Array.from({ length: 12 }, (_, i) => ({
      path: 'foto' + i + '.webp',
      hash: sha('a'),
      size: 100_000_000,
    })),
  ]
  const r = inspect('estimate ' + revision(huge) + ' none', JSON.stringify({ files: huge }))
  assert(r.bytes > 1024 ** 3)
  assert(r.transferBytes < 101_000_000)
  const reordered = structuredClone(e.files)
  reordered
    .find((f) => f.path === 'guias/verao-sc.pdf')!
    .blocks!.splice(
      0,
      2,
      ...item
        .blocks!.slice(0, 2)
        .reverse()
        .map(([key, n], i) => [key, n - (i === 1 ? 1 : 0)] as [string, number]),
    )
  const bad = inspect(command, JSON.stringify({ files: reordered }))
  ok('send ' + e.id, e.batch(bad.missing))
  fail('assemble ' + e.id + ' none')
  assert.equal(ok('status'), 'none')
  assert(!existsSync(join(root, 'releases', e.id)))
})

test('migração preserva pastas desconhecidas e só coleta após confirmação pública', options, (t) => {
  const { root, ok, fail, inspect, seed } = harness(t)
  const old = Array.from({ length: 8 }, (_, i) => edition('versão ' + i))
  seed(old)
  const unknown = join(root, 'releases', '0000000000000000')
  mkdirSync(unknown)
  const base = old[0].id
  const e = edition('atual')
  const args = e.id + ' ' + base
  const r = inspect('plan ' + args, e.body)
  assert.deepEqual(
    r.wouldRemove,
    old.slice(2).map((v) => v.id),
  )
  ok('send ' + e.id, e.batch(r.missing))
  ok('assemble ' + args, '', 'copy')
  ok('activate ' + args)
  assert.equal(readdirSync(join(root, 'releases')).length, 10)
  assert.equal(inspect().history.length, 8)
  fail('confirm ' + base + ' ' + e.id)
  ok('confirm ' + args)
  const status = inspect()
  assert.deepEqual(status.history, [e.id, base, old[1].id])
  assert.deepEqual(status.cleanup.removed, r.wouldRemove)
  assert.equal(status.cleanup.warning, false)
  assert.equal(status.cleanup.unknown, 1)
  assert(existsSync(unknown))
  const rollback = old[1].id + ' ' + e.id
  ok('activate ' + rollback)
  ok('confirm ' + rollback)
  assert.deepEqual(inspect().history, [old[1].id, e.id, base])
  assert.equal(ok('verify ' + e.id), e.id)
})

test(
  'quatro ativações consecutivas deixam três árvores completas e a quinta falha sem coleta',
  options,
  (t) => {
    const { ok, inspect, root } = harness(t)
    const versions: string[] = []
    for (let i = 0; i < 5; i++) {
      const old = versions[0] ?? 'none'
      const e = edition('publicação ' + i, Buffer.from('miolo em comum'), {
        'fotos/sol.webp': Buffer.from('foto'),
      })
      const key = e.id + ' ' + old
      const plan = inspect('plan ' + key, e.body)
      if (i) assert.equal(plan.transferBytes, Buffer.byteLength('publicação ' + i))
      ok('send ' + e.id, e.batch(plan.missing))
      ok('assemble ' + key)
      ok('activate ' + key)
      if (i === 4) {
        assert.equal(inspect().pending.id, e.id)
        ok('activate ' + old + ' ' + e.id)
        assert.equal(ok('status'), old)
        assert.deepEqual(inspect().history, versions)
      } else {
        ok('confirm ' + key)
        versions.unshift(e.id)
        versions.splice(3)
        assert.deepEqual(inspect().history, versions)
        assert.equal(readdirSync(join(root, 'releases')).length, versions.length)
      }
      for (const id of versions) assert.equal(ok('verify ' + id), id)
    }
  },
)
