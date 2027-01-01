import { catalog, eligible, edition, type Place } from './catalog.ts'
export type Guide = 'geral' | 'parques'
export const pdfSlug = (kind: string) => (kind === 'geral' ? 'verao-sc' : 'parques-aquaticos')
export const issuePath = (kind: string, featured?: string) =>
  (featured ? 'destaques/' + featured + '/' : '') + pdfSlug(kind)
function select(kind: string, list: Place[], places: Place[], review: boolean, featured?: string) {
  if (!featured) return list
  const hero = places.find((d) => d.id === featured)
  if (!hero || (kind === 'parques' && hero.category !== 'parques-aquaticos'))
    throw Error('Perfil incompatível com a revista')
  const first = list.find((d) => d.id === featured) || {
    ...hero,
    photos: hero.photos.filter((p) => eligible(p, 'pdf', review)),
    service: { hours: '', pricing: '', until: '' },
  }
  return [first, ...list.filter((d) => d.id !== featured)]
}

export function issue(kind: string, featured?: string) {
  if (!['geral', 'parques'].includes(kind)) throw Error('Revista desconhecida')
  const review = process.env.VERAO_RELEASE !== '1'
  return select(kind, edition(kind, review), featured ? catalog() : [], review, featured)
}

// Um lote lê as seleções e os direitos uma vez. Uma nova execução sempre os revalida.
export function issueBatch() {
  const review = process.env.VERAO_RELEASE !== '1'
  const places = catalog()
  const general = edition('geral', review)
  const parks = edition('parques', review)
  return {
    jobs: variants(places),
    issue(kind: string, featured?: string) {
      if (!['geral', 'parques'].includes(kind)) throw Error('Revista desconhecida')
      return select(kind, kind === 'geral' ? general : parks, places, review, featured)
    },
  }
}
export function variants(places = edition()) {
  return places.flatMap((d) =>
    (d.category === 'parques-aquaticos' ? ['geral', 'parques'] : ['geral']).map((kind) => ({
      kind,
      id: d.id,
    })),
  )
}
