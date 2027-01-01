import type { Place, Photo } from '../schemas/catalog.ts'
import { position } from './direction.ts'

// Origem do recorte X/Y, capa, prévia do filme e início do álbum. A ordem das revistas é independente.
export const webDirection: Record<string, [number, number, string, string, ...string[]]> = {
  junkes: [50, 48, 'eeef29', 'dc8f29', '161022', '2a19ba', 'a43ada', '250d22'],
  'termas-piratuba': [48, 47, 'd72ccf', 'e4e36e', 'e15f0d', '71a49d', '49ff7c', '7eb488'],
  'cerro-azul': [50, 56, 'af09ef', '6f0e6e', 'd994e7', 'ecb88c', 'fb529f', '00fce2'],
  'herois-da-pizza-floripa': [50, 38, '3d0852', 'f0b41a', 'd3c53e', '024ed2', '24a0cd', '7c5825'],
  'aventura-jurassica': [95, 44, 'b12c3d', '1e1954', '856063', 'ff5075', 'e6baa4', '337989'],
  'mundo-novo': [50, 44, '2ca718', '3ce9ae', 'f3c021', '3f0fee', 'f2720b', '416a44'],
  'space-adventure': [30, 49, 'a205d4', '9b23fa', 'cf0ba4', '77c641', '1273e2', 'a1b706'],
  'classic-car-show': [76, 50, '010714', 'd81f5e', '96deaa', '0090f1', '98a238', '8d959c'],
  'aventura-pirata': [0, 44, 'f7e24d', '9f686b', '53b1f6', '1b0fd9', 'a4825d', '6bc6da'],
  zacarias: [52, 60, 'd28dbb', 'a8fd1f', '2221ff', 'a621e9', '6bbd3a', '58a68f'],
  'cavera-country': [57, 48, 'ce36a2', '94a588', '988f33', '767a05', 'ead87c', '62692b'],
  'cascata-carolina': [52, 42, '5e06d3', 'c4d449', '047334', '8d61ed', '5196b5', '5ec36a'],
  cascaneia: [50, 74, '21db6c', '9b8f08', '27dc25', '7ce071', '797234', '27aecc'],
  'arco-iris': [50, 57, 'd655d1', '286ecd', '645eae', 'ee528d', '82f5d8', '12c2a0'],
  'casarao-do-vale': [49, 18, '06e423', '9163a8', '7e0c11', '33f4b6', '296374', '808326'],
  'beto-carrero-world': [48, 0, '9257d3', '467f21', '943441', '95f32e', 'e4deca', 'abe7c5'],
  'bravura-park': [50, 35, '639bc3', 'a415c8', '6a6f42', '027e99', '931567', '7d541a'],
  'herois-da-pizza-bc': [48, 40, '5b04c8', '9c5b62', '9a5c1a', '9c958b', '0b32c3', 'caebda'],
  'tamar-florianopolis': [64, 50, '4e47d8', '03381f', '667848', '642b05', '4acc2a', '7eb278'],
  'wow-blumenau': [54, 50, '4238c3', '6d98a3', 'c2a9a4', '939794', 'c48ec2'],
  'wow-florianopolis': [49, 45, '83816d', '32d6d5', '1de034', 'c3513f', '2f2754'],
  'wow-joinville': [55, 46, '8e20ab', 'e4e2cb', '67c0b4', 'eade42', '14f5c8'],
  'wow-sao-jose': [48, 47, 'bb3dd2', 'dc3042', 'b9a16e', '91432c', '61067f'],
  multiparque: [51, 44, 'cb603c', 'a391f2', '35378c', 'ddad79', 'c5432f', '25a3b7'],
  'agua-show-park': [48, 48, '595d20', '60bf62', 'c95187', 'bbadd0', '1d5998', '25be76'],
  'recanto-do-sol': [50, 49, 'c2d0ba', 'd476df', '9feef2', 'e0027f', 'f4e386', '40d414'],
  'recanto-da-natureza': [53, 45, 'a1378a', '59ee9e', '565d10', 'fef24d', '28735b'],
  'oceanic-aquarium': [50, 38, '657618', 'dbf6db', '4114b9', '0d00e7', '840a45', 'bd6ba9'],
  unipraias: [35, 20, '3aacd9', '2db664', 'c75f66', 'fe28bc', 'e04d5b', '1626b9'],
  'vila-encantada': [50, 0, 'ebfcf3', '9e3504', '190a33', 'f678d1', '42f621', 'e0c698'],
  fazzenda: [52, 18, '25ede6', '631ef5', 'de181e', '7c7da7', '932b2c', '5ac456'],
  'aguas-de-palmas': [48, 0, '068dad', '5535ba', 'cd6874', 'f56dff', '20295c'],
  'fluss-haus': [50, 46, 'a33fd1', '500315', '981e48', '634969', '63005b'],
  'zoo-pomerode': [46, 0, '16f497', '8f0557', 'db8e04', '87334f', 'd33001', '536d86'],
  'vale-das-pedras': [50, 49, '5ec2d4', '576ac8', '7a3ce0', 'dbe2db', '5e1787', '7b1caf'],
  'fazenda-dos-caetes': [49, 35, '7c0e37', '60ad4e', '8fe552', '97d798', '207068'],
  'fazendinha-floripa': [51, 23, '9ba533', '00082c', '32a8ff', '41bc80', 'cb49c5', '7b22be'],
  'ponta-das-caranhas': [54, 55, '3fdeae', 'fb21fa', '5570f5', 'c13711', '3ad126'],
  wunderwald: [43, 46, '65cb8d', '298358', '9d6f63', '7b9efa', '57f094'],
  'guardioes-da-selva': [50, 53, 'df4412', '9792df', '651843', '44b49c', '5792c8'],
  'torten-paradies': [48, 40, 'c3fa69', '8edc0e', 'df812f', '0f8620', 'c143fe', '799391'],
  'salto-das-aguas': [50, 36, 'bfd584', 'dbacfe', '261046', 'dfa845', '5d0d4d', 'f9a168'],
  'costao-do-santinho': [45, 45, 'eb5170', '7c2bb7', '1128a9', '484ff8', '3315e1', '50ec7c'],
  boqueirao: [48, 17, '510119', 'aaa27f', 'e81081', '2f59be', 'c194fb', 'b1c951'],
  'dona-francisca': [75, 0, '1a7f4d', 'f74c34', 'd09134', '3d41f0', 'bfee7c', 'ccf889'],
  karazan: [48, 40, 'b75b58', '229778', '9617e9', '1e5b9c', '0ddd5c'],
  'dino-restaurante': [52, 14, 'd12988', 'eedc6d', 'b76ad6', 'fd4b26', '0efc20'],
  'alles-park': [51, 32, 'bcb158', '415774', '10af5f', '09e8c8', '155a8c', 'dc3c0f'],
  'ponto-com-pizza': [48, 51, 'efbc31', 'b369d4', '4b1436', 'a87156', 'bf3931', '615afc'],
  'quintal-bc': [52, 56, '2bb911', '18587c', 'ccb3e7'],
  'spitz-pomer': [36, 26, 'f29375', 'd68969', '5c90e8', '730995', '31b705', '93b4e2'],
}
const offsets = new Map(Object.values(webDirection).map(([x, y, key]) => [key, x + '% ' + y + '%']))
export const webPosition = (p: Photo) => offsets.get(p.hash.slice(0, 6)) || position(p)
export function forWeb(d: Place): Place {
  const values = webDirection[d.id]
  if (!values) return d
  const [, , first, poster, ...rest] = values
  const order = [first, ...rest, poster]
  const priority = (p: Photo) => order.indexOf(p.hash.slice(0, 6)) + 1 || 100
  return { ...d, photos: [...d.photos].sort((a, b) => priority(a) - priority(b)) }
}
export function posterFor(d: Place) {
  const hash = webDirection[d.id]?.[3]
  return d.photos.find((p, n) => n > 0 && hash && p.hash.startsWith(hash)) || d.photos[1] || d.photos[0]
}
export function coverForHome(list: Place[]) {
  return (
    list.find((d) => d.id === 'agua-show-park' && d.photos.length) ||
    list.find((d) => d.photos.length) ||
    list[0]
  )
}
