import { test } from 'node:test'
import assert from 'node:assert/strict'
import { transferSize } from '../packages/publishing/release.ts'

test('o limite da VPS inclui todas as versões por perfil e permite exatamente 1 GiB', () => {
  const limit = [...Array(10).fill(100_000_000), 1024 ** 3 - 1_000_000_000]
  assert.equal(transferSize(limit), 1024 ** 3)
  assert.throws(() => transferSize([...limit, 1]), /1 GiB/)
  assert.throws(() => transferSize([100_000_001]), /100 MB/)
  assert.throws(() => transferSize([0]), /vazio/)
  assert.throws(() => transferSize(Array(10001).fill(1)), /10.000/)
})
