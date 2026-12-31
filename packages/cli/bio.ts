import { json, put, secret, dest, sha, today } from './io.ts'

type Anchor = { url: string; name: string }
type Page = { url: string; link: string; anchors: Anchor[]; text: string }
type Entry = { origin: string; label: string; url: string; type: string; depth: number }
const hosts = (host: string, names: string[]) => names.some((n) => host === n || host.endsWith('.' + n))
const hubs = [
  'linktr.ee',
  'linkpluzz.com',
  'beacons.ai',
  'bio.site',
  'linklist.bio',
  'linkr.bio',
  'lnk.bio',
  'linkin.bio',
  'meulink.bio',
  'taplink.cc',
  'msha.ke',
  'campsite.bio',
  'linkme.bio',
  'bit.ly',
  'instabio.cc',
  'bio.link',
  'link.bio',
  'linktree.com',
]
export function outgoing(value: string) {
  try {
    let u = new URL(value)
    if (['l.instagram.com', 'l.facebook.com', 'lm.facebook.com'].includes(u.hostname))
      u = new URL(u.searchParams.get('u') || '')
    if (u.protocol !== 'https:' || u.port || u.username || u.password || !u.hostname.includes('.'))
      return ''
    for (const k of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid|igsh|gclid|mc_cid|ref_src|text$)/i.test(k)) u.searchParams.delete(k)
      else if (/token|signature|password|session|auth|secret/i.test(k)) return ''
    }
    u.hash = ''
    return u.href
  } catch {
    return ''
  }
}
export function classify(url: string, label = '') {
  const u = new URL(url),
    host = u.hostname
  if (hosts(host, ['wa.me', 'whatsapp.com', 'm.me'])) return 'mensagem'
  if (
    hosts(host, ['facebook.com', 'instagram.com', 'tiktok.com', 'threads.net', 'threads.com', 'x.com'])
  )
    return 'rede social'
  if (hosts(host, ['youtube.com', 'youtu.be', 'vimeo.com'])) return 'vídeo'
  if (
    hosts(host, ['waze.com', 'maps.app.goo.gl', 'maps.google.com']) ||
    (host.includes('google.') && u.pathname.startsWith('/maps'))
  )
    return 'rota'
  if (hosts(host, hubs) || /^\/(links|bio|link-na-bio)\/?$/.test(u.pathname)) return 'agregador'
  if (/ingress|bilhete|comprar|reserv|passaporte|loja/i.test(label + ' ' + host + u.pathname))
    return 'venda ou reserva'
  return 'site candidato'
}
export function profileAnchors(anchors: Anchor[], text: string) {
  const urls = [...text.matchAll(/(?:https:\/\/|www\.)[^\s<>"()]+/gi)].map((m) => ({
    url: m[0].startsWith('www.') ? 'https://' + m[0] : m[0],
    name: 'Texto da bio',
  }))
  const dedup = new Map<string, Anchor>()
  for (const a of [...anchors, ...urls]) {
    const url = outgoing(a.url)
    if (
      !url ||
      (hosts(new URL(url).hostname, [
        'instagram.com',
        'meta.com',
        'meta.ai',
        'threads.com',
        'muse.ai',
        'facebook.com',
      ]) &&
        !a.url.startsWith('https://l.instagram.com/'))
    )
      continue
    dedup.set(url, { url, name: a.name })
  }
  return [...dedup.values()]
}
// As ações de navegação ficam separadas das páginas aprovadas para a ficha.
export async function trace(origin: string, links: Anchor[], read: (url: string) => Promise<Page>) {
  const queue = links.map((a) => ({ ...a, depth: 1, origin }))
  const visited = new Set<string>([origin]),
    entries: Entry[] = [],
    issues: string[] = []
  let hops = 0
  while (queue.length && entries.length < 40) {
    const item = queue.shift()!,
      url = outgoing(item.url)
    if (!url || visited.has(url)) continue
    visited.add(url)
    const type = classify(url, item.name)
    entries.push({ origin: item.origin, url, label: item.name, type, depth: item.depth })
    if (type !== 'agregador' || item.depth > 2 || hops >= 6) continue
    hops++
    try {
      const page = await read(url)
      if (outgoing(page.link) !== url && outgoing(page.link))
        queue.push({ url: page.link, name: 'Redirecionamento', depth: item.depth + 1, origin: url })
      for (const a of page.anchors) {
        const link = outgoing(a.url)
        if (!link || new URL(link).hostname === new URL(url).hostname) continue
        queue.push({ url: link, name: a.name, depth: item.depth + 1, origin: url })
      }
    } catch {
      issues.push('Não foi possível ler o agregador ' + url)
    }
  }
  if (queue.length) issues.push('Há outros links para revisar.')
  return { entries, issues }
}
export async function bio(
  id: string,
  pages: Page[],
  read: (url: string) => Promise<Page>,
  observed?: string[],
  missing?: number,
) {
  const dir = secret(id),
    d = json(dest(id) + 'index.json', {})
  const instagram = pages.find((p) => /^https:\/\/www\.instagram\.com\/[\w.]+\/?$/.test(p.url))
  const origin = instagram?.url || (d.instagram ? 'https://www.instagram.com/' + d.instagram + '/' : '')
  const saved = dir + '/bio-observada.json'
  if (observed?.length) {
    if (!origin || observed.some((u) => !outgoing(u)))
      throw Error('Confira o perfil e os links visíveis da bio.')
    if (missing !== undefined && (!Number.isInteger(missing) || missing < 0))
      throw Error('Quantidade de links faltantes inválida')
    put(saved, { origin, links: observed.map(outgoing), date: today(), missing: missing ?? null })
  }
  const obs = json(saved, {})
  const extra: Anchor[] =
    obs.origin === origin ? obs.links.map((url: string) => ({ url, name: 'Link observado na bio' })) : []
  const known = json(dir + '/agregadores.json', {})
  const expand = async (url: string) => {
    try {
      return await read(url)
    } catch (error) {
      if (!known[url]?.checked || !known[url]?.anchors?.length) throw error
      return { url, link: url, text: '', anchors: known[url].anchors }
    }
  }
  const result = await trace(origin, [...extra, ...(instagram?.anchors || [])], expand)
  for (const p of pages.filter((p) => classify(p.url) === 'agregador')) {
    if (result.entries.some((e) => e.url === p.url)) continue
    const nested = await trace(p.url, p.anchors, read)
    result.entries.push(...nested.entries)
    result.issues.push(...nested.issues)
  }
  if (!instagram) result.issues.push('Bio pública indisponível ou ainda sem coleta.')
  if (!result.entries.length)
    result.issues.push('Conferir links do cabeçalho e a opção “e mais” no perfil.')
  const missingCount =
    extra.length + (obs.missing || 0) - result.entries.filter((e) => e.depth === 1).length
  if (obs.origin === origin && missingCount > 0)
    result.issues.push('Ainda falta conferir ' + missingCount + ' link(s) da bio.')
  const site = d.site || null
  const sameHandle = pages
    .filter(
      (p) =>
        site &&
        new URL(p.url).hostname === new URL(site).hostname &&
        p.anchors.some((a) => {
          try {
            const u = new URL(a.url)
            return (
              hosts(u.hostname, ['instagram.com']) &&
              u.pathname.toLowerCase().replace(/\/$/, '') === '/' + d.instagram
            )
          } catch {
            return false
          }
        }),
    )
    .map((p) => p.url)
  const report = {
    id,
    date: today(),
    origin,
    site,
    biography: instagram?.text || null,
    aggregatorEvidence: known,
    observation: obs.origin === origin ? obs.date : null,
    siteRefersToProfile: sameHandle,
    ...result,
  }
  const file = dir + '/bio.json',
    old = json(file, null)
  if (old && JSON.stringify(old) !== JSON.stringify(report))
    put(dir + '/history/bio-' + sha(JSON.stringify(old)) + '.json', old)
  put(file, report)
  return report
}
