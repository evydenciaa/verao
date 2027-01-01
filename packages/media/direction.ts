import type { Photo } from '../schemas/catalog.ts'
// A fotografia é identificada pelo conteúdo. O filtro de direitos sempre vem primeiro.
const picks: Record<string, string[]> = {
  'oceanic-aquarium': ['4114b9'],
  unipraias: ['3aacd9'],
  'vila-encantada': ['ebfcf3'],
  fazzenda: ['fd7605'],
  'aguas-de-palmas': ['068dad'],
  'fluss-haus': ['500315'],
  'zoo-pomerode': ['16f497'],
  'agua-show-park': ['60bf62', '25be76'],
  'arco-iris': ['d655d1', '286ecd'],
  multiparque: ['ddad79', '69332a'],
  'recanto-da-natureza': ['565d10', 'a1378a'],
  'recanto-do-sol': ['d476df', '9feef2'],
  zacarias: ['a8fd1f', '2221ff'],
  'beto-carrero-world': ['9257d3'],
  'casarao-do-vale': ['9163a8'],
  'bravura-park': ['027e99'],
  'herois-da-pizza-bc': ['9c5b62'],
  'cascata-carolina': ['5e06d3', 'c4d449'],
  'cavera-country': ['ce36a2', '94a588'],
  cascaneia: ['21db6c', '797234'],
  'wow-blumenau': ['4238c3'],
  'wow-florianopolis': ['1de034'],
  'wow-sao-jose': ['be1676'],
  'wow-joinville': ['14f5c8'],
}
export function portrait(d: { id: string; photos: Photo[] }, park = false) {
  const key = picks[d.id]?.[+park]
  return (key && d.photos.find((p) => p.hash.startsWith(key))) || d.photos[+park] || d.photos[0]
}
const focal: Record<string, string> = {
  '4114b9': '21% 29%',
  d476df: '48% 46%',
  '286ecd': '40% 49%',
  '60bf62': '69% 46%',
  '25be76': '30% 50%',
  d655d1: '55% 58%',
  '21db6c': '50% 73%',
  '12c2a0': '46% 49%',
  '4e47d8': '61% 50%',
  a8fd1f: '56% 47%',
  '027e99': '52% 55%',
  '9163a8': '55% 50%',
  ce36a2: '61% 52%',
  '9feef2': '58% 51%',
  a1378a: '55% 51%',
  f4e386: '48% 65%',
  '565d10': '43% 52%',
  e2a7ed: '49% 53%',
}
export function position(p: Photo) {
  return focal[p.hash.slice(0, 6)] || '50% 50%'
}
