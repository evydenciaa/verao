import test from 'node:test'
import assert from 'node:assert/strict'
import { trace, profileAnchors, outgoing } from '../packages/cli/bio.ts'
import { loadBuffer } from 'cheerio'
import { cleanLink, gallerySources } from '../packages/cli/intake.ts'
import { issue, variants } from '../packages/schemas/issues.ts'
import { catalog, ed, visitorChannels, social, link } from '../packages/schemas/catalog.ts'
test('galeria conserva a miniatura de referência e a maior foto indicada no HTML', () => {
  const $ = loadBuffer(
    Buffer.from(
      '<a href="/fotos/barco-lg.jpg"><picture><source srcset="s.webp 350w, g.webp 1200w"><img alt="Barco" src="p.jpg" data-srcset="a.jpg 2x, b.jpg 1x"></picture></a><a href="/compra"><img src="logo.png" data-full="javascript:void(0)"></a>',
    ),
  )
  const rows = gallerySources($, 'https://example.org/sc/')
  assert.deepEqual(
    rows.map((r) => r.url),
    [
      'https://example.org/fotos/barco-lg.jpg',
      'https://example.org/sc/a.jpg',
      'https://example.org/sc/g.webp',
    ],
  )
  assert(
    rows.every(
      (r) =>
        r.thumbnail === 'https://example.org/sc/p.jpg' && r.rights === 'pendente' && r.alt === 'Barco',
    ),
  )
})
test('mensagem ao visitante identifica o perfil sem mudar o cadastro comercial', () => {
  for (const d of catalog()) {
    const wa = visitorChannels(d).find(([k]) => k === 'WhatsApp')?.[1]
    if (!d.whatsapp) {
      assert.equal(wa, undefined)
      continue
    }
    assert.equal(social(d).find(([k]) => k === 'WhatsApp')?.[1], 'https://wa.me/' + d.whatsapp)
    const url = new URL(wa!)
    assert.equal(url.pathname, '/' + d.whatsapp)
    assert(url.searchParams.get('text')?.includes('https://veraosc.com.br' + link(d)))
  }
})
test('links compartilhados, bio e agregadores', async () => {
  const profile = 'https://www.instagram.com/aguashowpark/'
  assert.equal(
    cleanLink('https' + String.fromCharCode(92) + '://www.instagram.com/AGUASHOWPARK?evlk=x'),
    profile,
  )
  assert.equal(outgoing('https://example.org/?token=abc'), '')
  const hubs = profileAnchors(
    [
      {
        name: 'links',
        url:
          'https://l.instagram.com/?u=' +
          encodeURIComponent('https://linktr.ee/exemplo?utm_source=instagram'),
      },
      { url: 'https://www.instagram.com/about/', name: 'Meta' },
    ],
    'Conheça www.example.org',
  )
  const reads: string[] = []
  const graph = await trace(profile, hubs, async (url) => {
    reads.push(url)
    return {
      url,
      link: url,
      text: '',
      anchors: [
        { url: 'https://linktr.ee/exemplo', name: 'ciclo' },
        { url: 'https://wa.me/551100000000?text=Oi', name: 'WhatsApp' },
        { url: 'https://example.org/ingressos', name: 'Comprar ingresso' },
      ],
    }
  })
  assert.deepEqual(reads, ['https://linktr.ee/exemplo'])
  assert.deepEqual(
    graph.entries.map((x) => x.type),
    ['agregador', 'site candidato', 'mensagem', 'venda ou reserva'],
  )
  assert.equal(graph.entries.at(-1)?.origin, reads[0])
  assert.equal(graph.entries[2].url, 'https://wa.me/551100000000')
})
test('um destaque por perfil e especial só para parques, sem alterar a edição principal', () => {
  const before = ed('geral')
  const places = catalog()
  assert.equal(
    variants().length,
    places.length + places.filter((d) => d.category === 'parques-aquaticos').length,
  )
  for (const { id, kind } of variants()) {
    const selected = issue(kind, id)
    assert.equal(selected[0].id, id)
    assert.deepEqual(
      selected.map((d) => d.id),
      [id, ...ed(kind).ids.filter((k) => k !== id)],
    )
    assert(selected.every((d) => !d.service.hours && !d.service.pricing))
  }
  assert.throws(() => issue('parques', 'herois-da-pizza-bc'))
  assert.deepEqual(ed('geral'), before)
})
test('nenhuma foto em estudo entra em capa pública', () => {
  const saved = process.env.VERAO_RELEASE
  try {
    process.env.VERAO_RELEASE = '1'
    for (const { kind, id } of variants())
      assert(issue(kind, id).every((d) => d.photos.every((p) => ['pdf', 'both'].includes(p.rights))))
  } finally {
    if (saved === undefined) delete process.env.VERAO_RELEASE
    else process.env.VERAO_RELEASE = saved
  }
})

test('sumário e índice aquático crescem sem alterar a ordem nem repetir matérias', async () => {
  const { batches, waterIndex } = await import('../apps/magazine/art.ts')
  const parks = catalog('parques')
  for (const count of [1, 6, 7, 9, 10, 13, 25, 40, 99]) {
    const units = Array.from({ length: count }, (_, i) => ({
      ...parks[i % parks.length],
      id: 'unidade-' + i,
    }))
    const pages = batches(units, 6)
    assert.deepEqual(pages.flat(), units)
    assert.ok(pages.every((p) => p.length <= 6 && p.length >= 1))
    assert.ok(Math.abs(pages[0].length - pages.at(-1)!.length) <= 1)
    const grouped = waterIndex([
      { name: 'Litoral', places: units.slice(0, 3) },
      { name: 'Vale', places: units.slice(3) },
    ])
    assert.deepEqual(
      grouped.flat().flatMap((g) => g.places),
      units,
    )
    assert.ok(grouped.every((page) => page.flatMap((g) => g.places).length <= 9))
  }
})
