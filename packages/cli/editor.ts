import { routes } from '../schemas/routes.ts'
import { ed, schema, verify, type Photo } from '../schemas/catalog.ts'
import { sha, safe, json, secret, put, vault, dest, today } from './io.ts'
import { sources, seeds } from './intake.ts'
import { source, fetchPhoto } from '../media/photos.ts'
import { readFileSync, existsSync } from 'node:fs'
import sharp from 'sharp'
export async function draftPhoto(id: string, url: string, alt: string, credit: string) {
  if (!alt || !credit) throw Error('Especifique legenda e crédito da foto real.')
  const trusted = new Set<string>(
    json(secret(id) + '/inventory.json', {}).images?.map((x: any) => x.url) || [],
  )
  if (!trusted.has(url)) throw Error('Use uma URL do inventário da unidade.')
  const bytes = await fetchPhoto(url)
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
async function stage(id: string, plan: string[]) {
  safe(id)
  const base = secret(id)
  const input = json(base + '/draft.json')
  if (!input) throw Error('Prepare draft.json com os fatos e textos conferidos da unidade.')
  const d = verify(
    schema.parse({ ...input, photos: input.photos ?? json(base + '/selection.json', []) }),
  )
  if (d.id !== id || !sources(id).includes(d.site) || !d.sources.includes(d.site))
    throw Error('Confira o ID e a fonte principal do pedido')
  if (plan.includes('auto')) {
    if (plan.length !== 1) throw Error('Use auto ou indique as edições.')
    // A curadoria de fichas antigas é preservada. A inserção de uma nova unidade é cumulativa.
    plan = ed('site').ids.includes(id)
      ? []
      : ['geral', ...(d.category === 'parques-aquaticos' ? ['parques'] : [])]
  }
  if (plan.some((k) => !['site', 'geral', 'parques'].includes(k))) throw Error('Edição desconhecida')
  if (!routes([d]).length || !json('content/categories/map.json', {})[d.city])
    throw Error('Adicione a região e o ponto no mapa para ' + d.city + ' antes da importação.')
  if (d.category !== 'parques-aquaticos' && (plan.includes('parques') || ed('parques').ids.includes(id)))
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
  if (!existsSync(file) || JSON.stringify(json(file)) !== JSON.stringify(d)) changes[file] = d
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
  return { id, changes, d }
}

// Validar todos os rascunhos antes de alterar o catálogo. Cada edição avança uma vez por lote.
export async function importBatch(ids: string[], plan: string[]) {
  if (!ids.length || new Set(ids).size !== ids.length) throw Error('Informe destinos distintos.')
  const staged: Awaited<ReturnType<typeof stage>>[] = []
  for (const id of ids) {
    const item = await stage(id, plan)
    const { d } = item
    if (
      staged.some(
        ({ d: x }) =>
          x.site === d.site || (x.name === d.name && x.city === d.city && x.address === d.address),
      )
    )
      throw Error('Possível duplicação no lote de ' + id)
    staged.push(item)
  }
  const merged: Record<string, any> = {}
  for (const { id, changes, d } of staged) {
    for (const [file, value] of Object.entries(changes)) {
      if (file === 'content/seeds.json') merged[file] = { ...(merged[file] || seeds), [id]: d.site }
      else if (file.startsWith('content/editions/') && merged[file]) merged[file].ids.push(id)
      else merged[file] = value
    }
  }
  for (const [file, value] of Object.entries(merged)) put(file, value)
  if (merged['content/seeds.json']) Object.assign(seeds, merged['content/seeds.json'])
  return staged.map(({ id, changes }) => ({
    id,
    changes: Object.keys(changes),
    editions: ['site', 'geral', 'parques'].filter((k) => ed(k).ids.includes(id)),
    next: 'pnpm guide prepare --public',
  }))
}
export async function importDraft(id: string, plan: string[]) {
  return (await importBatch([id], plan))[0]
}
