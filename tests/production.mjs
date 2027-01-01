// Só leitura. Testa o mesmo domínio, com TLS válido, inclusive durante a mudança de DNS.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { isIPv4 } from 'node:net'
import { readFileSync } from 'node:fs'
import { load } from 'cheerio'
import { chromium } from 'playwright'
import { sha, browserOptions } from '../packages/cli/io.ts'
import { publicHash } from '../packages/publishing/public-proof.ts'
import { rev, originStatus } from '../packages/publishing/release.ts'

const id = originStatus()
assert.match(id, /^[a-f0-9]{16}$/)
const { files } = rev(id)
const host = 'veraosc.com.br',
  ip = process.env.VERAO_EDGE_IP
if (ip) assert(isIPv4(ip))
const root = 'https://' + host
function curl(path, headers = false, www = false) {
  const domain = www ? 'www.' + host : host
  return execFileSync(
    'curl',
    [
      '-sS',
      '--max-time',
      '60',
      '--retry',
      '1',
      ...(headers ? ['-I'] : ['-f']),
      ...(ip ? ['--resolve', domain + ':443:' + ip] : []),
      'https://' + domain + path,
    ],
    { maxBuffer: 4 * 1024 ** 2 },
  )
}
const redirect = curl('/roteiros/?via=verao', true, true).toString()
assert.match(redirect, /^HTTP\/\S+ 308/)
assert.match(redirect, /location: https:\/\/veraosc\.com\.br\/roteiros\/\?via=verao/i)
assert.equal(curl('/saude').toString().trim(), 'ok')
for (const url of ['/perfis.html', '/crm.json', '/manifest.json', '/approval.json'])
  assert.match(curl(url, true).toString(), /^HTTP\/\S+ 404/, url)
for (const path of [
  'index.html',
  'roteiros/index.html',
  'explorar/pagina/2/index.html',
  'parques-aquaticos/index.html',
  'vila-encantada/index.html',
  'guias/verao-sc.pdf',
  'guias/parques-aquaticos.pdf',
  'guias/destaques/oceanic-aquarium/verao-sc.pdf',
]) {
  const route = '/' + path.replace(/index\.html$/, '')
  assert.equal(await publicHash(route), sha(readFileSync(files + '/' + path)), route)
  const header = curl(route, true).toString()
  assert.match(header, /cf-ray:/i)
  if (path.endsWith('.pdf')) assert.match(header, /content-type: application\/pdf/i)
  console.log(route, 'OK')
}
for (const path of ['/favicon.ico', '/apple-touch-icon.png', '/favicon.svg']) {
  assert.equal(sha(curl(path)), sha(readFileSync(files + path)), path)
  assert.match(curl(path, true).toString(), /content-type: image\//i)
}
for (const path of ['/', '/agua-show-park/', '/destinos/agua-show-park/']) {
  const html = load(curl(path).toString())
  const image = new URL(html('meta[property="og:image"]').attr('content'))
  assert.equal(image.origin, root)
  assert.match(image.pathname, path === '/' ? /^\/social\/inicio-/ : /^\/social\/agua-show-park-/)
  assert.match(curl(image.pathname, true).toString(), /content-type: image\/jpeg/i)
  assert.equal(sha(curl(image.pathname)), sha(readFileSync(files + image.pathname)))
  console.log(path, image.href, 'OK')
}
const b = await chromium.launch({
  ...browserOptions(),
  args: ip ? ['--host-resolver-rules=MAP ' + host + ' ' + ip] : [],
})
try {
  const page = await b.newPage({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto(root)
  await page.fill('#q', 'aguashow')
  await page.tap('#option-0')
  await page.waitForURL(root + '/agua-show-park/')
  assert.equal(await page.locator('#frame iframe').count(), 0)
  await page.tap('.bar a[href="/roteiros/"]')
  await page.tap('a[href="#vale"]')
  await page.tap('#vale a[href="/vila-encantada/"]')
  await page.waitForSelector('.stage')
  await page.evaluate(() => document.querySelector('.reel img').decode())
  await page.tap('.utility a[href="#revistas"]')
  await page.waitForURL('**/vila-encantada/#revistas')
  const pdf = page.locator('.profile-book a[download]').first()
  assert.equal(await pdf.getAttribute('href'), '/guias/destaques/vila-encantada/verao-sc.pdf')
  const [download] = await Promise.all([page.waitForEvent('download'), pdf.tap()])
  assert.equal(await download.failure(), null)
  assert.equal(
    sha(readFileSync(await download.path())),
    sha(readFileSync(files + (await pdf.getAttribute('href')))),
  )
  assert.deepEqual(errors, [])
  console.log(
    id,
    'Navegação por toque e PDF de perfil conferidos em produção',
    ip ? 'via borda ' + ip : 'via DNS local',
  )
} finally {
  await b.close()
}
