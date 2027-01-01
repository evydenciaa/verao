import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, edition, eligible, ed, verify, schema, gps } from '../packages/schemas/catalog.ts'
import { safe } from '../packages/cli/io.ts'
import { publicURL } from '../packages/cli/intake.ts'
const site = catalog(),
  geral = catalog('geral'),
  special = catalog('parques')
test('seleções das duas primeiras edições por identidade', () => {
  const number = ed('site').number
  if (number > 2 || ed('geral').number !== number || ed('parques').number !== number) return
  assert.deepEqual([site.length, geral.length, special.length], number === 1 ? [14, 10, 5] : [18, 14, 9])
  if (number === 2) {
    const parks = special.filter((d) =>
      ['multiparque', 'agua-show-park', 'recanto-da-natureza', 'recanto-do-sol'].includes(d.id),
    )
    assert.equal(parks.length, 4)
    assert.equal(new Set(parks.map(gps)).size, 4)
    assert.ok(parks.every((d) => d.instagram && d.whatsapp && d.video && d.photos.length >= 3))
    assert.equal(
      new Set(parks.flatMap((d) => d.photos.map((p) => p.hash))).size,
      parks.flatMap((d) => d.photos).length,
    )
  }
  assert.deepEqual(
    geral.map((x) => x.id).sort(),
    site
      .filter((x) => x.brand !== 'wow')
      .map((x) => x.id)
      .sort(),
  )
  assert.deepEqual(
    special.map((x) => x.id).sort(),
    geral
      .filter((x) => x.category === 'parques-aquaticos')
      .map((x) => x.id)
      .sort(),
  )
  assert.equal(new Set(site.filter((d) => d.brand === 'wow').map(gps)).size, 4)
})
test('serviço exclusivo na web', () => {
  for (const kind of ['geral', 'parques'])
    assert(edition(kind).every((d) => !d.service.hours && !d.service.pricing))
})
test('visita e permuta dependem de prova privada', () => {
  assert.throws(() => verify({ ...site[0], id: 'ficticio', badges: ['visita'] }))
  assert.throws(() => verify({ ...site[0], id: 'ficticio', badges: ['parceiro'] }))
})
test('excluir contatos internos e protocolos inválidos', () => {
  assert(!schema.safeParse({ ...site[0], marketing: 'exemplo' }).success)
  assert(!schema.safeParse({ ...site[0], site: 'javascript:0' }).success)
  assert.throws(() => safe('../fora'))
})
test('licença por canal', () => {
  const p = site[0].photos[0]
  assert(!eligible({ ...p, rights: 'web' }, 'pdf', true))
  assert(!eligible({ ...p, rights: 'review' }, 'web', false))
  assert(eligible({ ...p, rights: 'pdf' }, 'pdf', false))
  assert(!eligible({ ...p, rights: 'withdrawn' }, 'web', true))
})
test('a coleta exige endereços de sites públicos', async () => {
  await assert.rejects(publicURL('https://127.0.0.1/'))
  await assert.rejects(publicURL('file:///etc'))
})
test('dois serviços no mesmo endereço', () =>
  assert.equal(site.find((x) => x.id === 'casarao-do-vale')!.links.length, 2))

import { routes } from '../packages/schemas/routes.ts'
import { json } from '../packages/cli/io.ts'
test('roteiros e mapa cobrem cada destino uma única vez', () => {
  const map = json('content/categories/map.json')
  for (const group of [site, geral, special]) {
    assert.deepEqual(
      routes(group)
        .flatMap((r) => r.places.map((d) => d.id))
        .sort(),
      group.map((d) => d.id).sort(),
    )
    for (const d of group) assert.equal(map[d.city]?.length, 2, d.city)
  }
  if (ed('site').number === 3) {
    assert.deepEqual([site.length, geral.length, special.length], [25, 21, 9])
    assert.equal(new Set(site.map((x) => x.city)).size, 15)
  }
})

test('a abertura prática tem três decisões e os vídeos usam uma fonte por tópico', () => {
  const park = special.find((d) => d.id === 'cascaneia')!
  assert.equal(park.quick?.length, 3)
  assert(!schema.safeParse({ ...park, quick: ['Brincar', 'Pausa'] }).success)
  const clip = park.details!.find((t) => t.clip)!
  assert(clip?.clip)
  assert.throws(() => verify({ ...park, details: [{ ...clip, video: park.video }] }))
  assert.throws(() => verify({ ...park, video: '' }))
  assert(
    !schema.safeParse({ ...park, details: [{ ...clip, clip: 'https://example.org/pagina' }] }).success,
  )
  assert(
    !schema.safeParse({ ...park, details: [{ ...clip, clip: 'http://example.org/filme.mp4' }] }).success,
  )
  assert(
    schema.safeParse({ ...park, details: [{ ...clip, clip: 'https://example.org/filme.mp4?t=1' }] })
      .success,
  )
})
