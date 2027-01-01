import type { Place } from './catalog.ts'

const regions = [
  {
    id: 'litoral-norte',
    name: 'Litoral Norte',
    hero: 'unipraias',
    cities: ['Balneário Camboriú', 'Penha', 'Itajaí', 'Tijucas'],
    plan: 'Comece pelos bondinhos na Barra Sul e desça para Laranjeiras. Se chover, troque a praia pelo aquário. Reserve outro dia para Penha.',
    stops: ['unipraias', 'oceanic-aquarium', 'herois-da-pizza-bc', 'beto-carrero-world'],
  },
  {
    id: 'vale',
    name: 'Vale do Itajaí',
    hero: 'vila-encantada',
    cities: ['Blumenau', 'Pomerode', 'Gaspar', 'Massaranduba'],
    plan: 'O Zoo e a Vila Encantada ficam na mesma rua em Pomerode. Comece pelos animais, pare para almoçar e siga para a escavação de fósseis.',
    stops: ['zoo-pomerode', 'vila-encantada', 'fazzenda', 'cascaneia'],
  },
  {
    id: 'floripa',
    name: 'Grande Florianópolis',
    hero: 'tamar-florianopolis',
    cities: ['Florianópolis', 'Antônio Carlos', 'São José', 'Governador Celso Ramos'],
    plan: 'Combine o TAMAR com a praia da Barra da Lagoa. Em outro dia, escolha entre as ondas nos Ingleses e os toboáguas de Antônio Carlos.',
    stops: ['tamar-florianopolis', 'agua-show-park', 'arco-iris', 'aguas-de-palmas'],
  },
  {
    id: 'sul',
    name: 'Sul de Santa Catarina',
    hero: 'fluss-haus',
    cities: ['Araranguá', 'São Martinho'],
    plan: 'Em São Martinho, combine o jardim com o café colonial. Se sua base for Araranguá, separe um dia só para as piscinas do Caverá.',
    stops: ['fluss-haus', 'cavera-country'],
  },
  {
    id: 'norte',
    name: 'Norte e arredores',
    hero: 'wow-joinville',
    cities: ['Joinville'],
    plan: 'Em Joinville, uma pausa para pular no shopping pode salvar o passeio em dia de chuva. Confira a sessão antes de sair.',
    stops: ['wow-joinville'],
  },
]
export function routes(list: Place[]) {
  return regions
    .map((r) => ({
      ...r,
      places: list
        .filter((d) => r.cities.includes(d.city))
        .sort(
          (a, b) =>
            (r.stops.indexOf(a.id) + 1 || 100) - (r.stops.indexOf(b.id) + 1 || 100) ||
            a.city.localeCompare(b.city, 'pt-BR'),
        ),
    }))
    .filter((r) => r.places.length)
}
