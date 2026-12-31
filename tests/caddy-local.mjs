// Ensaio HTTP local sem credenciais, Docker, alterações DNS ou conexão com a VPS.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { sha } from '../packages/cli/io.ts'
import { digest } from '../packages/cli/audit.ts'
const exe = process.env.CADDY_BIN || 'caddy'
for (const name of ['Caddyfile', 'edge.caddy'])
  execFileSync(exe, ['validate', '--config', 'infra/' + name, '--adapter', 'caddyfile'], {
    stdio: 'pipe',
  })
const port = Number(process.env.CADDY_TEST_PORT || 47953)
assert(Number.isInteger(port) && port > 1024 && port < 65536)
const base = 'http://127.0.0.1:' + port
const temp = resolve('.cache/local-caddy')
mkdirSync(temp, { recursive: true })
const conf = temp + '/Caddyfile'
const site = resolve('dist').replaceAll('\\', '/')
const config = readFileSync('infra/Caddyfile', 'utf8')
  .replace('/srv/verao-sc/current', '"' + site + '"')
  .replace(':8080 {', ':' + port + ' {\n bind 127.0.0.1')
assert(config.includes('bind 127.0.0.1'))
writeFileSync(conf, config)
const child = spawn(exe, ['run', '--config', conf, '--adapter', 'caddyfile'], {
  windowsHide: true,
  stdio: 'ignore',
})
try {
  for (let n = 0; n < 40; n++) {
    if (child.exitCode !== null) throw Error('O Caddy local não iniciou')
    if (
      await fetch(base + '/saude')
        .then((r) => r.ok)
        .catch(() => false)
    )
      break
    await wait(150)
  }
  assert.equal(child.exitCode, null)
  const files = digest('dist').files
  for (const [name, hash] of files) {
    const r = await fetch(base + '/' + name.replace(/index\.html$/, ''), { redirect: 'error' })
    assert.equal(r.status, 200, name)
    assert.equal(sha(Buffer.from(await r.arrayBuffer())), hash, name)
    if (name.endsWith('.pdf')) assert.equal(r.headers.get('content-type'), 'application/pdf')
    if (name.endsWith('.pdf') || name.endsWith('.html'))
      assert.match(r.headers.get('cache-control'), /no-cache/)
    if (name.startsWith('fotos/')) assert.match(r.headers.get('cache-control'), /immutable/)
  }
  assert.equal((await fetch(base + '/crm.json')).status, 404)
  console.log(
    'Caddy local validou ' +
      files.length +
      ' arquivos, incluindo ' +
      files.filter(([k]) => k.endsWith('.pdf')).length +
      ' revistas.',
  )
} finally {
  child.kill()
}
