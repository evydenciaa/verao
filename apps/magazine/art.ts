import type { Place, Photo } from '../../packages/schemas/catalog.ts'
import { portrait } from '../../packages/media/direction.ts'

// Sequências da revista. Somente fotos já habilitadas para PDF participam da escolha.
const shoots: Record<string, [string[], string[]]> = {
  junkes: [
    ['eeef29', 'dc8f29', '161022', '2a19ba', 'a43ada', '250d22'],
    ['dc8f29', '161022', '2a19ba', 'eeef29'],
  ],
  'termas-piratuba': [
    ['d72ccf', 'e4e36e', 'e15f0d', '71a49d', '49ff7c', '7eb488'],
    ['e4e36e', 'e15f0d', '71a49d', 'd72ccf'],
  ],
  'cerro-azul': [['af09ef', '6f0e6e', 'd994e7', 'ecb88c', 'fb529f', '00fce2'], []],
  'herois-da-pizza-floripa': [['3d0852', 'f0b41a', 'd3c53e', '024ed2', '24a0cd', '7c5825'], []],
  'aventura-jurassica': [['b12c3d', '1e1954', '856063', 'ff5075', 'e6baa4', '337989'], []],
  'mundo-novo': [['2ca718', '3ce9ae', 'f3c021', '3f0fee', 'f2720b', '416a44'], []],
  'space-adventure': [['a205d4', '9b23fa', 'cf0ba4', '77c641', '1273e2', 'a1b706'], []],
  'classic-car-show': [['010714', 'd81f5e', '96deaa', '0090f1', '98a238', '8d959c'], []],
  'aventura-pirata': [['f7e24d', '9f686b', '53b1f6', '1b0fd9', 'a4825d', '6bc6da'], []],
  fazzenda: [['25ede6', '631ef5', 'c32634', '4e60e9', 'd22208', '5ac456'], []],
  'agua-show-park': [
    ['595d20', '1d5998', 'cd70b3', '60bf62'],
    ['60bf62', '25be76', '595d20', 'bbadd0'],
  ],
  multiparque: [
    ['a391f2', '25a3b7', 'cb603c', '9f5181'],
    ['cb603c', '6cf600', '9f5181', 'a391f2'],
  ],
  zacarias: [
    ['a8fd1f', '2221ff'],
    ['2221ff', 'a8fd1f'],
  ],
  'cavera-country': [
    ['ce36a2', '94a588'],
    ['94a588', 'ce36a2'],
  ],
  'casarao-do-vale': [['06e423', '9163a8'], []],
  'recanto-do-sol': [
    ['9feef2', 'd476df'],
    ['d476df', '9feef2'],
  ],
  'arco-iris': [
    ['286ecd', 'd655d1'],
    ['d655d1', '286ecd'],
  ],
  'recanto-da-natureza': [
    ['565d10', '59ee9e'],
    ['59ee9e', '565d10'],
  ],
  'wow-sao-jose': [['b9a16e'], []],
}
export function photographs(d: Place, park: boolean) {
  const lead = portrait(d, park)
  const preferred = shoots[d.id]?.[Number(park)] || []
  const rank = (p: Photo) => preferred.indexOf(p.hash.slice(0, 6)) + 1 || (p === lead ? 10 : 20)
  return [...d.photos].sort((a, b) => rank(a) - rank(b)).slice(0, (d.details?.length || 0) >= 4 ? 6 : 4)
}
export const wave = (
  shade: string,
) => `<svg class="shore" preserveAspectRatio="none" viewBox="0 0 360 55" width="360" height="55" aria-hidden="true">
<path fill="#00cfcd" d="M0 6C134 83 204 -17 360 24V56H0Z"/>
<path fill="#0087b8" d="M0 23C141 79 223 -14 360 34V56H0Z"/>
<path fill="none" stroke="white" stroke-width="1.6" d="M0 17C112 76 254 -19 360 29"/>
<path fill="${shade}" d="M0 37C112 69 226 -4 360 41V56H0Z"/></svg>`
// Distribui os itens uniformemente para nunca deixar uma última página com um só item por acidente.
export function batches<T>(items: T[], max: number) {
  const count = Math.ceil(items.length / max)
  return Array.from({ length: count }, (_, n) =>
    items.slice(Math.ceil((n * items.length) / count), Math.ceil(((n + 1) * items.length) / count)),
  )
}
export function waterIndex(groups: { name: string; places: Place[] }[]) {
  const slices: { name: string; places: Place[] }[][] = []
  let page: { name: string; places: Place[] }[] = [],
    height = 0
  for (const g of groups)
    for (const places of batches(g.places, 7)) {
      const needed =
        36 + places.reduce((h, d) => h + (d.name.length > 27 || d.city.length > 18 ? 46 : 36), 0)
      if (page.length && height + needed > 350) {
        slices.push(page)
        page = []
        height = 0
      }
      page.push({ name: g.name, places })
      height += needed
    }
  if (page.length) slices.push(page)
  return slices
}
