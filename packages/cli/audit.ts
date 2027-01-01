import { listingPaths, PAGE_SIZE } from '../../apps/web/src/pagination.ts'
import sharp from 'sharp'
import { chromium } from 'playwright'
import { load } from 'cheerio'
import { existsSync, readFileSync, readdirSync, mkdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { browserOptions, put, sha } from './io.ts'
import { serve } from './server.ts'
import { edition, link } from '../schemas/catalog.ts'
import { issue, issuePath, issueBatch } from '../schemas/issues.ts'
export function tree(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((x) =>
    x.isDirectory() ? tree(join(dir, x.name)) : join(dir, x.name),
  )
}
export function digest(dir: string) {
  const files = tree(dir)
    .map((f) => [f.slice(dir.length + 1).replaceAll('\\', '/'), sha(readFileSync(f))])
    .sort(([a], [b]) => (a < b ? -1 : 1))
  return { id: sha(JSON.stringify(files)).slice(0, 16), files }
}
const compact = (s: string) => s.normalize('NFC').replace(/\s/g, '')
// A diagramação abrevia prefixos do nome, nunca o sufixo de Boqueirão Hotel Fazenda.
const short = (s: string) => compact(s.replace(/^(Parque Aquático |Hotel Fazenda )/, ''))
export function assertFirstListing(txt: string, order: { name: string; city: string; id: string }[]) {
  // Um nome pode ser o prefixo de outra unidade. A cidade completa a identificação.
  const page = compact(txt)
  const row = (place: (typeof order)[number]) => page.indexOf(short(place.name) + compact(place.city))
  const first = row(order[0])
  assert(first >= 0, 'Unidade ausente no sumário de ' + order[0].id)
  for (const other of order.slice(1)) {
    const at = row(other)
    if (at >= 0) assert(at > first, 'Ordem de ' + order[0].id)
  }
}

export async function inspectPdf(folder: string, kind: string, featured?: string, select = issue) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const bytes = readFileSync(folder + '/guias/' + issuePath(kind, featured) + '.pdf')
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true })
  const doc = await task.promise
  const outline = await doc.getOutline()
  type Mark = { items: Mark[] }
  function countMarks(nodes: Mark[]): number {
    return nodes.reduce((n, node) => n + 1 + countMarks(node.items), 0)
  }
  const bookmarks = countMarks(outline || [])
  if (featured || process.env.PRINT_ENGINE !== 'vivliostyle')
    assert(bookmarks > 0, 'Sem marcadores em ' + issuePath(kind, featured))
  const order = select(kind, featured)
  const list = order.map((d) => d.id)
  if (featured) assert.equal(list[0], featured)
  let clicks = 0
  const web = new Set<string>()
  for (let i = 1; i <= doc.numPages; i++) {
    const pg = await doc.getPage(i),
      txt = (await pg.getTextContent()).items.map((x: any) => x.str).join(' ')
    assert(
      !/R\s*\$|\b\d{1,2}(h|:)\d{0,2}\b|mailto:|\.verao-sc|file:\/\//i.test(txt),
      'Texto indevido em ' + i,
    )
    assert(txt.trim().length > 5 && Math.abs(pg.view[2] / pg.view[3] - 9 / 16) < 0.005)
    if (featured && (i === 1 || i === 2)) {
      const name = short(order[0].name)
      assert(
        compact(txt).includes(name),
        'Capa ou sumário de ' + featured + ' não contém o nome na página ' + i,
      )
      if (i === 2) assertFirstListing(txt, order)
    }
    const links = (await pg.getAnnotations()).filter((a) => a.subtype === 'Link')
    assert(links.length > 0, 'Página sem navegação ' + i)
    for (const a of links) {
      if (a.dest) {
        const target = typeof a.dest === 'string' ? await doc.getDestination(a.dest) : a.dest
        assert(target && (await doc.getPageIndex(target[0])) < doc.numPages)
      } else {
        assert(a.url?.startsWith('https://'), 'Link local ou quebrado em ' + i)
        web.add(a.url)
      }
      clicks++
    }
  }
  for (const id of list)
    assert(web.has('https://veraosc.com.br/' + id + '/#planejar'), 'Atalho ausente ' + id)
  const result = { kind, bytes: bytes.length, pages: doc.numPages, clicks, bookmarks }
  await task.destroy()
  return result
}
export async function audit(folder: string, report: string) {
  const pages = tree(folder).filter((f) => f.endsWith('.html')),
    errors: string[] = []
  const previews = new Set<string>()
  const batch = issueBatch()
  const books = batch.jobs
  const all = edition()
  const listings = new Set(listingPaths(all))
  const sitemap = readFileSync(join(folder, 'sitemap.xml'), 'utf8')
  assert.equal(pages.length, 5 + all.length * 2 + listings.size)
  for (const path of listings) {
    assert(sitemap.includes('<loc>https://veraosc.com.br' + path + '</loc>'), path)
    assert(existsSync(join(folder, path, 'index.html')), path)
  }
  const profileByPath = new Map(all.map((d) => [link(d), d.id]))
  for (const f of pages) {
    const html = readFileSync(f, 'utf8'),
      $ = load(html)
    assert(!/\.verao-sc|crm\.json|file:\/\/|localhost:\d|127\.0\.0\.1/.test(html), f)
    const meta = (key: string) => $('meta[property="og:' + key + '"]').attr('content') || ''
    const canonical = new URL(meta('url'))
    assert.equal(canonical.origin, 'https://veraosc.com.br')
    assert.equal(canonical.href, $('link[rel="canonical"]').attr('href'))
    assert(meta('title') && meta('description') && meta('image:alt'), f)
    assert.equal($('link[rel="icon"][href="/favicon.svg"]').length, 1)
    if (listings.has(canonical.pathname)) {
      const [route, page = '1'] = canonical.pathname.split('/pagina/')
      const count = route.startsWith('/explorar')
        ? all.length
        : all.filter((d) => d.category === route.split('/').filter(Boolean).at(-1)).length
      assert.equal(Number($('#results').attr('data-total')), count, f)
      assert.equal(
        $('#results article').length,
        Math.min(PAGE_SIZE, count - (parseInt(page) - 1) * PAGE_SIZE),
        f,
      )
      assert.equal(join(folder, canonical.pathname, 'index.html'), f)
    }
    const unit = profileByPath.get(canonical.pathname)
    if (unit) {
      const expected = books
        .filter((v) => v.id === unit)
        .map((v) => '/guias/' + issuePath(v.kind, unit) + '.pdf')
      assert.deepEqual(
        $('#revistas a[download]')
          .toArray()
          .map((a) => $(a).attr('href')),
        expected,
        'Downloads da ficha ' + unit,
      )
      assert.deepEqual(
        $('#revistas button[data-share]')
          .toArray()
          .map((a) => $(a).attr('data-share')),
        expected,
        'Compartilhamento de ' + unit,
      )
      assert.deepEqual(
        $('#revistas img')
          .toArray()
          .map((a) => $(a).attr('src')),
        expected.map((u) => u.replace(/\.pdf$/, '.webp')),
        'Capas de ' + unit,
      )
    }
    for (const img of $('img[srcset], img[data-hires], link[imagesrcset]')) {
      const sources =
        $(img).attr('srcset') || $(img).attr('data-hires') || $(img).attr('imagesrcset') || ''
      for (const variant of sources.split(',')) {
        const path = variant.trim().split(/\s+/)[0]
        assert(
          path.startsWith('/fotos/') && existsSync(join(folder, path)),
          'Imagem responsiva ausente em ' + f + ' ' + path,
        )
      }
    }
    const image = new URL(meta('image'))
    assert.equal(image.origin, canonical.origin)
    assert.equal(image.href, $('meta[name="twitter:image"]').attr('content'))
    assert.equal(meta('image:type'), 'image/jpeg')
    assert.equal(meta('image:width'), '1200')
    assert.equal(meta('image:height'), '630')
    assert.match(image.pathname, /^\/social\/[a-z0-9-]+-[a-f0-9]{12}\.jpg$/)
    assert(
      image.pathname.startsWith('/social/' + (profileByPath.get(canonical.pathname) || 'inicio') + '-'),
      f,
    )
    assert(Buffer.byteLength(html.split('</head>')[0]) < 300000, f)
    if (!previews.has(image.pathname)) {
      const bytes = readFileSync(join(folder, image.pathname))
      assert(bytes.length < 600000 && image.pathname.endsWith('-' + sha(bytes).slice(0, 12) + '.jpg'), f)
      const { format, width, height } = await sharp(bytes).metadata()
      assert.deepEqual([format, width, height], ['jpeg', 1200, 630])
      previews.add(image.pathname)
    }
    for (const button of $('a[href^="https://wa.me/"]')) {
      const address = new URL($(button).attr('href')!)
      const msg = address.searchParams.get('text')
      assert(msg?.includes('https://veraosc.com.br/'), 'Indicação do Verão SC ausente em ' + f)
    }
    for (const el of $('a[href],img[src],script[src],link[href]')) {
      const path = $(el).attr('href') || $(el).attr('src') || ''
      if (path.startsWith('#') && !$('#' + path.slice(1)).length) errors.push(f + ' ' + path)
      if (!path.startsWith('/')) continue
      const clean = decodeURIComponent(path.split(/[?#]/)[0])
      if (!existsSync(join(folder, clean, clean.endsWith('/') ? 'index.html' : ''))) errors.push(clean)
    }
  }
  assert.equal(errors.length, 0, errors.join(', '))
  assert.equal(previews.size, profileByPath.size + 1)
  const pdfs = [await inspectPdf(folder, 'geral'), await inspectPdf(folder, 'parques')]
  const personalizadas = []
  for (const { kind, id } of books)
    personalizadas.push({ id, ...(await inspectPdf(folder, kind, id, batch.issue)) })
  const { server, url } = await serve(folder)
  const browser = await chromium.launch(browserOptions()),
    screens = report + '/screens'
  mkdirSync(screens, { recursive: true })
  let js = 0
  try {
    for (const w of [320, 360, 390, 430, 1280]) {
      const page = await browser.newPage({
        viewport: { width: w, height: w > 800 ? 940 : 844 },
        hasTouch: w <= 430,
      })
      page.on('pageerror', (e) => errors.push(e.message))
      const requests: string[] = []
      await page.route('**/*', (route) => {
        const u = route.request().url()
        requests.push(u)
        if (!u.startsWith(url)) return route.abort()
        return route.continue()
      })
      const paths = [
        '/',
        '/explorar/',
        '/destinos/zacarias/',
        '/guias/',
        '/sobre/',
        '/salvos/',
        '/roteiros/',
        '/parques-aquaticos/',
        ...(w === 390 ? edition().map(link) : ['/agua-show-park/', '/recanto-da-natureza/']),
      ]
      for (const path of paths) {
        await page.goto(url + path)
        // Aguarde a troca da miniatura pela fonte responsiva antes de pedir decode().
        await page.waitForFunction(
          () =>
            Array.from(document.querySelectorAll<HTMLImageElement>('img[data-hires]')).every((img) => {
              const box = img.getBoundingClientRect()
              const viewport = img.closest('.features,.reel,.rail')?.getBoundingClientRect()
              return (
                !box.width ||
                box.right <= 0 ||
                box.bottom <= 0 ||
                box.top >= innerHeight ||
                box.left >= innerWidth ||
                (viewport && (box.left >= viewport.right - 1 || box.right <= viewport.left + 1))
              )
            }),
          null,
          { timeout: 5000 },
        )
        await page.evaluate(async () => {
          await document.fonts.ready
          await Promise.all(
            [...document.images]
              .filter(
                (i) =>
                  i.getBoundingClientRect().top < innerHeight &&
                  i.getBoundingClientRect().left < innerWidth &&
                  i.offsetWidth > 0,
              )
              .map((i) => {
                i.loading = 'eager'
                return i.decode().catch(async (err) => {
                  if (!i.srcset) throw err
                  await new Promise(requestAnimationFrame)
                  await i.decode()
                })
              }),
          )
        })
        const issue = await page.evaluate(() => ({
          wide: document.documentElement.scrollWidth > innerWidth + 1,
          broken: [...document.images].filter((x) => x.complete && !x.naturalWidth).map((x) => x.src),
        }))
        if (issue.wide || issue.broken.length) errors.push(path + ' ' + w + ' ' + JSON.stringify(issue))
        const name = path.replaceAll('/', '-') || 'home'
        if (w === 390 && ['/agua-show-park/', '/destinos/zacarias/'].includes(path)) {
          await page.evaluate(async () =>
            Promise.all(
              Array.from(document.images, async (img) => {
                if (img.dataset.hires) img.srcset = img.dataset.hires
                img.loading = 'eager'
                await img.decode()
              }),
            ),
          )
        }
        await page.screenshot({
          path: screens + '/' + w + name + '.png',
          fullPage: w === 390 && ['/destinos/zacarias/', '/agua-show-park/'].includes(path),
        })
      }
      assert(
        !requests.some((u) => /youtube|tile\.openstreetmap|\.pdf$/.test(u)),
        'Carregamento antecipado',
      )
      js = Math.max(
        js,
        [...new Set(requests.filter((u) => u.endsWith('.js')))].reduce(
          (n, u) => n + gzipSync(readFileSync(folder + new URL(u).pathname)).length,
          0,
        ),
      )
      if (w === 390) {
        page.setDefaultTimeout(5000)
        await page.goto(url + '/')
        if (await page.locator('[data-feature="1"]').count()) {
          await page.tap('[data-feature="1"]')
          await page.waitForSelector('[data-feature="1"][aria-pressed="true"]')
        }
        if (edition().some((d) => d.id === 'agua-show-park')) {
          await page.goto(url + '/agua-show-park/')
          if (await page.locator('[data-pick="video"]').count()) {
            await page.tap('[data-pick="video"]')
            await page.waitForSelector('[data-pick="video"][aria-pressed="true"]')
            assert.equal(await page.locator('iframe').count(), 0)
            await page.tap('[data-preview]')
            await page.waitForSelector('#frame iframe')
            await page.keyboard.press('Escape')
            await page.waitForSelector('#frame iframe', { state: 'detached' })
            await page.waitForTimeout(180)
          }
          if (await page.locator('[data-pick="1"]').count()) {
            await page.tap('[data-pick="1"]')
            await page.waitForSelector('[data-pick="1"][aria-pressed="true"]')
            await page.tap('.stage .total')
            assert.match(await page.innerText('#credit'), /^2 /)
            await page.keyboard.press('Escape')
            await page.waitForSelector('#gallery', { state: 'hidden' })
          }
          await page.tap('.utility a[href="#revistas"]')
          await page.waitForURL('**/#revistas')
          assert.equal(await page.locator('.profile-book a[download]').count(), 2)
          for (const el of await page.locator('.profile-book img').all())
            await el.evaluate((i: HTMLImageElement) => i.decode())
          await page.screenshot({ path: screens + '/guias-perfil.png' })
        }
        await page.goto(url + '/explorar/')
        await page.fill('#q', 'multipark')
        if (edition().some((d) => d.id === 'multiparque'))
          assert.equal(await page.locator('#results article:visible').count(), 1)
        await page.fill('#q', 'zacarias')
        await page.locator('#results article:visible').first().waitFor()
        assert.equal(await page.locator('#results article:visible').count(), 1)
        await page.click('[data-save="zacarias"]')
        await page.click('#results article:visible a')
        if ((await page.locator('.photos button').count()) >= 3) {
          await page.click('[data-show="1"]')
          await page.click('#next')
          assert.match(await page.innerText('#credit'), /^3 /)
          await page.goBack()
          await page.waitForSelector('#gallery', { state: 'hidden' })
        }
        if (await page.locator('[data-video]').count()) {
          await page.click('[data-video]')
          await page.waitForSelector('#frame iframe')
          await page.keyboard.press('Escape')
          await page.waitForTimeout(150)
        }
        await page.click('.back')
        await page.waitForURL('**/explorar/**')
        assert.equal(await page.inputValue('#q'), 'zacarias')
        await page.goto(url + '/salvos/')
        assert.equal(await page.locator('#results article:visible').count(), 1)
        await page.goto(url + '/explorar/')
        await page.click('[data-panel]')
        await page.selectOption('#city', { label: 'Gaspar' })
        await page.click('#apply')
        await page.waitForTimeout(200)
        assert.equal(
          Number(await page.getAttribute('#results', 'data-total')),
          all.filter((d) => d.city === 'Gaspar').length,
        )
        await page.click('#clear')
        await page.fill('#q', 'tartarugas')
        assert(await page.locator('[data-id="tamar-florianopolis"]').isVisible())
        await page.fill('#q', 'abcxyz')
        assert(await page.locator('.empty').isVisible())
        await page.click('#clear')
        await page.click('#mapbtn')
        await page.waitForSelector('.leaflet-container')
      }
      await page.close()
    }
  } finally {
    await browser.close()
    server.close()
  }
  assert.equal(errors.length, 0, errors.join(', '))
  assert(js < 80000)
  const result = {
    revision: digest(folder).id,
    pages: pages.length,
    socialImages: previews.size,
    js,
    pdfs,
    personalized: personalizadas.length,
    reviewPhotos: edition()
      .flatMap((x) => x.photos)
      .filter((x) => x.rights === 'review').length,
  }
  put(report + '/audit.json', result)
  return result
}
