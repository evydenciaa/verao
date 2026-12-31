import { ed, schema, verify, type Photo } from '../schemas/catalog.ts'
import { sha, safe, json, secret, put, vault, dest, today } from './io.ts'
import { sources, seeds, publicURL } from './intake.ts'
import { source } from '../media/photos.ts'
import { readFileSync, existsSync } from 'node:fs'
import sharp from 'sharp'
export async function draftPhoto(id: string, url: string, alt: string, credit: string) {
  if (!alt || !credit) throw Error('Especifique legenda e crédito da foto real.')
  const trusted = new Set<string>(
    json(secret(id) + '/inventory.json', {}).images?.map((x: any) => x.url) || [],
  )
  if (!trusted.has(url)) throw Error('Use uma URL do inventário da unidade.')
  const res = await fetch(await publicURL(url), {
    redirect: 'error',
    signal: AbortSignal.timeout(18000),
  })
  if (!res.ok || !res.headers.get('content-type')?.startsWith('image/'))
    throw Error('Origem indisponível')
  const bytes = Buffer.from(await res.arrayBuffer())
  const m = await sharp(bytes).metadata()
  if (!['jpeg', 'png', 'webp', 'avif', 'heif'].includes(m.format))
    throw Error('Formato de foto desconhecido')
  const hash = sha(bytes),
    key = id + '_' + hash.slice(0, 14)
  put(vault + '/candidates/' + key + '.img', bytes)
  const photo: Photo = { source: url, hash, key, rights: 'review', alt, credit }
  const file = secret(id) + '/selection.json',
    list: Photo[] = json(file, [])
  put(file, [...list.filter((p) => p.hash !== hash), photo])
  return photo
}
export async function importDraft(id: string, plan: string[]) {
  safe(id)
  const base = secret(id)
  const input = json(base + '/draft.json')
  if (!input) throw Error('Prepare draft.json com os fatos e textos conferidos da unidade.')
  const d = verify(
    schema.parse({ ...input, photos: input.photos ?? json(base + '/selection.json', []) }),
  )
  if (d.id !== id || !sources(id).includes(d.site) || !d.sources.includes(d.site))
    throw Error('Confira o ID e a fonte principal do pedido')
  if (d.category !== 'parques-aquaticos' && plan.includes('parques'))
    throw Error('O especial é exclusivo de parques aquáticos.')
  for (const p of d.photos) if (p.rights !== 'withdrawn') await source(p)
  for (const other of ed('site').ids)
    if (other !== id) {
      const x = json(dest(other) + 'index.json')
      if (x.site === d.site || (x.name === d.name && x.city === d.city && x.address === d.address))
        throw Error('Possível duplicação de ' + other)
    }
  const changes: Record<string, any> = {}
  const file = dest(id) + 'index.json'
  if (existsSync(file)) put(base + '/history/' + sha(readFileSync(file)) + '.index.json', json(file))
  changes[file] = d
  if (seeds[id] !== d.site) changes['content/seeds.json'] = { ...seeds, [id]: d.site }
  for (const kind of ['site', 'geral', 'parques']) {
    const config = ed(kind)
    if (!config.ids.includes(id) && (kind === 'site' || plan.includes(kind))) {
      config.ids.push(id)
      config.number++
      config.date = today()
      changes['content/editions/' + kind + '.json'] = config
    }
  }
  for (const [key, value] of Object.entries(changes)) put(key, value)
  if (changes['content/seeds.json']) seeds[id] = d.site
  return { id, changes: Object.keys(changes), next: 'pnpm guide prepare' }
}
