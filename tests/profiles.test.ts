import test from 'node:test'
import assert from 'node:assert/strict'
import { trace, profileAnchors, outgoing } from '../packages/cli/bio.ts'
import { cleanLink } from '../packages/cli/intake.ts'
import { issue, variants } from '../packages/schemas/issues.ts'
import { catalog, ed } from '../packages/schemas/catalog.ts'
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
