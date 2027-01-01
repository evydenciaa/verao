import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog } from '../packages/schemas/catalog.ts'
import { forWeb, posterFor, webDirection, webPosition } from '../packages/media/web-covers.ts'

test('as escolhas do álbum identificam fotos distintas do próprio destino', () => {
  const list = catalog()
  for (const d of list) {
    const config = webDirection[d.id]
    if (!config) continue
    const [x, y, cover, preview, ...album] = config
    const keys = [cover, preview, ...album]
    assert.ok(
      [x, y].every((n) => n >= 0 && n <= 100),
      d.id,
    )
    assert.equal(new Set(keys).size, keys.length, d.id)
    for (const key of keys)
      assert.equal(d.photos.filter((p) => p.hash.startsWith(key)).length, 1, d.id + ' ' + key)
    const original = d.photos.map((p) => p.hash)
    const ordered = forWeb(d)
    assert.deepEqual(
      d.photos.map((p) => p.hash),
      original,
    )
    assert.equal(webPosition(ordered.photos[0]), x + '% ' + y + '%')
    assert.deepEqual(
      ordered.photos.slice(0, album.length + 1).map((p) => p.hash.slice(0, 6)),
      [cover, ...album],
    )
    assert.equal(posterFor(ordered)?.hash.slice(0, 6), preview)
  }
})

test('retirar imagens da seleção pública não reintroduz a capa ou a prévia', () => {
  const d = catalog().find((d) => webDirection[d.id] && d.photos.length > 2)!
  const sorted = forWeb(d)
  const photo = sorted.photos.slice(1).find((p) => p !== posterFor(sorted))!
  const partial = forWeb({ ...d, photos: [photo] })
  assert.deepEqual(partial.photos, [photo])
  assert.equal(posterFor(partial), photo)
  assert.equal(posterFor(forWeb({ ...d, photos: [] })), undefined)
})
