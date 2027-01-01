import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { isIPv4 } from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'
import type { Entry } from './transport.ts'

// Baixa cada URL em fluxo. Uma tentativa parcial nunca contamina a seguinte.
async function request(route: string, head: boolean) {
  const edge = process.env.VERAO_EDGE_IP
  if (edge && !isIPv4(edge)) throw Error('IPv4 de verificação inválido')
  const p = spawn(
    'curl',
    [
      '-q',
      '-fsS',
      '--max-time',
      head ? '25' : '120',
      ...(head ? ['-I'] : []),
      ...(edge ? ['--resolve', 'veraosc.com.br:443:' + edge] : []),
      'https://veraosc.com.br' + route,
    ],
    { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true },
  )
  const hash = createHash('sha256')
  let headers = ''
  p.stdout.on('data', (chunk) => {
    if (head) headers += chunk.toString()
    else hash.update(chunk)
  })
  await new Promise<void>((resolve, reject) => {
    p.on('error', reject)
    p.on('close', (code) => (code === 0 ? resolve() : reject(Error('HTTP indisponível em ' + route))))
  })
  return head ? headers : hash.digest('hex')
}
export function publicHash(route: string) {
  return request(route, false)
}
export function verifyHeaders(headers: string, file: Entry) {
  const size = headers.match(/^content-length:\s*(\d+)/im)
  if (
    !/^HTTP\/\S+ 200\b/m.test(headers) ||
    !/^content-type:\s*application\/pdf\b/im.test(headers) ||
    (size && Number(size[1]) !== file.size) ||
    !/^cache-control:.*\b(no-cache|must-revalidate)\b/im.test(headers)
  )
    throw Error('Cabeçalhos inesperados em ' + file.path)
}
export async function publicCheck(id: string, files: Entry[], previous: string[][]) {
  const before = new Map(previous.map(([p, h]) => [p, h]))
  const pdfs = files.filter((f) => f.path.endsWith('.pdf'))
  const probes = new Set([
    'index.html',
    'explorar/index.html',
    'roteiros/index.html',
    'parques-aquaticos/index.html',
    'guias/verao-sc.pdf',
    'guias/parques-aquaticos.pdf',
  ])
  for (const file of files)
    if (/^[a-z0-9-]+\/index\.html$/.test(file.path) && before.get(file.path) !== file.hash)
      probes.add(file.path)
  for (const name of ['verao-sc.pdf', 'parques-aquaticos.pdf']) {
    const options = pdfs.filter(
      (f) => f.path.startsWith('guias/destaques/') && f.path.endsWith('/' + name),
    )
    const sample = options.find((f) => before.get(f.path) !== f.hash) ?? options.at(0)
    if (sample) probes.add(sample.path)
  }
  const byPath = new Map(files.map((f) => [f.path, f]))
  const checks = pdfs.map((f) => async () => verifyHeaders(await request('/' + f.path, true), f))
  for (const path of probes) {
    const f = byPath.get(path)
    if (!f) throw Error('Arquivo obrigatório ausente ' + path)
    const url = '/' + path.replace(/index\.html$/, '')
    checks.push(async () => {
      if ((await publicHash(url)) !== f.hash) throw Error('Conteúdo público diferente em ' + url)
    })
    if (!path.includes('/') || path.startsWith('guias/') || path === 'explorar/index.html')
      checks.push(async () => {
        if ((await publicHash(url + '?rev=' + id)) !== f.hash)
          throw Error('Revisão pública diferente em ' + url)
      })
  }
  let at = 0,
    failed: unknown
  async function worker() {
    while (!failed && at < checks.length) {
      const check = checks[at++]
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await check()
          break
        } catch (err) {
          if (attempt === 2) {
            failed = err
            return
          }
          await wait((attempt + 1) * 1500)
        }
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker))
  if (failed) throw failed
  return { pdfHeaders: pdfs.length, checks: checks.length, verified: [...probes] }
}
