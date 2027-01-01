import { chromium } from 'playwright'
import { edition } from '../packages/schemas/catalog.ts'
import { browserOptions, put } from '../packages/cli/io.ts'
import { forWeb, posterFor } from '../packages/media/web-covers.ts'
import { serve } from '../packages/cli/server.ts'
import assert from 'node:assert/strict'
import { digest } from '../packages/cli/audit.ts'
const { url, server } = await serve('dist')
const b = await chromium.launch(browserOptions())
const list = edition('site', false).map(forWeb),
  failures = [],
  checked = []
const devices = [320, 360, 390, 430]
try {
  const ctx = await b.newContext({
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    viewport: { width: 360, height: 780 },
    reducedMotion: 'reduce',
  })
  const requests = []
  await ctx.route('**/*', (route) => {
    const target = route.request().url()
    if (target.startsWith(url + '/')) return route.continue()
    requests.push(target)
    return route.abort()
  })
  const p = await ctx.newPage()
  p.setDefaultTimeout(5500)
  p.on('pageerror', (err) => failures.push(String(err)))
  for (const d of list) {
    await p.goto(url + '/' + d.id + '/')
    await p.evaluate(() => document.fonts.ready)
    const n = d.photos.length
    assert.equal(await p.locator('.photos [data-pick]').count(), n + Number(!!(d.video || d.clip)))
    if ((d.video || d.clip) && n > 1) assert.notEqual(d.photos[0].hash, posterFor(d).hash)
    for (const w of devices) {
      await p.setViewportSize({ width: w, height: w === 320 ? 640 : 844 })
      const status = await p.evaluate(async () => {
        const first = document.querySelector('.reel img')
        if (first) await first.decode()
        const small = [
          ...document.querySelectorAll('.stage .round,.open-album,.utility a,.cta .btn,.photos button'),
        ].filter((x) => x.offsetWidth < 44 || x.offsetHeight < 44)
        return [
          document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
          small.map((x) => x.textContent.trim()),
          first?.currentSrc,
        ]
      })
      if (status[0] || status[1].length) failures.push([d.id, w, status.slice(0, 2)])
    }
    await p.setViewportSize({ width: 360, height: 780 })
    if (!n) continue
    await p.tap('.open-album')
    assert(
      await p
        .locator('#album')
        .evaluate(
          (x) =>
            x.clientWidth === document.documentElement.clientWidth && x.clientHeight >= innerHeight - 1,
        ),
      d.id + ' · álbum em tela cheia',
    )
    const photos = p.locator('#tiles button')
    assert.equal(await photos.count(), n, d.id)
    const tiles = await photos.evaluateAll((nodes) =>
      nodes.map((x) => x.getBoundingClientRect().toJSON()),
    )
    for (const [j, t] of tiles.entries()) {
      const overlaps = tiles
        .slice(0, j)
        .some(
          (a) =>
            Math.min(t.right, a.right) - Math.max(t.left, a.left) > 1 &&
            Math.min(t.bottom, a.bottom) - Math.max(t.top, a.top) > 1,
        )
      if (overlaps) failures.push([d.id, 'grade', j])
    }
    await photos.first().tap()
    await p.locator('#viewer img').evaluate((x) => x.decode())
    assert(
      (await p.locator('#viewer img').evaluate((x) => x.currentSrc)).includes(
        d.photos[0].hash.slice(0, 18) + '-v3-',
      ),
      d.id,
    )
    await p.tap('#zoom')
    assert(await p.locator('#viewer').evaluate((x) => x.scrollWidth > x.clientWidth))
    await p.tap('#next')
    await p.locator('#viewer img').evaluate((x) => x.decode())
    assert.equal(await p.getAttribute('#zoom', 'aria-pressed'), 'false')
    await p.goBack()
    await p.waitForSelector('#gallery:not([open])', { state: 'attached' })
    await p.waitForSelector('#album[open]')
    let videos = 0
    if (d.video || d.clip) {
      await p.tap('[data-pane=movies]')
      videos = await p.locator('#movies button').count()
      const still = p.locator('#movies .film-photo img')
      await still.evaluate((img) => img.decode())
      assert(
        (await still.evaluate((img) => img.currentSrc)).includes(posterFor(d).hash.slice(0, 18)),
        d.id,
      )
      assert(await p.locator('#movies').evaluate((e) => e.scrollWidth <= e.clientWidth), d.id)
      assert.equal(
        videos,
        new Set([d.video || d.clip, ...(d.details || []).map((t) => t.video || t.clip)].filter(Boolean))
          .size,
      )
    }
    await p.tap('#album [data-close]')
    await p.waitForFunction(() => !history.state?.overlay)
    await p.tap('.utility a[href="#familia"]')
    await p.waitForURL('**/#familia')
    await p.waitForFunction(() => document.querySelector('#familia').getBoundingClientRect().top < 240)
    if (
      await p.evaluate(
        () =>
          document.querySelector('#familia').getBoundingClientRect().top + 1 <
          document.querySelector('.utility').getBoundingClientRect().bottom,
      )
    )
      failures.push([d.id, 'atalho'])
    checked.push({ id: d.id, photos: n, videos })
  }
  assert.deepEqual(requests, [])
  await p.goto(url + '/explorar/?modo=mapa')
  await p.waitForSelector('#map-cards a')
  await p.waitForFunction(() => document.querySelector('#map-hint').textContent.includes('sem conexão'))
  const groups = p.locator('.city-pin')
  const start = await groups.count()
  const cluster = p.locator('.city-pin.grouped')
  if (await cluster.count()) {
    await cluster.first().tap()
    await p.waitForFunction((n) => document.querySelectorAll('.city-pin').length > n, start)
  }
  await p.tap('#city-strip [data-city="Pomerode"]')
  const target = p.locator('#map-cards a').first()
  const href = await target.evaluate((a) => a.href)
  await target.tap()
  await p.waitForURL(href)
  await p.goBack()
  await p.waitForSelector('#map-cards a')
  assert.equal(await p.locator('#map-cards a').count(), list.filter((d) => d.city === 'Pomerode').length)
  await p.goto(url + '/explorar/')
  await p.tap('[data-type-pick="gastronomia"]')
  const count = list.filter((d) => d.category === 'gastronomia').length
  assert.equal(Number(await p.getAttribute('#results', 'data-total')), count)
  await p.tap('#mapbtn')
  await p.waitForSelector('#map-cards a')
  assert.equal(await p.locator('#map-cards a').count(), count)
  assert.equal(
    await p.locator('.city-pin').evaluateAll((all) => all.reduce((s, e) => s + Number(e.innerText), 0)),
    count,
  )
  await p.tap('#city-strip button[data-city="Pomerode"]')
  const inCity = list.filter((d) => d.city === 'Pomerode' && d.category === 'gastronomia')
  assert.equal(await p.locator('#map-cards a').count(), inCity.length)
  await p.reload()
  await p.waitForSelector('#map-cards a')
  assert.equal(await p.locator('#map-cards a').count(), inCity.length)
  await p.tap('#see-list')
  assert.equal(Number(await p.getAttribute('#results', 'data-total')), inCity.length)
  await p.tap('#clear')
  assert.equal(Number(await p.getAttribute('#results', 'data-total')), list.length)
  const result = { revision: digest('dist').id, devices, checked, failures }
  put('.review/quality/profiles.json', result)
  console.log(
    result.revision,
    checked.length,
    'fichas',
    devices,
    checked.reduce((s, d) => s + d.photos, 0),
    'fotos e mapa verificados',
  )
  assert.deepEqual(failures, [])
} finally {
  await b.close()
  server.close()
}
