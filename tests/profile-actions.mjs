// Verifica as ações do HTML final, sem enviar mensagens ou realizar reservas.
import { load } from 'cheerio'
import { readFileSync, statSync } from 'node:fs'
import assert from 'node:assert/strict'
import { edition, gps, waze, visitorChannels, link } from '../packages/schemas/catalog.ts'
import { issuePath } from '../packages/schemas/issues.ts'

const list = edition('site', false)
const counts = { destinos: list.length, links: 0, rotas: 0, canais: 0, whatsapp: 0, capas: 0, videos: 0 }
for (const d of list) {
  const $ = load(readFileSync('dist' + link(d) + 'index.html', 'utf8'))
  const check = (selector, url) => {
    assert(
      $(selector)
        .toArray()
        .some((a) => $(a).attr('href') === url),
      d.id + ' • ' + selector + ' • ' + url,
    )
  }
  check(
    'a',
    d.category === 'parques-aquaticos' ? '/parques-aquaticos/' : '/categorias/' + d.category + '/',
  )
  const channels = visitorChannels(d),
    wa = channels.find(([name]) => name === 'WhatsApp')?.[1]
  const actions = d.links.filter(
    (a) => !wa || !['wa.me', 'api.whatsapp.com'].includes(new URL(a.url).hostname),
  )
  check('a', d.site)
  if (actions[0]) check('.primary a', actions[0].url)
  for (const { url, label } of actions) {
    check('#planejar a', url)
    assert($('#planejar').text().includes(label), d.id + ' ' + label)
    counts.links++
  }
  for (const a of d.links.filter((a) => !actions.includes(a)))
    assert.equal(new URL(wa).pathname, new URL(a.url).pathname, d.id)
  for (const [name, url] of channels) {
    check('a', url)
    counts.canais++
    if (name === 'WhatsApp') {
      check('.primary a', url)
      const u = new URL(url)
      assert.equal(u.pathname, '/' + d.whatsapp)
      assert(u.searchParams.get('text').includes('https://veraosc.com.br' + link(d)))
      counts.whatsapp++
    }
  }
  for (const url of [gps(d), waze(d)]) {
    check('#rota a', url)
    counts.rotas++
  }
  for (const kind of d.category === 'parques-aquaticos' ? ['geral', 'parques'] : ['geral']) {
    const base = '/guias/' + issuePath(kind, d.id)
    check('#revistas a[download]', base + '.pdf')
    assert(
      $('#revistas [data-share]')
        .toArray()
        .some((a) => $(a).attr('data-share') === base + '.pdf'),
      d.id,
    )
    for (const ext of ['.pdf', '.webp']) assert(statSync('dist' + base + ext).size > 0)
    counts.capas++
  }
  for (const action of $('.utility a').toArray()) assert.equal($($(action).attr('href')).length, 1, d.id)
  if (d.clip || d.video) {
    assert.equal($('#video').attr(d.clip ? 'data-file-clip' : 'data-video'), d.clip || d.video, d.id)
    counts.videos++
  }
  for (const t of d.details || []) {
    if (t.clip || t.video) {
      check('a[data-movie],a[data-clip]', t.clip || 'https://www.youtube.com/watch?v=' + t.video)
      counts.videos++
    }
  }
}
console.log('Ações verificadas', counts)
