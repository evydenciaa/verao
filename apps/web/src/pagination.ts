import { categories } from '../../../packages/schemas/catalog.ts'

export const PAGE_SIZE = 12
export const categoryUrl = (category: string) =>
  category === 'parques-aquaticos' ? '/parques-aquaticos/' : '/categorias/' + category + '/'
export const pageUrl = (base: string, page: number) =>
  page === 1 ? base : base + 'pagina/' + page + '/'

export function listingPaths(all: { category: string }[]) {
  return ['', ...Object.keys(categories)].flatMap((key) => {
    const count = key ? all.filter((item) => item.category === key).length : all.length
    const base = key ? categoryUrl(key) : '/explorar/'
    return Array.from({ length: Math.max(1, Math.ceil(count / PAGE_SIZE)) }, (_, i) =>
      pageUrl(base, i + 1),
    )
  })
}
