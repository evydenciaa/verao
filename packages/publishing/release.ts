import { execFileSync, spawn } from 'node:child_process'
import { pipeline } from 'node:stream/promises'
import { isIPv4 } from 'node:net'
import { homedir } from 'node:os'
import { existsSync, cpSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { vault, put, json, safe, sha } from '../cli/io.ts'
import { digest, audit, tree } from '../cli/audit.ts'
import { catalog, edition } from '../schemas/catalog.ts'
const base = resolve(vault, 'reviews')
export function rev(id?: string) {
  const key = safe(id || json(vault + '/latest.json', {}).id || 'missing')
  if (!/^[a-f0-9]{16}$/.test(key)) throw Error('Revisão desconhecida')
  return { id: key, folder: resolve(base, key), files: resolve(base, key, 'site') }
}
import {
  transferSize,
  describe,
  encode,
  validateEstimate,
  batches,
  streamBatch,
  differences,
  type Transfer,
  type Capabilities,
  type Estimate,
} from './transport.ts'
import { publicCheck } from './public-proof.ts'
import { issuePath, variants } from '../schemas/issues.ts'
export { transferSize }
export function capabilities(): Capabilities {
  const state = JSON.parse(remote('capabilities'))
  if (
    state.protocol !== 2 ||
    !Array.isArray(state.history) ||
    !/^([a-f0-9]{16}|none)$/.test(state.current)
  )
    throw Error('A origem precisa do receptor v2. Nenhuma troca foi feita.')
  return state
}
function inventory() {
  const places = catalog()
  return {
    source: sha(JSON.stringify(places)),
    media: places.flatMap((d) =>
      d.photos
        .filter((p) => ['web', 'pdf', 'both'].includes(p.rights))
        .map((p) => [d.id, p.hash, p.rights, p.source]),
    ),
  }
}
export function checkChannels(saved: string[][], current: string[][]) {
  const active = new Map(
    current.map(([id, hash, rights, source]) => [JSON.stringify([id, hash, source]), rights]),
  )
  if (!saved.length) throw Error('Falta o inventário de mídia')
  for (const [id, hash, channel, source] of saved) {
    const rights = active.get(JSON.stringify([id, hash, source]))
    if (!rights || (channel !== rights && rights !== 'both'))
      throw Error('Canal de mídia sem autorização atual em ' + id)
  }
}
export async function snapshot() {
  if (process.env.VERAO_RELEASE === '1') transferSize(tree('dist').map((file) => statSync(file).size))
  const hash = digest('dist'),
    r = rev(hash.id)
  const report = await audit('dist', r.folder)
  if (!existsSync(r.files)) cpSync('dist', r.files, { recursive: true })
  if (digest(r.files).id !== r.id) throw Error('Cópia da prévia diferente')
  const photos = edition()
    .flatMap((d) => d.photos)
    .filter((p) => p.rights === 'review')
    .map((p) => p.hash)
  const seen = json(vault + '/latest.json', {})
  const previous = seen.id ? json(rev(seen.id).folder + '/manifest.json', {}) : {}
  const before = new Map(previous.files || [])
  const changes = hash.files.filter(([k, h]) => before.get(k) !== h).map(([k]) => k)
  const removed = (previous.files || [])
    .filter(([k]: string[]) => !hash.files.some(([s]) => s === k))
    .map(([k]: string[]) => k)
  const info = inventory()
  put(r.folder + '/channels.json', { id: r.id, ...info })
  put(r.folder + '/manifest.json', {
    ...hash,
    source: info.source,
    report,
    changes,
    removed,
    photos,
    mode: process.env.VERAO_RELEASE === '1' ? 'public' : 'review',
  })
  put(vault + '/latest.json', { id: r.id })
  return { review: r.id, changed: changes.length, removed: removed.length, folder: r.folder, ...report }
}
export function checkRelease(id: string, rollback = false) {
  const r = rev(id),
    m = json(r.folder + '/manifest.json')
  if (
    !m ||
    m.mode !== 'public' ||
    m.photos.length ||
    m.report.revision !== r.id ||
    m.id !== r.id ||
    digest(r.files).id !== r.id
  )
    throw Error('Esta revisão não é publicável. Gere uma prova pública, confira direitos e integridade.')
  transferSize(tree(r.files).map((file) => statSync(file).size))
  const active = inventory()
  const saved = json(r.folder + '/channels.json')
  if (
    !saved ||
    saved.id !== id ||
    saved.source !== m.source ||
    sha(JSON.stringify(m.files)).slice(0, 16) !== id
  )
    throw Error('Inventário privado da revisão ausente ou inconsistente')
  checkChannels(saved.media, active.media)
  for (const [name] of m.files)
    if (
      name.startsWith('fotos/') &&
      !saved.media.some(
        ([, hash, rights]: string[]) =>
          ['web', 'both'].includes(rights) && name.startsWith('fotos/' + hash.slice(0, 18)),
      )
    )
      throw Error('Foto fora da seleção ' + name)
  if (!rollback) {
    if (m.source !== active.source) throw Error('Catálogo mudou')
    for (const v of variants())
      if (!existsSync(resolve(r.files, 'guias', issuePath(v.kind, v.id) + '.pdf')))
        throw Error('Revista de ' + v.id + ' ausente')
  }
  return r
}
export function approve(id: string, confirm: string) {
  const r = checkRelease(id)
  if (confirm !== 'APROVAR-' + id) throw Error('Confirmação não corresponde à revisão')
  put(r.folder + '/approval.json', { id, at: new Date().toISOString() })
  return r.id
}
function connection() {
  const host = process.env.VERAO_SSH || json(vault + '/origin.json', {}).host
  if (typeof host !== 'string' || !/^verao-deploy@[a-zA-Z0-9][\w.-]*$/.test(host))
    throw Error('Confira VERAO_SSH no manual')
  const key = process.env.VERAO_KEY || resolve(homedir(), '.ssh', 'verao_sc_ed25519')
  return [
    '-T',
    '-i',
    key,
    '-o',
    'IdentitiesOnly=yes',
    '-o',
    'StrictHostKeyChecking=yes',
    '-o',
    'BatchMode=yes',
    '-o',
    'ConnectTimeout=40',
    '-o',
    'ConnectionAttempts=2',
    '-o',
    'ServerAliveInterval=30',
    '-o',
    'ServerAliveCountMax=4',
    host,
  ]
}
function remote(command: string, input: Buffer = Buffer.alloc(0)) {
  return execFileSync('ssh', [...connection(), command], {
    encoding: 'utf8',
    input,
    maxBuffer: 64 * 1024 ** 2,
    windowsHide: true,
    timeout: 30 * 60_000,
  }).trim()
}
function expect(command: string, id: string) {
  if (remote(command) !== id) throw Error('Revisão inesperada da origem')
}
export function originStatus() {
  return remote('status')
}
export async function* pack(folder: string) {
  const { files } = digest(folder)
  for (const [name, hash] of files) {
    const data = readFileSync(resolve(folder, name))
    if (sha(data) !== hash) throw Error('Arquivo alterado durante o envio')
    yield Buffer.from(data.length + ' ' + name + '\n')
    yield data
  }
  yield Buffer.from('END\n')
}
async function upload(
  r: ReturnType<typeof rev>,
  t: Transfer,
  parts: string[],
  count: (n: number) => void,
) {
  const p = spawn('ssh', [...connection(), 'send ' + r.id], {
    stdio: ['pipe', 'pipe', 'inherit'],
    windowsHide: true,
    timeout: 30 * 60_000,
  })
  let out = ''
  p.stdout.on('data', (chunk) => (out += chunk))
  const sent = new Promise<void>((ok, no) => {
    p.on('error', no)
    p.on('close', (code) =>
      code === 0 && out.trim() === r.id
        ? ok()
        : no(Error('A origem não confirmou a transferência do lote')),
    )
  })
  try {
    await Promise.all([sent, pipeline(streamBatch(r.files, t, parts, count), p.stdin)])
  } catch (e) {
    p.kill()
    throw e
  }
}
function manifestFor(id: string): string[][] {
  if (id === 'none') return []
  const m = json(rev(id).folder + '/manifest.json')
  if (!m || sha(JSON.stringify(m.files)).slice(0, 16) !== id) return []
  return m.files
}
// Se o SSH caiu após a confirmação na VPS, finalize apenas o recibo privado.
// A consulta de estado precisa demonstrar que esta mesma troca já terminou.
export function receiptMatches(
  cap: Pick<Capabilities, 'current' | 'pending' | 'history'>,
  id: string,
  previous: string,
) {
  return (
    cap.current === id &&
    !cap.pending &&
    cap.history[0] === id &&
    (cap.history[1] ?? 'none') === previous
  )
}
async function recoverReceipt(
  r: ReturnType<typeof rev>,
  cap: Capabilities,
  t: Transfer,
  fingerprint: string,
) {
  const record = json(r.folder + '/progress.json', {})
  if (
    !['validado', 'confirmado'].includes(record.phase) ||
    record.id !== r.id ||
    record.summary?.fingerprint !== fingerprint ||
    record.summary.base !== record.previous ||
    !receiptMatches(cap, r.id, record.previous)
  )
    return
  const file = r.folder + '/deployment.json'
  const proof = record.proof ?? (await publicCheck(r.id, t.files, manifestFor(record.previous)))
  const current = capabilities()
  if (!receiptMatches(current, r.id, record.previous))
    throw Error('A revisão ativa mudou antes da recuperação do recibo')
  const result = {
    ...record,
    at: new Date().toISOString(),
    rollback: record.rollback ?? false,
    phase: 'confirmado',
    proof,
    history: current.history,
    cleanup: current.cleanup,
    freeAfter: current.freeBytes,
    recovered: true,
  }
  put(file, result)
  put(r.folder + '/progress.json', { ...result, phase: 'registrado' })
  return result
}
export async function deploy(id: string, rollback = false, dryRun = false, wholeFiles = false) {
  const start = Date.now()
  const r = checkRelease(id, rollback)
  if (rollback && json(r.folder + '/deployment.json', {}).id !== id)
    throw Error('Revisão sem histórico de publicação')
  if (!dryRun && json(r.folder + '/approval.json', {}).id !== id)
    throw Error('Aprovação da edição ausente')
  const edge = process.env.VERAO_EDGE_IP
  if (edge && !isIPv4(edge)) throw Error('IPv4 de verificação inválido')
  const files = manifestFor(id)
  let cap: Capabilities
  try {
    cap = capabilities()
  } catch (e) {
    if (!dryRun) throw Error('Origem v2 indisponível. Não foi possível confirmar a base.', { cause: e })
    const t = describe(r.files, files, !wholeFiles)
    return {
      local: true,
      id,
      bytes: t.bytes,
      files: t.files.length,
      blocked: 'Sem confirmação da versão na VPS. Estimativa incremental indisponível.',
    }
  }
  if (cap.pending && cap.pending.id !== id)
    throw Error('Conclua a validação pendente da revisão ' + cap.pending.id)
  if (cap.gear !== 1 && !wholeFiles)
    throw Error('O receptor não suporta Gear v1. Simule novamente com --dry-run --whole-files.')
  const last = cap.pending?.base ?? cap.current
  if (rollback && !cap.history.includes(id))
    throw Error('Esta revisão não está entre as recuperações da VPS')
  const previous = manifestFor(last)
  const t = describe(r.files, files, !wholeFiles && cap.current !== id)
  const body = encode(t, cap)
  const key = id + ' ' + last
  const delta = previous.length ? differences(t, previous) : undefined
  const ask = (action: string) => {
    const p = JSON.parse(remote(action + ' ' + key, body)) as Estimate
    validateEstimate(t, p, id, last)
    if (p.fingerprint !== sha(JSON.stringify(files))) throw Error('Origem não reconheceu o manifesto')
    return p
  }
  const { missing, ...planned } = ask(dryRun ? 'estimate' : 'plan')
  const summary = {
    ...planned,
    wouldRemove: planned.active && !cap.pending ? [] : planned.wouldRemove,
    mode: t.blocks ? 'gear-v1' : 'files',
    blocks: t.blocks,
    manifestBytes: body.length,
    uniqueFileBytes: delta?.uniqueFileBytes,
    missingItems: missing.length,
    headroomBytes: planned.freeBytes - planned.reserveBytes - planned.requiredBytes,
  }
  if (dryRun) return { ...summary, dryRun }
  if (planned.active && !cap.pending) {
    const recovered = await recoverReceipt(r, cap, t, planned.fingerprint)
    return { ...summary, dryRun, recoveredReceipt: !!recovered }
  }
  if (!planned.fits) throw Error('Sem espaço para a montagem da revisão')
  if (rollback && !planned.assembled) throw Error('Recuperação ausente na VPS')
  let retries = 0,
    sentBytes = 0,
    controlBytes = body.length,
    confirmedBatches = 0
  let proof: Awaited<ReturnType<typeof publicCheck>> | undefined
  const times: Record<string, number> = {}
  const progress = (phase: string) => {
    times[phase] = Date.now() - start
    put(r.folder + '/progress.json', {
      id,
      previous: last,
      rollback,
      proof,
      phase,
      sentBytes,
      retries,
      confirmedBatches,
      controlBytes,
      times,
      summary,
    })
    console.error(
      phase + ' · ' + sentBytes + ' bytes de conteúdo · ' + Math.round(times[phase] / 1000) + ' s',
    )
  }
  progress('planejado')
  if (!planned.assembled) {
    let list = missing
    while (true) {
      try {
        for (const group of batches(t, list, cap)) {
          await upload(r, t, group, (n) => (sentBytes += n))
          controlBytes += 4 + group.reduce((s, h) => s + String(t.sources.get(h)!.size).length + 66, 0)
          confirmedBatches++
          progress('lote')
        }
        progress('enviado')
        expect('assemble ' + key, id)
        break
      } catch (err) {
        if (++retries > 2) throw err
        cap = capabilities()
        if (cap.current !== last && cap.current !== id)
          throw Error('A versão ativa mudou. Refaça a simulação.')
        const again = ask('plan')
        controlBytes += body.length
        if (again.assembled) break
        list = again.missing
        progress('retomando')
      }
    }
  }
  progress('montado')
  checkRelease(id, rollback)
  if (!planned.active) {
    try {
      expect('activate ' + key, id)
    } catch (error) {
      const now = capabilities()
      if (now.current !== id || now.pending?.id !== id || now.pending.base !== last) throw error
    }
  }
  progress('ativado')
  try {
    proof = await publicCheck(id, t.files, previous)
  } catch (err) {
    const now = capabilities()
    if (now.current === id && now.pending?.id === id && now.pending.base === last) {
      if (last !== 'none') checkRelease(last, true)
      expect('activate ' + last + ' ' + id, last)
      progress('revertido')
    }
    throw err
  }
  progress('validado')
  try {
    expect('confirm ' + key, id)
  } catch (error) {
    const now = capabilities()
    if (now.current !== id) throw error
    if (now.pending?.id === id && now.pending.base === last) expect('confirm ' + key, id)
    else if (now.pending || now.history[0] !== id) throw error
  }
  let final: Capabilities
  try {
    final = capabilities()
  } catch {
    console.error('Confirmação recebida. Repetindo a consulta do histórico.')
    final = capabilities()
  }
  if (final.pending || final.current !== id || final.history[0] !== id)
    throw Error('Não foi possível confirmar a revisão ativa')
  progress('confirmado')
  const result = {
    id,
    previous: last,
    rollback,
    at: new Date().toISOString(),
    summary,
    sentBytes,
    retries,
    confirmedBatches,
    controlBytes,
    times,
    proof,
    history: final.history,
    cleanup: final.cleanup,
    freeAfter: final.freeBytes,
  }
  put(r.folder + '/deployment.json', result)
  progress('registrado')
  return result
}
