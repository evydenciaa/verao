import { execFileSync } from 'node:child_process'
import { readdirSync, existsSync, readFileSync } from 'node:fs'
import sharp from 'sharp'
import { dest, json, put, secret, sha, today } from './io.ts'
import { schema, verify, social } from '../schemas/catalog.ts'
import { sources } from './intake.ts'
import { source } from '../media/photos.ts'
export const rows = (id: string) =>
  existsSync(secret(id))
    ? readdirSync(secret(id))
        .filter((x) => x.endsWith('.source.json'))
        .map((x) => json(secret(id) + '/' + x))
    : []
export function inventory(id: string) {
  const dir = secret(id),
    pages = rows(id),
    raw = json(dest(id) + 'index.json', null)
  const allImages = pages.flatMap((p) => p.images),
    allVideos = pages.flatMap((p) => p.videos)
  const imgs = Array.from(new Map(allImages.map((i) => [i.url, i])).values())
  const proof = pages.map((p) => ({
    url: p.url,
    date: p.checked,
    hash: p.hash,
    title: p.title,
    actions: p.anchors.filter((a: any) =>
      /ingresso|passaporte|reserva|google.com\/maps|waze|bilheteria|programa/i.test(a.name + a.url),
    ),
    extracts: [
      ...p.text.matchAll(
        /.{0,36}(?:R\$\s*[1-9]|\d+h\b|acessibi|estacionamento|altura|documento|alimentação|restriç|crianças|meia-entrada).{1,105}/gi,
      ),
    ]
      .slice(0, 28)
      .map((x) => x[0]),
  }))
  const contacts = [
    ...new Set([
      ...(raw ? social(raw).map((x) => x[1]) : []),
      ...pages.flatMap((p) => p.contacts),
      ...pages.flatMap((p) => p.text.match(/(?:\+?55\s*)?\(\d{2}\)\s*\d{4,5}[-\s]\d{4}/g) || []),
      ...(raw?.whatsapp ? ['https://wa.me/' + raw.whatsapp] : []),
    ]),
  ]
  const crm = dir + '/crm.json',
    history = json(crm, { events: [], partnerships: [] })
  const service = raw
    ? [
        ...social(raw).map((x) => x[1]),
        ...contacts.filter((c) => /^mailto:[a-z0-9._+-]+@[a-z0-9.-]+$/i.test(c) || /^tel:\+55/.test(c)),
        ...(raw.facebook ? ['https://m.me/' + raw.facebook] : []),
      ]
    : []
  const manual: string[] = json(dir + '/canais-conferidos.json', []).map((c: { url: string }) => c.url)
  service.push(...manual)
  put(crm, {
    ...history,
    channels: [...new Set(service)],
    pendingReview: contacts.filter(
      (c) => !service.includes(c) && !service.includes('mailto:' + c.toLowerCase()),
    ),
    sources: sources(id),
    marketing: history.marketing || 'não confirmado',
  })
  const publishedVideos = [raw?.video, ...(raw?.details || []).map((d: { video?: string }) => d.video)]
    .filter(Boolean)
    .map((video) => 'https://www.youtube.com/watch?v=' + video)
  for (const t of [raw, ...(raw?.details || [])]) if (t?.clip) publishedVideos.push(t.clip)
  const videos = Array.from(new Set([...allVideos, ...publishedVideos]))
  const selectedPhotos = (raw?.photos || []).filter((p: { rights: string }) => p.rights !== 'withdrawn')
  const pending = !raw
    ? 'Preparar ficha conforme o schema e conferir unidade, fotos e fontes.'
    : !pages.length
      ? 'Coletar fontes.'
      : 'Comparar alterações com a ficha e confirmar os dados variáveis.'
  put(dir + '/inventory.json', {
    id,
    proof,
    images: imgs,
    selectedPhotos,
    videos,
    publishedVideos,
    channels: contacts,
    pending,
  })
  return {
    id,
    sources: pages.length,
    images: imgs.length,
    videos: videos.length,
    contacts: contacts.length,
    pending,
  }
}
export async function rank(id: string) {
  const d = verify(schema.parse(json(dest(id) + 'index.json')))
  const scores = []
  for (const p of d.photos) {
    if (p.rights === 'withdrawn') continue
    const file = await source(p)
    const { width, height } = await sharp(file).metadata()
    const area = width * height
    const score = Math.round(
      50 * Math.min(1, area / 600000) +
        (30 * Math.min(width / height, 1.6)) / 1.6 +
        20 * (p.alt.length > 7 ? 1 : 0.5),
    )
    scores.push({
      ...p,
      width,
      height,
      score,
      reason: 'Resolução, proporção para cartão e legenda. A ordem editorial da ficha prevalece.',
    })
  }
  scores.sort((a, b) => b.score - a.score)
  put(secret(id) + '/media.json', scores)
  return scores.map((x) => [x.key, x.score, x.rights])
}
export function contacts(id: string, record?: string) {
  const file = secret(id) + '/crm.json',
    data = json(file, { events: [], partnerships: [], channels: [] })
  if (record) {
    const r = JSON.parse(record)
    if (
      !r.channel ||
      ![
        'rascunho',
        'enviado',
        'automática',
        'resposta',
        'encaminhado',
        'sem retorno',
        'marketing confirmado',
        'permuta',
        'recusado',
      ].includes(r.state)
    )
      throw Error('Informe channel e state')
    const event = { ...r, recordedAt: new Date().toISOString() }
    if (r.state === 'permuta') data.partnerships.push(event)
    else data.events.push(event)
    put(file, data)
  }
  return { ...data, last: data.events.at(-1)?.state || 'sem tentativa' }
}
export function analyzeVideo(id: string) {
  const dir = secret(id),
    contract = json(dir + '/video-rights.json', {})
  if (
    !contract.permission ||
    !contract.file ||
    !contract.proof ||
    !contract.until ||
    contract.until < today()
  )
    throw Error('Forneça arquivo autorizado e registro em video-rights.json')
  const bytes = readFileSync(contract.file),
    hash = sha(bytes),
    target = dir + '/analysis-' + hash
  if (existsSync(target + '/complete.json')) return json(target + '/complete.json')
  put(target + '/source.json', { hash, at: today() })
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-i',
    contract.file,
    '-vf',
    'fps=1/12,scale=640:-2',
    '-frames:v',
    '50',
    target + '/scene-%03d.jpg',
  ])
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-i',
    contract.file,
    '-vn',
    '-ar',
    '16000',
    '-ac',
    '1',
    target + '/speech.wav',
  ])
  const result = {
    target,
    task: 'Revisar cenas por minutagem e transcrever somente voz autorizada.',
    transcript: false,
  }
  if (process.env.WHISPER_BIN && process.env.WHISPER_MODEL) {
    execFileSync(process.env.WHISPER_BIN, [
      '-m',
      process.env.WHISPER_MODEL,
      '-l',
      'pt',
      '-osrt',
      '-f',
      target + '/speech.wav',
    ])
    result.transcript = true
  }
  if (result.transcript) put(target + '/complete.json', result)
  return result
}
