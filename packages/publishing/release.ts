import { execFileSync } from 'node:child_process'
import { existsSync, cpSync, readFileSync } from 'node:fs'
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
export async function snapshot() {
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
export function deploy(id: string, rollback = false) {
  const r = checkRelease(id, rollback)
  if (rollback && !existsSync(r.folder + '/deployment.json'))
    throw Error('A revisão não possui histórico de publicação')
  if (json(r.folder + '/approval.json', {}).id !== id) throw Error('Aprovação da edição ausente')
  const host = process.env.VERAO_SSH
  if (!host || host.startsWith('root@') || !/^[a-zA-Z0-9][\w.-]*@[a-zA-Z0-9][\w.-]*$/.test(host))
    throw Error('Configure VERAO_SSH conforme o manual')
  const dir = '/srv/verao-sc',
    remote = dir + '/releases/' + r.id
  const ssh = (cmd: string) =>
    execFileSync('ssh', ['-o', 'BatchMode=yes', host, cmd], { encoding: 'utf8' }).trim()
  const manifest =
    digest(r.files)
      .files.map(([name, hash]) => hash + '  ' + name)
      .join('\n') + '\n'
  put(r.folder + '/SHA256SUMS', manifest)
  if (!rollback) {
    ssh('set -e; mkdir -p ' + dir + '/releases; test ! -e ' + remote + '; mkdir ' + remote)
    execFileSync('scp', ['-o', 'BatchMode=yes', '-r', r.files + '/.', host + ':' + remote + '/'])
    execFileSync('scp', [
      '-o',
      'BatchMode=yes',
      r.folder + '/SHA256SUMS',
      host + ':' + remote + '.checks',
    ])
  }
  const check =
    'cd ' +
    remote +
    " && echo '" +
    sha(manifest) +
    '  ' +
    remote +
    ".checks' | sha256sum -c - >/dev/null && sha256sum --strict -c " +
    remote +
    '.checks >/dev/null'
  ssh(check)
  const last = ssh('readlink -f ' + dir + '/current || true')
  const swap = (to: string) =>
    ssh('set -e; cd ' + dir + '; ln -s ' + to + ' next-' + id + '; mv -Tf next-' + id + ' current')
  swap(remote)
  try {
    for (const p of ['index.html', 'guias/verao-sc.pdf', 'guias/parques-aquaticos.pdf']) {
      const bytes = execFileSync(
        'curl',
        [
          '-fsS',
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
    if (last.startsWith(dir + '/releases/') && /^[a-f0-9]{16}$/.test(last.split('/').pop()!)) swap(last)
    else ssh('cd ' + dir + ' && test "$(readlink current)" = ' + remote + ' && unlink current')
    throw e
  }
  put(r.folder + '/deployment.json', { id, previous: last, rollback, at: new Date().toISOString() })
  return { id, previous: last }
}
