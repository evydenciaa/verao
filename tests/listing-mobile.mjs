import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { edition } from '../packages/schemas/catalog.ts'
import { serve } from '../packages/cli/server.ts'
import { browserOptions, put } from '../packages/cli/io.ts'
import { listingPaths, PAGE_SIZE } from '../apps/web/src/pagination.ts'
const { url, server } = await serve('dist')
const b = await chromium.launch(browserOptions())
const all = edition('site', false)
const paths = listingPaths(all)
const ctx = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  reducedMotion: 'reduce',
}
const errors = [],
  stats = []
const getIds = (p) =>
  p.locator('#results article').evaluateAll((cards) => cards.map((c) => c.dataset.id))
try {
  const p = await b.newPage(ctx)
  p.setDefaultTimeout(7500)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/*', (route) => {
    const u = route.request().url()
    if (!u.startsWith(url + '/') || u.endsWith('.pdf') || u.endsWith('.mp4')) {
      errors.push(u)
      return route.abort()
    }
    return route.continue()
  })
  await p.addInitScript(() => {
    window.busy = []
    if (PerformanceObserver.supportedEntryTypes.includes('longtask'))
      new PerformanceObserver((l) => window.busy.push(...l.getEntries().map((e) => e.duration))).observe(
        { type: 'longtask' },
      )
  })
  const no = await b.newPage({ ...ctx, javaScriptEnabled: false })
  for (const path of paths) {
    const [key, page] = path.split('pagina/')
    const n = parseInt(page || 1),
      items = all
        .filter((d) => key === '/explorar/' || key.endsWith('/' + d.category + '/'))
        .map((d) => d.id)
    const expected = items.slice((n - 1) * PAGE_SIZE, n * PAGE_SIZE)
    await no.goto(url + path)
    assert.deepEqual(await getIds(no), expected, path)
    if (n * PAGE_SIZE < items.length)
      assert.equal(await no.getAttribute('#show-more', 'href'), key + 'pagina/' + (n + 1) + '/')
    await p.goto(url + path)
    assert.deepEqual(await getIds(p), expected, path)
    assert.equal(Number(await p.getAttribute('#results', 'data-total')), items.length)
    if (n > 1) continue
    let count = expected.length
    while (count < items.length) {
      await p.locator('#show-more').scrollIntoViewIfNeeded()
      await p.waitForFunction((n) => document.querySelectorAll('#results article').length > n, count)
      count = Math.min(count + PAGE_SIZE, items.length)
      assert.deepEqual(await getIds(p), items.slice(0, count))
    }
    assert(await p.locator('#show-more').isHidden())
    const busy = await p.evaluate(() => window.busy)
    stats.push({ path, items: items.length, longTasks: busy })
    if (path === '/explorar/') {
      const id = items[items.length - 2]
      const card = p.locator('#results [data-id="' + id + '"]')
      await card.scrollIntoViewIfNeeded()
      await card.locator('button').tap()
      const top = (await card.boundingBox()).y
      await card.locator('a').tap()
      await p.waitForURL(url + '/' + id + '/')
      await p.goBack()
      await card.waitFor()
      await p.waitForTimeout(450)
      assert.equal(await card.locator('button').getAttribute('aria-pressed'), 'true')
      assert(Math.abs((await card.boundingBox()).y - top) < 45, 'A posição da lista mudou ao voltar')
    }
  }
  await p.goto(url + '/explorar/')
  for (const [term, id] of [
    ['aventura pirata', 'aventura-pirata'],
    ['tartarugas', 'tamar-florianopolis'],
    ['zacarais', 'zacarias'],
  ]) {
    await p.fill('#q', term)
    assert((await getIds(p)).includes(id), term)
  }
  await p.fill('#q', 'herois da pizza')
  assert.equal((await getIds(p)).filter((id) => id.includes('herois')).length, 2)
  await p.goto(url + '/explorar/pagina/2/')
  await p.fill('#q', 'tartarugas')
  assert.equal(new URL(p.url()).pathname, '/explorar/')
  await p.goto(url + '/explorar/')
  await p.locator('#show-more').focus()
  await p.keyboard.press('Enter')
  assert.equal((await getIds(p)).length, PAGE_SIZE * 2)
  assert.equal(
    await p.evaluate(() => document.activeElement.closest('[data-id]')?.dataset.id),
    all[PAGE_SIZE].id,
  )
  const fallback = await b.newPage(ctx)
  await fallback.addInitScript(() => {
    delete window.IntersectionObserver
  })
  await fallback.goto(url + '/explorar/')
  await fallback.tap('#show-more')
  assert.equal((await getIds(fallback)).length, PAGE_SIZE * 2)
  put('.review/quality/listas.json', stats)
  assert.deepEqual(errors, [])
  console.log(
    paths.length +
      ' rotas, ' +
      all.length +
      ' destinos, busca, favoritos, retorno, teclado e continuação manual e sem JS conferidos',
  )
} finally {
  await b.close()
  server.close()
}
