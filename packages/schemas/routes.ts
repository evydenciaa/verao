import type { Place } from './catalog.ts'

const regions = [
  {
    id: 'litoral-norte',
    name: 'Litoral Norte',
    hero: 'unipraias',
    cities: ['Balneário Camboriú', 'Penha', 'Itajaí', 'Tijucas', 'Camboriú'],
    plan: 'Comece pelos bondinhos na Barra Sul e desça para Laranjeiras. Se chover, troque a praia pelo aquário. Reserve outro dia para Penha.',
    stops: ['unipraias', 'oceanic-aquarium', 'herois-da-pizza-bc', 'beto-carrero-world'],
  },
  {
    id: 'vale',
    name: 'Vale do Itajaí',
    hero: 'vila-encantada',
    cities: ['Blumenau', 'Pomerode', 'Gaspar', 'Massaranduba'],
    plan: 'Em Pomerode, visite o Zoo e a Vila Encantada na mesma rua. Faça uma pausa para a cuca da Torten Paradies no Centro.',
    stops: ['zoo-pomerode', 'vila-encantada', 'torten-paradies', 'wunderwald', 'fazzenda', 'cascaneia'],
  },
  {
    id: 'floripa',
    name: 'Grande Florianópolis',
    hero: 'tamar-florianopolis',
    cities: ['Florianópolis', 'Antônio Carlos', 'São José', 'Governador Celso Ramos'],
    plan: 'Depois do TAMAR na Barra da Lagoa, almoce no Ponta das Caranhas. No norte da ilha, combine a Fazendinha com Santo Antônio de Lisboa.',
    stops: [
      'tamar-florianopolis',
      'ponta-das-caranhas',
      'fazendinha-floripa',
      'agua-show-park',
      'arco-iris',
      'aguas-de-palmas',
    ],
  },
  {
    id: 'serra',
    name: 'Caminhos da Serra',
    hero: 'salto-das-aguas',
    cities: ['Alfredo Wagner', 'Lages', 'Urubici', 'Capão Alto'],
    plan: 'Em Urubici, reserve um dia para os mirantes do Avencal. Para dormir no campo, compare as propostas de Lages e Capão Alto.',
    stops: ['salto-das-aguas', 'boqueirao'],
  },
  {
    id: 'oeste',
    name: 'Oeste catarinense',
    hero: 'termas-piratuba',
    cities: ['Piratuba'],
    plan: 'Em Piratuba, explore um complexo de piscinas por vez. Se quiser ficar para o dia seguinte, confira as condições do camping.',
    stops: ['termas-piratuba'],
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
    cities: ['Joinville', 'Jaraguá do Sul'],
    plan: 'Em Joinville, combine os trampolins com o rodízio do Guardiões da Selva. Separe outro dia para a fazendinha em Jaraguá do Sul.',
    stops: ['wow-joinville', 'guardioes-da-selva', 'dona-francisca', 'vale-das-pedras'],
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
