// Teste da prévia privada em loopback. A interface de compartilhamento recebe um substituto local.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { browserOptions } from '../packages/cli/io.ts'
import { edition } from '../packages/schemas/catalog.ts'
import { serve } from '../packages/cli/server.ts'
const { url, server } = await serve('dist')
const browser = await chromium.launch(browserOptions())
try {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  })
  await ctx.addInitScript(() => {
    window.sent = []
    Object.defineProperty(navigator, 'share', {
      value: async (data) => {
        window.sent.push(data.files?.[0]?.size || data.url)
      },
    })
    Object.defineProperty(navigator, 'canShare', { value: () => !window.linkOnly })
  })
  const external = []
  await ctx.route('**/*', (route) => {
    if (
      route
        .request()
        .url()
        .startsWith(url + '/')
    )
      return route.continue()
    external.push(route.request().url())
    return route.abort()
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(5500)
  await page.goto(url + '/')
  await page.locator('.features').hover()
  await page.mouse.wheel(360, 0)
  await page.waitForSelector('[data-feature="1"][aria-pressed="true"]')
  console.log('Destaques deslizam na horizontal.')
  await page.fill('#q', 'zacarais')
  assert.match(await page.innerText('#option-0'), /Zacarias/)
  await page.press('#q', 'ArrowDown')
  assert.equal(await page.getAttribute('#q', 'aria-activedescendant'), 'option-0')
  await page.press('#q', 'Enter')
  await page.waitForURL(url + '/zacarias/')
  await page.goto(url + '/')
  await page.fill('#q', 'Floripa')
  await page.tap('#option-0')
  await page.waitForURL('**/explorar/?cidade=**')
  assert.equal(
    Number(await page.getAttribute('#results', 'data-total')),
    edition().filter((d) => d.city === 'Florianópolis').length,
  )
  await page.fill('#q', 'o que fazer com chuva')
  assert.match(await page.innerText('#option-0'), /Square SC/)
  await page.press('#q', 'Escape')
  assert.equal(await page.getAttribute('#q', 'aria-expanded'), 'false')
  assert.equal(await page.inputValue('#q'), 'o que fazer com chuva')
  await page.goto(url + '/agua-show-park/')
  assert.deepEqual(external, [])
  await page.locator('.reel').hover()
  await page.mouse.wheel(400, 0)
  await page.waitForSelector('[data-pick="video"][aria-pressed="true"]')
  assert.deepEqual(external, [])
  await page.tap('[data-preview]')
  const frame = await page.waitForSelector('#frame iframe')
  const src = new URL(await frame.getAttribute('src'))
  assert.equal(src.origin, 'https://www.youtube-nocookie.com')
  for (const param of ['autoplay', 'playsinline', 'fs', 'controls'])
    assert.equal(src.searchParams.get(param), '1')
  assert.equal(src.searchParams.get('origin'), new URL(page.url()).origin)
  assert.equal(await frame.getAttribute('referrerpolicy'), 'strict-origin-when-cross-origin')
  assert(await frame.evaluate((f) => f.allowFullscreen))
  assert.match(await page.getAttribute('#player a', 'href'), /youtu(be\.com|\.be)/)
  await page.keyboard.press('Escape')
  await page.waitForSelector('#frame iframe', { state: 'detached' })
  assert(
    external.every(
      (x) =>
        x === 'https://www.youtube.com/iframe_api' ||
        x.startsWith('https://www.youtube-nocookie.com/embed/'),
    ),
  )
  await page.locator('.reel').focus()
  await page.keyboard.press('ArrowRight')
  await page.waitForSelector('[data-pick="1"][aria-pressed="true"]')
  await page.tap('.total')
  assert.match(await page.innerText('#credit'), /^2 /)
  await page.tap('#next')
  await page.keyboard.press('Escape')
  await page.waitForSelector('[data-pick="2"][aria-pressed="true"]')
  console.log('Fotos, teclado, vídeo sob demanda e retorno à miniatura certa.')
  const share = page.locator('.profile-book button[data-file]').first()
  await share.tap()
  await page.waitForFunction(() => window.sent.length === 1)
  assert(await page.evaluate(() => typeof window.sent[0] === 'number' && window.sent[0] > 10000))
  await page.evaluate(() => {
    window.linkOnly = true
  })
  await share.tap()
  await page.waitForFunction(() => window.sent.length === 2)
  assert.equal(
    await page.evaluate(() => window.sent[1]),
    url + '/guias/destaques/agua-show-park/verao-sc.pdf',
  )
  console.log('Compartilhamento simulado de arquivo e de link sem envio.')
  const noVideo = edition().find((d) => !d.video && !d.clip && d.photos.length > 1)
  if (noVideo) {
    await page.goto(url + '/' + noVideo.id + '/')
    assert.equal(await page.locator('[data-preview]').count(), 0)
    await page.tap('[data-pick="1"]')
    await page.waitForSelector('[data-pick="1"][aria-pressed="true"]')
    assert.equal(await page.locator('.stage .total').getAttribute('data-show'), '1')
    console.log('Galeria sem vídeo.')
  }
  const park = edition().find((d) => d.id === 'cascaneia')
  const n = park.details.findIndex((topic, k) => k > 0 && topic.clip)
  const video = park.details[n].clip
  await page.goto(url + '/cascaneia/#dica-' + (n + 1))
  const selected = page.locator('#familia details').nth(n)
  await page.waitForSelector('#dica-' + (n + 1) + '[open]')
  await page.goto(url + '/cascaneia/#dica-3')
  await page.waitForSelector('#dica-3[open]')
  await page.goto(url + '/cascaneia/#dica-' + (n + 1))
  assert(!external.includes(video))
  await selected.locator('[data-movie]').tap()
  await page.waitForSelector('#frame video')
  assert.equal(await page.getAttribute('#frame video', 'src'), video)
  assert.equal(await page.getAttribute('#player a', 'href'), video)
  assert(await page.locator('#frame video').evaluate((v) => v.controls && v.playsInline))
  await page.waitForSelector('#retry:visible')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#frame video', { state: 'detached' })
  await page.tap('[data-video]')
  assert.equal(new URL(await page.getAttribute('#frame iframe', 'src')).pathname, '/embed/' + park.video)
  await page.keyboard.press('Escape')
  await page.waitForSelector('#frame iframe', { state: 'detached' })
  await page.waitForFunction(() => !history.state?.overlay)
  console.log('Link direto do PDF, player nativo, recuperação de falha e troca para o YouTube.')
  await page.goto(url + '/fazzenda/')
  const topics = page.locator('#familia details')
  const hotel = edition().find((d) => d.id === 'fazzenda')
  assert.equal(await topics.count(), hotel.details.length)
  for (const [n, topic] of hotel.details.entries()) {
    if (!topic.video) continue
    const row = topics.nth(n)
    if (!(await row.evaluate((el) => el.open))) await row.locator('summary').tap()
    await row.locator('[data-clip]').tap()
    await page.waitForSelector('#frame iframe')
    assert.equal(
      new URL(await page.getAttribute('#frame iframe', 'src')).pathname,
      '/embed/' + topic.video,
    )
    assert.equal(
      new URL(await page.getAttribute('#player a', 'href')).searchParams.get('v'),
      topic.video,
    )
    await page.keyboard.press('Escape')
    await page.waitForSelector('#frame iframe', { state: 'detached' })
  }
  await page.tap('[data-video]')
  assert.equal(
    new URL(await page.getAttribute('#frame iframe', 'src')).pathname,
    '/embed/' + hotel.video,
  )
  await page.keyboard.press('Escape')
  await page.waitForSelector('#frame iframe', { state: 'detached' })
  await page.waitForFunction(() => !history.state?.overlay)
  console.log('Vídeos de cada tema e retorno ao vídeo de verão.')
  await page.tap('.bar a[href="/roteiros/"]')
  await page.tap('.trip-index a[href="#vale"]')
  await page.waitForURL('**/roteiros/#vale')
  await page.tap('[data-save="vila-encantada"]')
  await page.tap('#vale .trip-stop a[href="/vila-encantada/"]')
  await page.waitForSelector('.stage [data-save="vila-encantada"][aria-pressed="true"]')
  await page.tap('.utility a[href="#rota"]')
  await page.waitForURL('**/vila-encantada/#rota')
  const position = await page.evaluate(() => ({
    destination: document.querySelector('#rota').getBoundingClientRect().top,
    nav: document.querySelector('.utility').getBoundingClientRect().bottom,
  }))
  assert(position.destination >= position.nav, 'A navegação não pode cobrir a seção')
  await page.goto(url + '/explorar/?cidade=Pomerode&perfil=Natureza')
  const nature = edition()
    .filter((d) => d.city === 'Pomerode' && d.tags.includes('Natureza'))
    .map((d) => d.id)
    .sort()
  assert(nature.includes('zoo-pomerode'))
  assert.deepEqual(
    await page
      .locator('#results article:visible')
      .evaluateAll((cards) => cards.map((c) => c.dataset.id).sort()),
    nature,
  )
  await page.tap('button[aria-label="Remover filtro Natureza"]')
  assert.equal(
    Number(await page.getAttribute('#results', 'data-total')),
    edition().filter((d) => d.city === 'Pomerode').length,
  )
  await page.tap('#clear')
  await page.fill('#q', 'dino')
  assert(await page.locator('[data-id="vila-encantada"]').isVisible())
  console.log('Roteiro, favorito, atalhos, filtros removíveis e busca por apelido.')
} finally {
  await browser.close()
  server.close()
}
