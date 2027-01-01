import assert from 'node:assert/strict'
import { mkdtempDisposableSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { printPlan } from '../apps/magazine/build.ts'
import { printKey, reusable } from '../apps/magazine/cache.ts'
import { directions } from '../apps/magazine/covers.ts'
import { dest, json, put, sha } from '../packages/cli/io.ts'
import { schema, type Place } from '../packages/schemas/catalog.ts'
import { issue, issueBatch, variants } from '../packages/schemas/issues.ts'

const sample = (id: string) => schema.parse(json(dest(id) + 'index.json'))
const key = (kind: string, list: Place[], profile?: string) =>
  printKey(printPlan(kind, profile, list).html, 'chromium', '1', 'render', ['font'])

test('o lote preserva a ordem, o perfil extra e a elegibilidade de cada edição avulsa', () => {
  const saved = process.env.VERAO_RELEASE
  try {
    for (const mode of ['0', '1']) {
      process.env.VERAO_RELEASE = mode
      const batch = issueBatch()
      assert.deepEqual(batch.jobs, variants())
      const ids = batch.issue('geral').map((d) => d.id)
      const extra = batch.jobs.find((job) => job.kind === 'geral' && !ids.includes(job.id))
      if (extra) {
        const selected = batch.issue('geral', extra.id)
        assert.deepEqual(selected, issue('geral', extra.id))
        assert.deepEqual(
          selected.map((d) => d.id),
          [extra.id, ...ids],
        )
        assert.deepEqual(
          batch.issue('geral').map((d) => d.id),
          ids,
        )
      }
      assert.deepEqual(batch.issue('parques', 'junkes'), issue('parques', 'junkes'))
      assert.throws(() => batch.issue('parques', 'wow-sao-jose'), /incompatível/)
      for (const { kind, id } of batch.jobs) {
        const list = batch.issue(kind, id)
        assert.equal(list[0].id, id)
        assert(list.every((d) => !d.service.hours && !d.service.pricing))
        if (mode === '1')
          assert(list.every((d) => d.photos.every((p) => p.rights === 'pdf' || p.rights === 'both')))
      }
    }
  } finally {
    if (saved === undefined) delete process.env.VERAO_RELEASE
    else process.env.VERAO_RELEASE = saved
  }
})

test('editar uma capa de apresentação afeta só o respectivo perfil e revista', () => {
  const a = sample('agua-show-park'),
    j = sample('junkes'),
    m = sample('multiparque')
  const editions = () => [
    key('geral', [a, j]),
    key('geral', [a, j], a.id),
    key('parques', [m, j]),
    key('parques', [j, m], j.id),
    key('geral', [j, a], j.id),
  ]
  const before = editions()
  const original = directions.junkes
  try {
    directions.junkes = [...original]
    directions.junkes[1]++
    const crop = editions()
    assert.deepEqual(crop.slice(0, -1), before.slice(0, -1))
    assert.notEqual(crop.at(-1), before.at(-1))
    directions.junkes[6] += ' Nova chamada.'
    const deck = editions()
    assert.deepEqual(deck.slice(0, -1), before.slice(0, -1))
    assert.notEqual(deck.at(-1), crop.at(-1))
  } finally {
    directions.junkes = original
  }
})

test('a chave distingue o que sai no miolo das informações exclusivas da web', () => {
  const j = sample('junkes')
  const general = () => key('geral', [j], j.id)
  const parks = () => key('parques', [j], j.id)
  const before = general(),
    special = parks()
  j.service.pricing = 'R$ 123'
  j.story += ' Texto substituído pelas três dicas.'
  j.details![2].body += ' Só no site.'
  j.photos[0].source = 'https://example.org/foto.jpg'
  assert.equal(general(), before)
  assert.equal(parks(), special)
  j.tip += ' Dica da revista geral.'
  assert.notEqual(general(), before)
  assert.equal(parks(), special)
  j.details![1].body += ' Dica de família.'
  assert.notEqual(parks(), special)
  const previous = general()
  j.coordinates = [-27, -49]
  assert.notEqual(general(), previous)
  j.quick![0] = '9h30'
  assert.throws(general, /horário/)
})

test('o plano usa somente os JPEGs da página e exige nova capa se a foto sair', () => {
  const j = sample('junkes')
  const plan = () => printPlan('geral', j.id, [j])
  const { html, images } = plan()
  assert.deepEqual(
    new Set(images.keys()),
    new Set(Array.from(html.matchAll(/src="([^"]+\.jpg)"/g), (m) => m[1])),
  )
  const cover = Array.from(images.values()).find((image) => image.role === 'cover')!
  const inner = Array.from(images.values()).find((image) => image.role === 'inner')!
  assert.notEqual(cover.photo, inner.photo)
  inner.photo.credit += ' (novo)'
  assert.notEqual(plan().html, html)
  const changed = plan().html
  inner.photo.hash = inner.photo.hash.slice(0, 6) + '0'.repeat(58)
  assert.notEqual(plan().html, changed)
  j.photos = j.photos.filter((p) => p !== cover.photo)
  assert.throws(plan, /Rever foto de capa/)
})

test('fontes, CSS, regra de renderização, versão do navegador e motor fazem parte da chave', () => {
  const before = printKey('html', 'chromium', '1', 'render', ['font'])
  assert.equal(before, printKey('html', 'chromium', '1', 'render', ['font']))
  assert.notEqual(before, printKey('html', 'chromium', '1', 'render', ['font2']))
  assert.notEqual(before, printKey('html<style></style>', 'chromium', '1', 'render', ['font']))
  assert.notEqual(before, printKey('html', 'chromium', '1', 'render2', ['font']))
  assert.notEqual(before, printKey('html', 'chromium', '2', 'render', ['font']))
  assert.notEqual(before, printKey('html', 'vivliostyle', '1', 'render', ['font']))
})

test('só reaproveita a dupla íntegra de PDF e miniatura com o manifesto atual', () => {
  using temp = mkdtempDisposableSync(join(tmpdir(), 'verao-pdf-'))
  const out = join(temp.path, 'guia'),
    meta = out + '.manifest.json'
  const record = {
    signature: 'chave',
    kind: 'geral',
    pages: 1,
    preview: sha('capa'),
    digest: sha('pdf'),
    bytes: 3,
  }
  const check = () => reusable(meta, out, 'chave', 'geral')
  put(meta, record)
  put(out + '.pdf', 'pdf')
  assert.equal(check(), undefined)
  put(out + '.webp', 'capa')
  assert.deepEqual(check(), record)
  assert.equal(reusable(meta, out, 'antiga', 'geral'), undefined)
  put(out + '.pdf', 'pDx')
  assert.equal(check(), undefined)
  put(out + '.pdf', 'pdf')
  put(out + '.webp', 'capx')
  assert.equal(check(), undefined)
  put(out + '.webp', 'capa')
  put(meta, '{')
  assert.equal(check(), undefined)
  put(meta, record)
  unlinkSync(out + '.pdf')
  assert.equal(check(), undefined)
})
