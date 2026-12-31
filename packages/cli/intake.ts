import { loadBuffer } from 'cheerio'
import { profileAnchors } from './bio.ts'
import { isIP } from 'node:net'
import { lookup } from 'node:dns/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { vault, sha, json, put, secret, dest, today, browserOptions, safe } from './io.ts'
export const seeds: Record<string, string> = json('content/seeds.json')
export const sources = (id: string): string[] => [
  ...new Set<string>(
    [
      seeds[id],
      ...(json(dest(id) + 'sources.json', {}).links || []),
      ...(json(dest(id) + 'index.json', {}).sources?.filter(
        (url: string) =>
          !url.includes('multiclubes.com.br') && !url.includes('wa.me/') && !url.includes('youtube.com'),
      ) || []),
      ...json(secret(id) + '/links.json', []),
    ].filter(Boolean),
  ),
]
// Links de perfil compartilhados pelo Instagram incluem parâmetros efêmeros.
export function cleanLink(input: string) {
  const url = new URL(input.trim().replace(/\\([:./])/g, '$1'))
  if (url.username || url.password || url.protocol !== 'https:')
    throw Error('Informe uma URL pública HTTPS.')
  if (/^(?:www\.|m\.)?instagram\.com$/i.test(url.hostname) && /^\/[\w.]+\/?$/.test(url.pathname)) {
    url.hostname = 'www.instagram.com'
    url.pathname = url.pathname.toLowerCase().replace(/\/?$/, '/')
    url.search = ''
    url.hash = ''
  }
  return url.href
}
function canonical(u: string) {
  const x = new URL(u)
  x.hash = ''
  for (const k of [...x.searchParams.keys()])
    if (/^(utm_|fbclid|gclid)/.test(k)) x.searchParams.delete(k)
  return x.href.replace('://www.', '://').replace(/\/$/, '')
}
function profileLinks(id: string) {
  const d = json(dest(id) + 'index.json', {})
  if (!d.site || d.brand === 'wow') return []
  return [
    d.instagram && 'https://www.instagram.com/' + d.instagram,
    d.facebook && 'https://www.facebook.com/' + d.facebook,
    d.video && 'https://www.youtube.com/watch?v=' + d.video,
  ].filter(Boolean)
}
export function intake(links: string[], selected?: string) {
  if (!links.length) throw Error('Informe os links de uma única unidade.')
  links = links.map(cleanLink)
  const list = links.map(canonical)
  const db = resolve(vault, 'drafts.json'),
    drafts: Record<string, string[]> = json(db, {})
  const hits = [...new Set([...Object.keys(seeds), ...Object.keys(drafts)])].filter((id) =>
    [...sources(id), ...profileLinks(id)].some((s) => list.includes(canonical(s))),
  )
  if (hits.length > 1 || (selected && hits.length && hits[0] !== selected))
    throw Error('Links de unidades diferentes. Separar os pedidos.')
  const id = safe(
    selected ||
      hits[0] ||
      new URL(list[0]).hostname.replace(/\./g, '-') + '-' + sha(list[0]).slice(0, 7),
  )
  const seen = sources(id),
    next = [...seen, ...links.filter((l) => !seen.some((s) => canonical(s) === canonical(l)))]
  put(secret(id) + '/links.json', [...new Set(next)])
  if (!seeds[id]) {
    drafts[id] = next
    put(db, drafts)
  }
  return id
}
const unique = (xs: string[]) => [...new Set(xs)]
export async function publicURL(url: string) {
  const u = new URL(url)
  if (
    u.protocol !== 'https:' ||
    u.port ||
    u.username ||
    u.password ||
    isIP(u.hostname) ||
    !u.hostname.includes('.')
  )
    throw Error('Origem inválida.')
  const ips = await lookup(u.hostname, { all: true })
  if (
    !ips.length ||
    ips.some(({ address: a }) =>
      /^(0\.|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|::|f[cd]|fe[89ab])/.test(a),
    )
  )
    throw Error('Destino de rede local.')
  return u.href
}
export function gallerySources($: ReturnType<typeof loadBuffer>, base: string) {
  const found = new Map<string, { url: string; alt: string; rights: string; thumbnail: string }>()
  $('img').each((_, el) => {
    const img = $(el)
    const absolute = (value?: string) => {
      if (!value || !value.trim() || value.startsWith('#')) return ''
      try {
        const u = new URL(value, base)
        return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''
      } catch {
        return ''
      }
    }
    const thumbnail = absolute(img.attr('data-src') || img.attr('src'))
    const add = (src: string) => {
      const url = absolute(src)
      if (url && url !== thumbnail && !found.has(url))
        found.set(url, { url, alt: img.attr('alt') || '', rights: 'pendente', thumbnail })
    }
    const full = img.closest('a[href]').attr('href') || ''
    if (/\.(jpe?g|png|webp|avif)([?#]|$)/i.test(full)) add(full)
    for (const k of ['data-full', 'data-large_image', 'data-zoom-image']) add(img.attr(k) || '')
    for (const element of [el, ...img.closest('picture').find('source').toArray()]) {
      const set = $(element).attr('data-srcset') || $(element).attr('srcset') || ''
      if (/^data:/i.test(set)) continue
      const best = set
        .split(',')
        .map((entry) => entry.trim().match(/^(\S+)\s+([0-9.]+)[wx]$/))
        .filter((e) => !!e)
        .sort((a, b) => Number(b[2]) - Number(a[2]))[0]
      if (best) add(best[1])
    }
  })
  return [...found.values()]
}
export async function extract(url: string, dynamic = false) {
  let link = url,
    r: Response | undefined
  for (let i = 0; i < 5; i++) {
    r = await fetch(await publicURL(link), {
      signal: AbortSignal.timeout(18000),
      redirect: 'manual',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; VeraoSC/1.0; editorial research)' },
    })
    if (!r.headers.get('location')) break
    link = new URL(r.headers.get('location')!, link).href
  }
  if (!r?.ok || !r.body || !r.headers.get('content-type')?.includes('html'))
    throw Error('Página indisponível ' + r?.status)
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const x of r.body) {
    size += x.byteLength
    if (size > 7000000) throw Error('HTML grande')
    chunks.push(x)
  }
  let html = Buffer.concat(chunks),
    summary = ''
  if (dynamic) {
    const browser = await chromium.launch(browserOptions())
    try {
      const p = await browser.newPage({ serviceWorkers: 'block' })
      await p.route('**/*', async (route) => {
        if (['image', 'media', 'font'].includes(route.request().resourceType())) return route.abort()
        try {
          await publicURL(route.request().url())
          await route.continue()
        } catch {
          await route.abort()
        }
      })
      await p.goto(link, { waitUntil: 'domcontentloaded', timeout: 25000 })
      await p.waitForTimeout(1600)
      if (new URL(url).hostname === 'www.instagram.com') {
        const head = p.locator('main header').first()
        await head.waitFor({ state: 'visible', timeout: 4500 }).catch(() => {})
        const close = p.getByRole('button', { name: /^(Fechar|Close)$/i }).first()
        if ((await close.isVisible()) && (await p.locator('[role="dialog"]').count()))
          await close.click({ timeout: 1200 }).catch(() => {})
        const label = await head.innerText({ timeout: 1000 }).catch(() => '')
        summary = label
          .split('\n')
          .filter((l) => /(?:^www\.|^https:\/\/| e mais \d+| and \d+ more)/i.test(l))
          .join(' ')
        const more = head.getByText(/(?:e mais \d+|and \d+ more|\+\s*\d+ outros?)\s*$/i).last()
        if ((await more.isVisible()) && !(await more.locator('xpath=ancestor-or-self::a').count())) {
          await more.click({ timeout: 2000 }).catch(() => {})
          await p
            .locator('[role="dialog"] a[href^="https://l.instagram.com/"]')
            .first()
            .waitFor({ timeout: 2200 })
            .catch(() => {})
        }
      }
      html = Buffer.from(await p.content())
    } finally {
      await browser.close()
    }
  }
  const $ = loadBuffer(html, { encoding: { defaultEncoding: 'utf-8' } }),
    absolute = (s?: string) => {
      try {
        if (s && !s.startsWith('#')) {
          let u = new URL(s, link)
          if (['http:', 'https:', 'mailto:', 'tel:'].includes(u.protocol)) return u.href
        }
      } catch {}
      return ''
    }
  const base = $('base[href]').attr('href')
  if (base) link = new URL(base, link).href
  const anchors = $('a[href]')
    .toArray()
    .map((el) => ({
      name: $(el).text().replace(/\s+/g, ' ').trim().slice(0, 80),
      url: absolute($(el).attr('href')),
    }))
    .filter((x) => x.url)
  const images = $('img')
    .toArray()
    .map((e) => ({
      url: absolute($(e).attr('data-src') || $(e).attr('src')),
      alt: $(e).attr('alt') || '',
      rights: 'pendente',
    }))
    .filter((x) => x.url)
  // Galerias do WordPress costumam ligar a miniatura ao arquivo em alta.
  const seenImages = new Set(images.map((i) => i.url))
  for (const item of gallerySources($, link))
    if (!seenImages.has(item.url)) {
      images.push(item)
      seenImages.add(item.url)
    }
  // A Wix oferece a mesma mídia em diferentes tamanhos na galeria pública.
  for (const { url, alt } of [...images]) {
    const original = url.match(
      /^https:\/\/static\.wixstatic\.com\/media\/[\w~-]+\.jpe?g(?=\/v1\/)/i,
    )?.[0]
    if (original && !seenImages.has(original)) {
      seenImages.add(original)
      images.push({ url: original, alt, rights: 'pendente' })
    }
  }
  for (const { name, url } of anchors) {
    if (!/^https:\/\/[^?#]+\.(?:jpe?g|avif|webp|png)(?:[?#]|$)/i.test(url) || seenImages.has(url))
      continue
    seenImages.add(url)
    images.push({ url, alt: name, rights: 'pendente' })
  }
  const videos = unique(
    [
      ...$('iframe,video,video source')
        .toArray()
        .map((el) => absolute($(el).attr('src'))),
      ...anchors.map((x) => x.url),
    ].filter((u) => /youtu|vimeo|\/reel|\.mp4|instagram.com\/p\//i.test(u)),
  )
  $('style,script,noscript,svg,template').remove()
  const profile = new URL(url).hostname === 'www.instagram.com'
  const text = (profile ? $('meta[name="description"]').attr('content') || '' : $('body').text())
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 85000)
  if (profile) {
    const handle = new URL(url).pathname.split('/')[1]
    if (!text.toLowerCase().includes('@' + handle.toLowerCase()))
      throw Error('Biografia pública indisponível')
    // O cabeçalho é a área da bio. Não misture os links do rodapé da Meta.
    const links = $('header a[href],a[href^="https://l.instagram.com/"]')
      .toArray()
      .map((el) => ({ url: absolute($(el).attr('href')), name: $(el).text().trim().slice(0, 80) }))
    anchors.splice(0, anchors.length, ...profileAnchors(links, text + ' ' + summary))
    images.length = 0
    videos.length = 0
  }
  const contacts = unique([
    ...anchors
      .filter((a) =>
        /wa\.me\/|whatsapp\.com|mailto:|tel:|facebook\.com|m\.me\/|instagram\.com/.test(a.url),
      )
      .map((a) => a.url),
    ...((profile
      ? text
      : $('body')
          .find('*')
          .contents()
          .toArray()
          .filter((n) => n.type === 'text')
          .map((n) => $(n).text())
          .join(' ')
    ).match(/[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}/g) || []),
  ])
  return {
    url,
    link,
    checked: today(),
    title: $('title').text(),
    text,
    anchors,
    contacts,
    images,
    videos,
    hash: sha(text + JSON.stringify([anchors, images, videos])),
  }
}
export async function discover(id: string, dynamic = false) {
  const dir = secret(id),
    list = sources(id)
  if (!list.length) throw Error('Destino sem fonte')
  let results: any[] = [],
    contacts: string[] = []
  for (const url of list) {
    const profile = /^https:\/\/www\.instagram\.com\/[\w.]+\/?$/.test(url)
    if (!profile && /instagram\.com|facebook\.com|youtu\.?be|wa\.me/.test(url)) {
      results.push({ url, canal: 'consulta manual ou conexão autorizada' })
      continue
    }
    const file = resolve(dir, sha(url).slice(0, 15) + '.source.json')
    try {
      const prev = json(file, {})
      const data = await extract(url, profile || dynamic)
      if (profile && !data.anchors.length && prev.anchors?.length)
        throw Error('Cabeçalho da bio não pôde ser reconfirmado')
      contacts.push(...data.contacts)
      if (prev.hash !== data.hash) {
        if (prev.hash) put(resolve(dir, 'history', prev.hash + '.json'), prev)
        put(file, data)
      }
      results.push({
        url,
        changed: data.hash !== prev.hash,
        images: data.images.length,
        videos: data.videos.length,
        chars: data.text.length,
      })
    } catch (e) {
      results.push({ url, erro: String(e), preservado: true })
    }
  }
  const crm = resolve(dir, 'crm.json'),
    old = json(crm, { events: [], partnerships: [], channels: [] })
  put(crm, { ...old, pendingReview: unique([...(old.pendingReview || []), ...contacts]), sources: list })
  put(resolve(dir, 'status.json'), { checked: today(), results })
  return { id, results }
}
