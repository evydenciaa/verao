import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { put } from '../packages/cli/io.ts'
import { digest } from '../packages/cli/audit.ts'
import { pack } from '../packages/publishing/release.ts'

// Teste inteiramente local. O receptor não usa a raiz do servidor neste ensaio.
test('receber, conferir e alternar revisões sem oferecer um shell', async (t) => {
  const exe = process.platform === 'win32' ? 'python' : 'python3'
  if (spawnSync(exe, ['-c', 'import sys;sys.exit(sys.version_info<(3,11))']).status !== 0) {
    t.skip('Python 3.11+')
    return
  }
  const base = mkdtempSync(join(tmpdir(), 'verao-test-'))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const send = (cmd: string, input = Buffer.alloc(0) as Buffer) =>
    spawnSync(
      exe,
      [
        '-B',
        '-c',
        String.raw`
import os,runpy,sys,types,pathlib
if sys.platform=='win32':
 sys.modules['fcntl']=types.SimpleNamespace()
import tempfile
module=runpy.run_path('infra/receive.py')
root=pathlib.Path(sys.argv[1])
release=root/'releases'
release.mkdir(exist_ok=True)
run=module['run']
run.__globals__.update(ROOT=root,RELEASES=release,CURRENT=root/'current',
 capacity=lambda:dict(freeBytes=32<<30,reserveBytes=2<<30,freeInodes=1_000_000))
print(run(sys.argv[2],sys.stdin.buffer))
`,
        base,
        cmd,
      ],
      { input },
    )
  const site = join(base, 'site')
  put(join(site, 'index.html'), 'ok')
  put(join(site, 'guias/verao-sc.pdf'), 'primeiro')
  put(join(site, 'guias/parques-aquaticos.pdf'), 'segundo')
  put(join(site, '_astro/_...path_.js'), 'app')
  const { id } = digest(site)
  const chunks: Buffer[] = []
  for await (const packet of pack(site)) chunks.push(packet)
  const payload = Buffer.concat(chunks)
  assert.equal(send('status').stdout.toString().trim(), 'none')
  assert.notEqual(send('id').status, 0)
  assert.notEqual(send('put ' + id, Buffer.from('1 ../fora.html\nxEND\n')).status, 0)
  assert(!existsSync(join(base, 'releases', 'fora.html')))
  assert.notEqual(send('put ' + id, payload.subarray(0, 30)).status, 0)
  assert.notEqual(send('put 0000000000000000', payload).status, 0)
  const sent = send('put ' + id, payload)
  assert.equal(sent.status, 0, sent.stderr.toString())
  assert.equal(send('verify ' + id).status, 0)
  assert.notEqual(send('put ' + id, payload).status, 0)
  assert.notEqual(send('activate ' + id + ' ' + id).status, 0)
  const swap = send('activate ' + id + ' none')
  if (process.platform === 'win32' && swap.stderr.toString().includes('1314')) return
  assert.equal(swap.status, 0, swap.stderr.toString())
  assert.equal(send('status').stdout.toString().trim(), id)
  assert.equal(send('activate none ' + id).status, 0)
  put(join(base, 'releases', id, 'index.html'), 'alterado')
  assert.notEqual(send('activate ' + id + ' none').status, 0)
  assert.equal(send('status').stdout.toString().trim(), 'none')
})
