import { catalog, eligible, edition } from './catalog.ts'
export type Guide = 'geral' | 'parques'
export const pdfSlug = (kind: string) => (kind === 'geral' ? 'verao-sc' : 'parques-aquaticos')
export const issuePath = (kind: string, featured?: string) =>
  (featured ? 'destaques/' + featured + '/' : '') + pdfSlug(kind)
export function issue(kind: string, featured?: string) {
  if (!['geral', 'parques'].includes(kind)) throw Error('Revista desconhecida')
  const list = edition(kind)
  if (!featured) return list
  const hero = edition('site').find((d) => d.id === featured)
  if (!hero || (kind === 'parques' && hero.category !== 'parques-aquaticos'))
    throw Error('Perfil incompatível com a revista')
  const first = list.find((d) => d.id === featured) || {
    ...hero,
    photos: editionForPrinting(hero.id),
    service: { hours: '', pricing: '', until: '' },
  }
  return [first, ...list.filter((d) => d.id !== featured)]
}
function editionForPrinting(id: string) {
  return catalog()
    .find((d) => d.id === id)!
    .photos.filter((p) => eligible(p, 'pdf', process.env.VERAO_RELEASE !== '1'))
}
export function variants() {
  return edition().flatMap((d) =>
    (d.category === 'parques-aquaticos' ? ['geral', 'parques'] : ['geral']).map((kind) => ({
      kind,
      id: d.id,
    })),
  )
}
