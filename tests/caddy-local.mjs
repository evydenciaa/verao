// Ensaio HTTP local sem credenciais, Docker, alterações DNS ou conexão com a VPS.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from 'playwright'
import { sha, put, browserOptions } from '../packages/cli/io.ts'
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
  const browser = await chromium.launch(browserOptions())
  try {
    const samples = []
    for (const path of ['/', '/explorar/', '/roteiros/', '/parques-aquaticos/', '/agua-show-park/']) {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      })
      for (const visit of ['cold', 'warm']) {
        await page.goto(base + path)
        await page.evaluate(() => document.fonts.ready)
        await page.waitForTimeout(400)
        const sample = await page.evaluate(() => {
          const assets = performance.getEntriesByType('resource')
          const bytes = assets.reduce(
            (sum, item) => sum + item.transferSize,
            performance.getEntriesByType('navigation')[0].transferSize,
          )
          const main = document.querySelector('main img')
          const lead = main?.currentSrc
          return {
            bytes,
            lead: lead && new URL(lead).pathname,
            leadRequests: assets.filter((r) => r.name === lead).length,
            photos: assets
              .filter((r) => r.name.includes('/fotos/'))
              .map((r) => [new URL(r.name).pathname, r.transferSize]),
            imageWidth: main?.naturalWidth,
            width: main?.clientWidth,
          }
        })
        assert(sample.leadRequests <= 1, path + ' foto duplicada')
        samples.push({ path, visit, ...sample })
        await page.goto('about:blank')
      }
      await page.close()
    }
    put('.review/quality/cache.json', samples)
    console.log(samples.map((s) => [s.path, s.visit, s.bytes]))
  } finally {
    await browser.close()
  }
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
