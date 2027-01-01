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
// Mesmos limites de recebimento de infra/receive.py. Uma edição por perfil
// pode ocupar o espaço restante mesmo quando cada revista cabe sozinha.
export function transferSize(sizes: number[]) {
  if (sizes.length > 10000) throw Error('Mais de 10.000 arquivos na edição')
  if (sizes.some((size) => size < 1 || size > 100_000_000))
    throw Error('Arquivo vazio ou acima de 100 MB na edição')
  const total = sizes.reduce((sum, size) => sum + size, 0)
  if (total > 1024 ** 3)
    throw Error('A edição ultrapassa o limite de 1 GiB da VPS em ' + (total - 1024 ** 3) + ' bytes')
  return total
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
  put(r.folder + '/manifest.json', {
    ...hash,
    source: sha(JSON.stringify(catalog())),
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
  const pub = catalog().flatMap((x) => x.photos)
  for (const f of tree(r.files).filter((x) => x.includes('fotos'))) {
    const b = f.split(/[\\/]/).pop()!
    if (!pub.some((p) => ['web', 'both'].includes(p.rights) && b.startsWith(p.hash.slice(0, 18))))
      throw Error('Mídia fora da seleção')
  }
  if (!rollback && m.source !== sha(JSON.stringify(catalog()))) throw Error('Catálogo mudou')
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
    'ConnectTimeout=12',
    '-o',
    'ServerAliveInterval=30',
    '-o',
    'ServerAliveCountMax=4',
    host,
  ]
}
function remote(command: string) {
  return execFileSync('ssh', [...connection(), command], { encoding: 'utf8', timeout: 120000 }).trim()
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
async function upload(r: ReturnType<typeof rev>) {
  const p = spawn('ssh', [...connection(), 'put ' + r.id], {
    stdio: ['pipe', 'pipe', 'inherit'],
    windowsHide: true,
    // Uma revisão de 1 GiB pode levar mais de 15 minutos em uma conexão de 10 Mbit/s.
    // As sondagens SSH acima interrompem uma conexão que deixou de responder.
    timeout: 45 * 60_000,
  })
  let out = ''
  p.stdout.on('data', (chunk) => (out += chunk))
  const sent = new Promise<void>((ok, no) => {
    p.on('error', no)
    p.on('close', (code) =>
      code === 0 && out.trim() === r.id
        ? ok()
        : no(Error('A origem não confirmou a transferência da revisão')),
    )
  })
  await Promise.all([sent, pipeline(pack(r.files), p.stdin)])
}
export async function deploy(id: string, rollback = false) {
  const r = checkRelease(id, rollback)
  if (rollback && !existsSync(r.folder + '/deployment.json'))
    throw Error('A revisão não possui histórico de publicação')
  if (json(r.folder + '/approval.json', {}).id !== id) throw Error('Aprovação da edição ausente')
  // Durante uma troca de DNS, permite verificar pela borda já conferida, mantendo TLS e o nome do site.
  const edge = process.env.VERAO_EDGE_IP
  if (edge && !isIPv4(edge)) throw Error('IPv4 de verificação inválido')
  const last = remote('status')
  if (!/^(none|[a-f0-9]{16})$/.test(last)) throw Error('Resposta inválida da origem')
  if (last === id) throw Error('Esta revisão já está no ar')
  if (rollback) remote('verify ' + id)
  else {
    // Uma transferência suspensa pode ser retomada sem reescrever uma versão já validada.
    if (json(r.folder + '/uploaded.json', {}).id === id) remote('verify ' + id)
    else {
      await upload(r)
      put(r.folder + '/uploaded.json', { id, at: new Date().toISOString() })
    }
  }
  remote('activate ' + id + ' ' + last)
  try {
    for (const p of ['index.html', 'guias/verao-sc.pdf', 'guias/parques-aquaticos.pdf']) {
      const bytes = execFileSync(
        'curl',
        [
          '-fsS',
          '--retry',
          '2',
          ...(edge ? ['--resolve', 'veraosc.com.br:443:' + edge] : []),
          '--max-time',
          '45',
          'https://veraosc.com.br/' + (p === 'index.html' ? '' : p) + '?rev=' + id,
        ],
        { maxBuffer: 20000000 },
      )
      if (sha(bytes) !== sha(readFileSync(resolve(r.files, p))))
        throw Error('Arquivo publicado difere da prova')
    }
  } catch (e) {
    remote('activate ' + last + ' ' + id)
    throw e
  }
  put(r.folder + '/deployment.json', { id, previous: last, rollback, at: new Date().toISOString() })
  return { id, previous: last }
}
