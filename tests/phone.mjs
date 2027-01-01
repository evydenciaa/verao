// Teste da prévia privada em loopback. A interface de compartilhamento recebe um substituto local.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { browserOptions } from '../packages/cli/io.ts'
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
  await page.goto(url + '/agua-show-park/')
  assert.deepEqual(external, [])
  await page.locator('.reel').hover()
  await page.mouse.wheel(400, 0)
  await page.waitForSelector('[data-pick="video"][aria-pressed="true"]')
  assert.deepEqual(external, [])
  await page.tap('[data-preview]')
  await page.waitForSelector('#frame iframe')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#frame iframe', { state: 'detached' })
  assert(external.every((x) => x.startsWith('https://www.youtube-nocookie.com/embed/')))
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
  await page.goto(url + '/wow-joinville/')
  assert.equal(await page.locator('[data-preview]').count(), 0)
  await page.tap('[data-pick="1"]')
  await page.waitForSelector('[data-pick="1"][aria-pressed="true"]')
  assert.equal(await page.locator('.stage .total').getAttribute('data-show'), '1')
  console.log('Galeria sem vídeo.')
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
  assert.equal(await page.locator('#results article:visible').count(), 1)
  await page.tap('button[aria-label="Remover filtro Natureza"]')
  assert.equal(await page.locator('#results article:visible').count(), 2)
  await page.tap('#clear')
  await page.fill('#q', 'dino')
  assert(await page.locator('[data-id="vila-encantada"]').isVisible())
  console.log('Roteiro, favorito, atalhos, filtros removíveis e busca por apelido.')
} finally {
  await browser.close()
  server.close()
}
