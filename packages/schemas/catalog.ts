import { z } from 'zod'
import { json, dest, today, secret } from '../cli/io.ts'
export const categories = {
  'parques-aquaticos': ['Parques aquáticos', 'Água', 'waves'],
  fazendas: ['Hotéis fazenda', 'Fazendas', 'tractor'],
  hospedagem: ['Resorts', 'Resorts', 'hotel'],
  tematicos: ['Parques temáticos', 'Parques', 'ferris-wheel'],
  gastronomia: ['Onde comer', 'Comer', 'utensils'],
  natureza: ['Natureza e animais', 'Natureza', 'leaf'],
  coberto: ['Diversão coberta', 'Cobertos', 'tent'],
}
export const seals = {
  pesquisa: 'Pesquisa editorial',
  verificado: 'Perfil verificado',
  visita: 'Visitado pela família',
  autoral: 'Fotografia autoral',
  avaliacao: 'Avaliação da família',
  parceiro: 'Parceiro Verão SC',
}
const text = z.string().trim().min(1),
  key = z.string().regex(/^[a-z0-9_-]+$/),
  url = z.url({ protocol: /^https$/ }),
  date = z.iso.date()
export const schema = z
  .object({
    id: key,
    brand: key,
    name: text,
    city: text,
    address: text,
    coordinates: z.tuple([z.number().min(-30).max(-25), z.number().min(-54).max(-48)]).optional(),
    category: z.enum(Object.keys(categories) as (keyof typeof categories)[]),
    site: url,
    links: z.array(z.object({ label: text, url })).min(1),
    instagram: z.string().regex(/^[\w.]*$/),
    facebook: z.string().regex(/^[\w.]*$/),
    whatsapp: z.string().regex(/^(55\d{10,11})?$/),
    video: z.string().regex(/^([\w-]{11})?$/),
    clip: url.refine((s) => new URL(s).pathname.endsWith('.mp4')).optional(),
    caption: z.string(),
    videoAuthor: text.optional(),
    story: text,
    title: text,
    tip: text,
    note: text,
    tags: z.array(text).min(1),
    attractions: z.array(text).min(1),
    quick: z.tuple([text, text, text]).optional(),
    details: z
      .array(
        z
          .object({
            title: text,
            body: text,
            author: text.optional(),
            clip: url.refine((s) => new URL(s).pathname.endsWith('.mp4')).optional(),
            video: z
              .string()
              .regex(/^[\w-]{11}$/)
              .optional(),
          })
          .strict(),
      )
      .min(1)
      .optional(),
    service: z.object({ hours: text, pricing: text, until: date }),
    sources: z.array(url).min(1),
    checked: date,
    badges: z.array(z.enum(Object.keys(seals) as (keyof typeof seals)[])),
    photos: z.array(
      z.object({
        key,
        alt: text,
        source: url,
        credit: text,
        rights: z.enum(['review', 'web', 'pdf', 'both', 'withdrawn']),
        hash: z.string().regex(/^[0-9a-f]{64}$/),
      }),
    ),
  })
  .strict()
export type Place = z.infer<typeof schema>
export type Photo = Place['photos'][number]
export const ed = (kind: string) =>
  z
    .object({ number: z.number().int().positive(), date, ids: z.array(key).min(1) })
    .parse(json('content/editions/' + kind + '.json'))
export function verify(d: Place) {
  if (d.clip && (d.video || !d.videoAuthor)) throw Error('Confira a fonte do vídeo principal de ' + d.id)
  if (d.details?.some((topic) => topic.video) && (!d.video || !d.videoAuthor))
    throw Error('Informe o vídeo principal e o canal dos vídeos de ' + d.id)
  for (const t of d.details || []) {
    if ((t.clip && t.video) || (t.author && !t.video) || (t.clip && !d.video && !d.clip))
      throw Error('Confira o formato e a autoria do vídeo em ' + d.id)
  }
  const approval = json(secret(d.id) + '/evidence.json', {})
  for (const s of d.badges)
    if (s !== 'pesquisa' && !approval[s]?.proof) throw Error(d.id + ' sem evidência de ' + s)
  for (const p of d.photos)
    if (['web', 'pdf', 'both'].includes(p.rights)) {
      const license = approval.media?.[p.hash]
      if (!license?.proof || !license.until || license.channel !== p.rights || license.until < today())
        throw Error(d.id + ' sem licença em vigor')
    }
  if (d.checked > today() || d.service.until < d.checked) throw Error('Conferir datas em ' + d.id)
  if (new Set(d.photos.map((p) => p.hash)).size !== d.photos.length)
    throw Error('Foto repetida em ' + d.id)
  return d
}
export function catalog(kind = 'site') {
  const ids = ed(kind).ids
  if (new Set(ids).size !== ids.length) throw Error('Destino duplicado')
  return ids.map((id) => {
    const input = schema.parse(json(dest(id) + 'index.json'))
    // O repositório continua reproduzível sem o arquivo privado de decisões da edição.
    const records = json(secret(id) + '/evidence.json', {}).media
    for (const p of input.photos) {
      const record = records?.[p.hash]
      if (
        p.rights === 'review' &&
        record?.basis === 'editorial' &&
        record.source === p.source &&
        record.proof &&
        record.until >= today() &&
        ['web', 'pdf', 'both'].includes(record.channel)
      )
        p.rights = record.channel
    }
    const d = verify(input)
    if (
      d.id !== id ||
      !ed('site').ids.includes(id) ||
      (kind === 'parques' && d.category !== 'parques-aquaticos')
    )
      throw Error('Seleção inválida ' + id)
    return d
  })
}
export const eligible = (p: Photo, c: 'web' | 'pdf', review: boolean) =>
  p.rights === 'both' || p.rights === c || (review && p.rights === 'review')
export function edition(kind = 'site', review = process.env.VERAO_RELEASE !== '1') {
  return catalog(kind).map((d) => ({
    ...d,
    photos: d.photos.filter((p) => eligible(p, kind === 'site' ? 'web' : 'pdf', review)),
    ...(kind !== 'site' ? { service: { hours: '', pricing: '', until: '' } } : {}),
  }))
}
export const link = (d: Place) => '/' + d.id + '/'
export const gps = (d: Place) =>
  'https://www.google.com/maps/dir/?api=1&destination=' +
  encodeURIComponent(d.coordinates?.join(',') || d.name + ' ' + d.address + ' ' + d.city + ' SC Brasil')
export const waze = (d: Place) =>
  'https://www.waze.com/ul?' +
  (d.coordinates
    ? 'll=' + d.coordinates.join(',')
    : 'q=' + encodeURIComponent(d.name + ' ' + d.address + ' ' + d.city + ' SC')) +
  '&navigate=yes'
export const media = (p: Photo, w = 960) => '/fotos/' + p.hash.slice(0, 18) + '-v3-' + w + '.webp'
export const social = (d: Place) =>
  [
    d.instagram && ['Instagram', 'https://www.instagram.com/' + d.instagram + '/'],
    d.facebook && ['Facebook', 'https://www.facebook.com/' + d.facebook + '/'],
    d.whatsapp && ['WhatsApp', 'https://wa.me/' + d.whatsapp],
  ].filter(Boolean) as string[][]

// A mensagem é uma sugestão para o visitante. O cadastro comercial conserva o número sem texto.
export const visitorChannels = (d: Place) =>
  social(d).map(([name, url]) => {
    if (name !== 'WhatsApp') return [name, url]
    const message =
      'Olá! Conheci ' +
      d.name +
      ' pelo guia Verão SC (https://veraosc.com.br' +
      link(d) +
      '). Poderiam me ajudar a planejar uma visita em família?'
    return [name, url + '?text=' + encodeURIComponent(message)]
  })
