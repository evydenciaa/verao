import { createHash } from 'node:crypto'
import { openSync, closeSync, readSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { sha } from '../cli/io.ts'

export type Entry = { path: string; size: number; hash: string; blocks?: [string, number][] }
type Source = { path: string; offset: number; size: number }
export type Transfer = { files: Entry[]; sources: Map<string, Source>; bytes: number; blocks: number }
export type Capabilities = {
  protocol: number
  gear: number
  cleanup?: { warning: boolean; removed: string[]; skipped: string[] }
  current: string
  history: string[]
  pending: null | { id: string; base: string }
  maxBytes: number
  maxFiles: number
  maxFileBytes: number
  maxManifestBytes: number
  maxBlocks: number
  maxBatchBytes: number
  maxBatchItems: number
  freeBytes: number
  reserveBytes: number
}
export type Estimate = {
  fits: boolean
  wouldRemove: string[]
  fingerprint: string
  id: string
  base: string
  missing: string[]
  bytes: number
  transferBytes: number
  files: number
  assembled: boolean
  active: boolean
  freeBytes: number
  requiredBytes: number
  reserveBytes: number
}
export const limits = {
  maxBytes: 8 * 1024 ** 3,
  maxFileBytes: 100_000_000,
  maxFiles: 10_000,
  maxBlocks: 750_000,
  maxManifestBytes: 64 * 1024 ** 2,
}
export function transferSize(
  sizes: number[],
  policy: Pick<Capabilities, 'maxBytes' | 'maxFiles' | 'maxFileBytes'> = limits,
) {
  if (!sizes.length || sizes.length > policy.maxFiles)
    throw Error('Quantidade de arquivos fora do limite de ' + policy.maxFiles.toLocaleString('pt-BR'))
  if (sizes.some((n) => !Number.isSafeInteger(n) || n <= 0 || n > policy.maxFileBytes))
    throw Error('Arquivo vazio ou acima de ' + policy.maxFileBytes / 1e6 + ' MB na edição')
  const bytes = sizes.reduce((a, b) => a + b, 0)
  if (bytes > policy.maxBytes) throw Error('Edição excede a cota de ' + policy.maxBytes + ' bytes')
  return bytes
}
// Versão 2 do receptor. Recomeçar após cada corte evita deslocar todo o PDF
// ao inserir uma matéria. Apenas SHA-256 completo identifica conteúdo.
const gear = Uint32Array.from({ length: 256 }, (_, i) =>
  createHash('sha256')
    .update(Buffer.from([i]))
    .digest()
    .readUInt32LE(0),
)
export function* chunks(data: Buffer) {
  let start = 0
  while (start < data.length) {
    let end = Math.min(start + 65536, data.length),
      acc = 0
    for (let k = start + 4095; k < end; k++) {
      acc = ((acc << 1) + gear[data[k]]) >>> 0
      if (!(acc & 16383)) {
        end = k + 1
        break
      }
    }
    yield data.subarray(start, end)
    start = end
  }
}

export function describe(folder: string, entries: string[][], split = true): Transfer {
  const sources = new Map<string, Source>()
  const files: Entry[] = []
  let blocks = 0
  for (const [path, hash] of entries) {
    if (!/^[-a-zA-Z0-9_./]{1,500}$/.test(path) || path.split('/').some((p) => !p || p.startsWith('.')))
      throw Error('Caminho público inválido')
    const data = readFileSync(resolve(folder, path))
    if (sha(data) !== hash) throw Error('A prova mudou em ' + path)
    const size = data.length
    const f: Entry = { path, hash, size }
    if (split && path.endsWith('.pdf')) {
      f.blocks = []
      let offset = 0
      for (const b of chunks(data)) {
        const key = sha(b)
        f.blocks.push([key, b.length])
        if (!sources.has(key)) sources.set(key, { path, offset, size: b.length })
        offset += b.length
        blocks++
      }
    } else sources.set(hash, { path, offset: 0, size })
    files.push(f)
  }
  return { files, sources, bytes: transferSize(files.map((f) => f.size)), blocks }
}
export function encode(t: Transfer, c: Capabilities) {
  if (c.protocol !== 2) throw Error('Receptor incompatível. A edição atual continua no ar.')
  transferSize(
    t.files.map((f) => f.size),
    c,
  )
  const body = Buffer.from(JSON.stringify({ files: t.files }))
  if (t.blocks > c.maxBlocks || body.length > c.maxManifestBytes)
    throw Error('Manifesto acima da cota da VPS')
  return body
}
export function differences(t: Transfer, previous: string[][]) {
  const before = new Map(previous.map(([path, hash]) => [path, hash]))
  const unique = new Set(before.values())
  let changed = 0,
    added = 0,
    same = 0,
    whole = 0
  for (const file of t.files) {
    if (!before.has(file.path)) added++
    else if (before.get(file.path) !== file.hash) changed++
    else same++
    before.delete(file.path)
    if (!unique.has(file.hash)) {
      whole += file.size
      unique.add(file.hash)
    }
  }
  return { changed, added, unchanged: same, removed: before.size, uniqueFileBytes: whole }
}
export function validateEstimate(t: Transfer, r: Estimate, id: string, base: string) {
  if (
    r.id !== id ||
    r.base !== base ||
    t.bytes !== r.bytes ||
    !Array.isArray(r.missing) ||
    new Set(r.missing).size !== r.missing.length
  )
    throw Error('Resposta de sessão inconsistente')
  let total = 0
  for (const h of r.missing) {
    const s = t.sources.get(h)
    if (!s) throw Error('Conteúdo solicitado fora da prova')
    total += s.size
  }
  if (total !== r.transferBytes) throw Error('Quantidade de bytes solicitada incorreta')
  return total
}
export function batches(
  t: Transfer,
  missing: string[],
  cap: Pick<Capabilities, 'maxBatchBytes' | 'maxBatchItems'>,
) {
  const list: string[][] = []
  let bytes = 0,
    group: string[] = []
  for (const h of missing) {
    const size = t.sources.get(h)?.size
    if (!size || size > cap.maxBatchBytes || cap.maxBatchItems < 1)
      throw Error('Lote incompatível com o receptor')
    if (
      bytes + size > Math.min(cap.maxBatchBytes, 32 * 1024 ** 2) ||
      group.length >= Math.min(8192, cap.maxBatchItems)
    ) {
      if (group.length) list.push(group)
      group = []
      bytes = 0
    }
    bytes += size
    group.push(h)
  }
  if (group.length) list.push(group)
  return list
}
export async function* streamBatch(
  folder: string,
  t: Transfer,
  hashes: string[],
  onBytes: (n: number) => void = () => {},
) {
  let current = '',
    fd: number | undefined
  try {
    for (const hash of hashes) {
      const part = t.sources.get(hash)
      if (!part) throw Error('Arquivo não autorizado')
      if (current !== part.path || fd === undefined) {
        if (fd !== undefined) {
          closeSync(fd)
          fd = undefined
        }
        fd = openSync(resolve(folder, part.path), 'r')
        current = part.path
      }
      const chunk = Buffer.allocUnsafe(part.size)
      let n = 0
      while (n < chunk.length) {
        const count = readSync(fd, chunk, n, chunk.length - n, part.offset + n)
        if (!count) throw Error('Leitura incompleta de ' + current)
        n += count
      }
      if (sha(chunk) !== hash) throw Error('A prova mudou no envio de ' + current)
      yield Buffer.from(chunk.length + ' ' + hash + '\n')
      yield chunk
      onBytes(n)
    }
    yield Buffer.from('END\n')
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}
