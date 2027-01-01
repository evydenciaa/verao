import type { Place, Photo } from '../../packages/schemas/catalog.ts'
import { portrait } from '../../packages/media/direction.ts'

// Sequências da revista. Somente fotos já habilitadas para PDF participam da escolha.
const shoots: Record<string, [string[], string[]]> = {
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
export function coverFor(d: Place, park: boolean, profile: boolean) {
  // Algumas capas pedem uma cena diferente da abertura da matéria.
  const prefs: Record<string, string> = park
    ? { multiparque: '9f5181', 'agua-show-park': '60bf62' }
    : {
        multiparque: 'cb603c',
        'casarao-do-vale': '9163a8',
        'vale-das-pedras': '576ac8',
        'fazendinha-floripa': 'd05d42',
      }
  const id = profile ? prefs[d.id] : undefined
  return d.photos.find((p) => id && p.hash.startsWith(id)) || d.photos[0]
}
export const wave = (
  shade: string,
) => `<svg class="shore" preserveAspectRatio="none" viewBox="0 0 360 55" width="360" height="55" aria-hidden="true">
<path fill="#00cfcd" d="M0 6C134 83 204 -17 360 24V56H0Z"/>
<path fill="#0087b8" d="M0 23C141 79 223 -14 360 34V56H0Z"/>
<path fill="none" stroke="white" stroke-width="1.6" d="M0 17C112 76 254 -19 360 29"/>
<path fill="${shade}" d="M0 37C112 69 226 -4 360 41V56H0Z"/></svg>`
export const underline =
  '<svg class="flourish" viewBox="0 0 188 11" width="188" height="11"><path fill="#ffcb16" d="M1 8 Q91 -6 187 6Q189 7 184 8 Q102 4 5 11Z"/></svg>'
export const rays =
  '<svg class="rays" viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="#ffda35"/><circle cx="50" cy="50" r="40" fill="none" stroke="#c48301" stroke-width=".6" stroke-dasharray="1 3"/></svg>'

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
