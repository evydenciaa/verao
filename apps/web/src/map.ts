import L from 'leaflet'
import leafletCSS from 'leaflet/dist/leaflet.css?inline'
import coords from '../../../content/categories/map.json'
import type { Item } from './search'

type Entry = { city: string; xy: L.LatLng; places: Item[] }
export function createMap(select: (city: string) => void) {
  const get = (id: string) => document.getElementById(id)!
  // O módulo, o CSS e as requisições de blocos de mapa só entram após a escolha do mapa.
  if (!document.getElementById('leaflet-css')) {
    const sheet = document.createElement('style')
    sheet.id = 'leaflet-css'
    sheet.textContent = leafletCSS
    document.head.prepend(sheet)
  }
  const map = L.map('map', {
    scrollWheelZoom: false,
    zoomControl: false,
    attributionControl: false,
    minZoom: 6,
    maxZoom: 12,
    zoomSnap: 0.5,
  }).setView([-27.4, -49], 7)
  L.control.zoom({ position: 'topright', zoomInTitle: 'Aproximar', zoomOutTitle: 'Afastar' }).addTo(map)
  L.control.attribution({ prefix: false }).addTo(map)
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 12,
    keepBuffer: 1,
  })
  let loaded = false
  const hint = get('map-hint')
  const message = hint.textContent
  tiles.on('tileerror', () => {
    if (!loaded) hint.textContent = 'Mapa sem conexão. Escolha uma cidade abaixo.'
  })
  tiles.on('tileload', () => {
    if (!loaded) {
      loaded = true
      hint.textContent = message
    }
  })
  tiles.addTo(map)
  const layer = L.layerGroup().addTo(map)
  const strip = get('city-strip'),
    results = get('map-cards')
  let entries: Entry[] = [],
    selected = '',
    cards: Item[] = []
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  function markers() {
    layer.clearLayers()
    const pending = [...entries].sort(
      (a, b) => Number(b.city === selected) - Number(a.city === selected),
    )
    // Um toque amplia grupos próximos até que cada alvo tenha espaço próprio.
    while (pending.length) {
      const first = pending.shift()!,
        group = [first],
        anchor = map.latLngToLayerPoint(first.xy)
      if (map.getZoom() < map.getMaxZoom())
        for (let n = pending.length - 1; n >= 0; n--) {
          if (anchor.distanceTo(map.latLngToLayerPoint(pending[n].xy)) < 48)
            group.push(...pending.splice(n, 1))
        }
      const total = group.reduce((sum, e) => sum + e.places.length, 0)
      const multi = group.length > 1
      const label =
        (multi ? 'Aproximar ' + group.length + ' cidades' : first.city) +
        ' · ' +
        total +
        (total === 1 ? ' destino' : ' destinos')
      const icon = L.divIcon({
        className: 'city-pin' + (multi ? ' grouped' : '') + (first.city === selected ? ' current' : ''),
        iconSize: [44, 44],
        iconAnchor: [22, 22],
        html: '<span>' + total + '</span>',
      })
      const marker = L.marker(first.xy, { icon, title: label, alt: label, riseOnHover: true }).addTo(
        layer,
      )
      marker.getElement()?.setAttribute('aria-label', label)
      marker.on('click', () => {
        if (multi) {
          map.setView(first.xy, Math.min(12, map.getZoom() + 2), { animate: !reduce })
          return
        }
        choose(first.city)
      })
    }
  }
  function choose(target: string) {
    const entry = entries.find((e) => e.city === target)
    selected = entry?.city || ''
    const places = entry ? entry.places : cards
    if (entry) map.setView(entry.xy, Math.max(map.getZoom(), 11), { animate: false })
    else if (entries.length)
      map.fitBounds(L.latLngBounds(entries.map((e) => e.xy)), {
        paddingTopLeft: [24, 27],
        paddingBottomRight: [32, 28],
        maxZoom: 10,
        animate: false,
      })
    markers()
    for (const btn of strip.querySelectorAll('button')) {
      const active = btn.dataset.city === selected
      btn.setAttribute('aria-pressed', String(active))
      if (active)
        strip.scrollTo({
          left: btn.offsetLeft - strip.offsetLeft - (strip.clientWidth - btn.offsetWidth) / 2,
          behavior: reduce ? 'instant' : 'smooth',
        })
    }
    get('map-count').textContent =
      places.length +
      (places.length === 1 ? ' destino' : ' destinos') +
      (entry
        ? ' em ' + selected
        : ' · ' + entries.length + (entries.length === 1 ? ' cidade' : ' cidades'))
    get('see-list').hidden = !places.length
    results.replaceChildren()
    for (const place of places) {
      const a = document.createElement('a')
      a.href = '/' + place.id + '/'
      a.dataset.id = place.id
      if (place.photo) {
        const pic = new Image(76, 76)
        pic.style.objectPosition = place.focus || 'center'
        pic.loading = 'lazy'
        pic.src = place.photo
        pic.alt = ''
        a.append(pic)
      }
      const text = document.createElement('div'),
        title = document.createElement('b'),
        city = document.createElement('small')
      title.textContent = place.name
      city.textContent = place.city + ' · ' + place.tags[0]
      text.append(title, city)
      a.append(text)
      results.append(a)
    }
    results.scrollLeft = 0
    const url = new URL(location.href)
    if (selected) url.searchParams.set('foco', selected)
    else url.searchParams.delete('foco')
    history.replaceState(history.state, '', url)
  }
  get('see-list').onclick = () => select(selected)
  get('fit-map').onclick = () => choose('')
  map.on('zoomend', markers)
  new ResizeObserver(() => map.invalidateSize({ pan: false })).observe(get('map'))
  return (list: Item[]) => {
    map.invalidateSize()
    cards = list
    entries = Object.entries(coords)
      .map(([city, xy]) => ({
        city,
        xy: L.latLng(xy[0], xy[1]),
        places: list.filter((c) => c.city === city),
      }))
      .filter((e) => e.places.length)
      .sort((a, b) => a.city.localeCompare(b.city, 'pt-BR'))
    strip.replaceChildren()
    for (const name of ['', ...entries.map((e) => e.city)]) {
      const btn = document.createElement('button')
      btn.textContent = name || 'Todas'
      btn.dataset.city = name
      btn.onclick = () => choose(name)
      strip.append(btn)
    }
    choose(new URL(location.href).searchParams.get('foco') || '')
  }
}
