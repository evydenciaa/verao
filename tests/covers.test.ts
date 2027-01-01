import { test } from 'node:test'
import assert from 'node:assert/strict'
import { catalog, eligible } from '../packages/schemas/catalog.ts'
import { coverArt, directions } from '../apps/magazine/covers.ts'

test('a capa usa somente a foto liberada e preserva o nome da unidade', () => {
  const photos = new Set<string>()
  for (const place of catalog()) {
    const d = { ...place, photos: place.photos.filter((p) => eligible(p, 'pdf', false)) }
    for (const park of d.category === 'parques-aquaticos' ? [false, true] : [false]) {
      const key = d.id + (park ? ':p' : '')
      if (!directions[key]) continue
      const result = coverArt(d, park, true)
      assert.equal(result.lines.join(' '), d.name.replace(/^(Parque Aquático |Hotel Fazenda )/, ''))
      assert(result.photo && d.photos.includes(result.photo))
      assert(!photos.has(result.photo.hash), 'Capa repetida em ' + key)
      photos.add(result.photo.hash)
      assert.throws(
        () => coverArt({ ...d, photos: d.photos.filter((p) => p !== result.photo) }, park, true),
        /Rever foto/,
      )
    }
  }
})
test('a escolha principal não depende da ordem da galeria e há alternativa para novos perfis', () => {
  for (const park of [true, false]) {
    const d = catalog(park ? 'parques' : 'geral').find(
      (d) => d.id === (park ? 'multiparque' : 'agua-show-park'),
    )!
    const original = coverArt(d, park, false)
    assert(original.photo && eligible(original.photo, 'pdf', false))
    assert.equal(coverArt({ ...d, photos: [...d.photos].reverse() }, park, false).photo, original.photo)
    const alternate = coverArt({ ...d, id: 'teste-novo', name: 'Um passeio diferente' }, park, true)
    assert.equal(alternate.lines.join(' '), 'Um passeio diferente')
    assert.equal(alternate.photo, d.photos[0])
  }
})

import { assertFirstListing } from '../packages/cli/audit.ts'
test('a ordem do sumário distingue as duas unidades da Heróis da Pizza', () => {
  const bc = { id: 'bc', name: 'Heróis da Pizza', city: 'Balneário Camboriú' }
  const floripa = { id: 'floripa', name: 'Heróis da Pizza Floripa', city: 'Florianópolis' }
  const page = 'Heróis da Pizza Floripa Florianópolis 23 Heróis da Pizza Balneário Camboriú 35'
  assertFirstListing(page, [floripa, bc])
  assert.throws(() => assertFirstListing(page, [bc, floripa]), /Ordem/)
  assert.throws(
    () => assertFirstListing('Heróis da Pizza Floripa Florianópolis 23', [bc, floripa]),
    /ausente/,
  )
})
