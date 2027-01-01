import type { Place } from '../schemas/catalog.ts'
// Cortes da web são independentes da paginação das revistas. Escolher apenas após filtrar os direitos.
const picks: Record<string, string[]> = {
  'agua-show-park': ['595d20', '25be76', '1d5998', '60bf62', 'cd70b3'],
  multiparque: ['cb603c', 'a391f2', '9f5181', '6cf600', '25a3b7'],
  zacarias: ['a8fd1f', '2221ff'],
  'arco-iris': ['286ecd', 'd655d1'],
  'cavera-country': ['ce36a2', '94a588'],
  'casarao-do-vale': ['06e423', '9163a8'],
  'recanto-do-sol': ['9feef2', 'd476df'],
  'recanto-da-natureza': ['565d10', '59ee9e'],
  'oceanic-aquarium': ['4114b9', 'dbf6db'],
  'wow-blumenau': ['4238c3'],
  'wow-sao-jose': ['b9a16e'],
  'wow-florianopolis': ['1de034'],
  'herois-da-pizza-bc': ['9c5b62'],
  'aguas-de-palmas': ['5535ba', '068dad'],
}
export function forWeb(d: Place): Place {
  const order = picks[d.id] || []
  const priority = (hash: string) => order.indexOf(hash.slice(0, 6)) + 1 || 100
  return { ...d, photos: [...d.photos].sort((a, b) => priority(a.hash) - priority(b.hash)) }
}
export function coverForHome(list: Place[]) {
  return (
    list.find((d) => d.id === 'agua-show-park' && d.photos.length) ||
    list.find((d) => d.photos.length) ||
    list[0]
  )
}
