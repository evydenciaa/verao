import { test } from 'node:test'
import assert from 'node:assert/strict'
import { transferSize } from '../packages/publishing/release.ts'

test('a edição pode passar de 1 GiB respeitando as cotas por arquivo e por versão', () => {
  const limit = [...Array(10).fill(100_000_000), 1024 ** 3 - 1_000_000_000]
  assert.equal(transferSize(limit), 1024 ** 3)
  assert.equal(transferSize([...limit, 1]), 1024 ** 3 + 1)
  assert.throws(() => transferSize(Array(86).fill(100_000_000)), /cota/)
  assert.throws(() => transferSize([100_000_001]), /100 MB/)
  assert.throws(() => transferSize([0]), /vazio/)
  assert.throws(() => transferSize(Array(10001).fill(1)), /10.000/)
})

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  describe,
  differences,
  streamBatch,
  batches,
  validateEstimate,
  type Estimate,
} from '../packages/publishing/transport.ts'
import { checkChannels, receiptMatches } from '../packages/publishing/release.ts'
import { verifyHeaders } from '../packages/publishing/public-proof.ts'
import { digest } from '../packages/cli/audit.ts'

test('o manifesto elimina repetições, limita os lotes e verifica os bytes no envio', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pacote-verao-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const name of ['um.pdf', 'dois.pdf']) writeFileSync(join(dir, name), Buffer.alloc(200000, 2))
  writeFileSync(join(dir, 'nova.html'), 'página')
  const { files } = digest(dir)
  const tr = describe(dir, files)
  const whole = describe(dir, files, false)
  assert.equal(whole.sources.size, 2)
  assert.equal(tr.blocks, 8)
  assert.equal(tr.sources.size, 3)
  const keys = [...tr.sources.keys()]
  const chunks = batches(tr, keys, { maxBatchBytes: 66000, maxBatchItems: 2 })
  assert.deepEqual(chunks.flat(), keys)
  assert.equal(chunks.length, 2)
  const diff = differences(tr, [['removido.pdf', files[0][1]]])
  assert.equal(diff.removed, 1)
  assert.equal(diff.uniqueFileBytes, Buffer.byteLength('página'))
  const p = {
    id: 'ab',
    base: 'cd',
    bytes: tr.bytes,
    missing: keys,
    transferBytes: keys.reduce((s, h) => s + tr.sources.get(h)!.size, 0),
  } as Estimate
  assert.equal(validateEstimate(tr, p, 'ab', 'cd'), p.transferBytes)
  assert.throws(() => validateEstimate(tr, { ...p, missing: [...keys, 'externo'] }, 'ab', 'cd'))
  assert.throws(() => validateEstimate(tr, { ...p, missing: [...keys, ...keys] }, 'ab', 'cd'))
  let sent = 0
  for await (const bytes of streamBatch(dir, tr, keys, (n) => (sent += n))) assert(bytes.length)
  assert.equal(sent, p.transferBytes)
  writeFileSync(join(dir, 'nova.html'), 'mudaram')
  await assert.rejects(async () => {
    for await (const _ of streamBatch(dir, tr, keys)) {
    }
  }, /mudou/)
})
test('reversão revalida o canal e a fonte até para mídias internas da revista', () => {
  const old = [['parque', 'hash', 'pdf', 'fonte']]
  checkChannels(old, [['parque', 'hash', 'both', 'fonte']])
  assert.throws(() => checkChannels(old, []))
  assert.throws(() => checkChannels(old, [['parque', 'hash', 'web', 'fonte']]))
  assert.throws(() => checkChannels(old, [['parque', 'hash', 'both', 'outra']]))
})
test('confere os metadados de PDFs com mais de 25 MB', () => {
  const f = { path: 'guia.pdf', size: 45000000, hash: '' }
  const h =
    'HTTP/2 200\r\nContent-Type: application/pdf\r\nContent-Length: 45000000\r\nCache-Control: no-cache\r\n'
  verifyHeaders(h, f)
  assert.throws(() => verifyHeaders(h.replace('45000000', '1234'), f))
  assert.throws(() => verifyHeaders(h.replace('application/pdf', 'text/html'), f))
})

test('uma resposta perdida só permite recuperar o recibo da mesma troca concluída', () => {
  const cap = { current: 'nova', history: ['nova', 'base', 'outra'], pending: null }
  assert(receiptMatches(cap, 'nova', 'base'))
  assert(!receiptMatches(cap, 'nova', 'outra'))
  assert(!receiptMatches({ ...cap, pending: { id: 'nova', base: 'base' } }, 'nova', 'base'))
  assert(!receiptMatches({ ...cap, current: 'outra' }, 'nova', 'base'))
  assert(receiptMatches({ ...cap, history: ['nova'] }, 'nova', 'none'))
})
