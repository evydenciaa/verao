import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import coords from '../../../content/categories/map.json'
export function createMap() {
  const map = L.map('map', { scrollWheelZoom: false }).setView([-27.4, -49], 7)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 11,
  }).addTo(map)
  const markers = L.layerGroup().addTo(map)
  return (list: HTMLElement[]) => {
    map.invalidateSize()
    markers.clearLayers()
    const bounds = L.latLngBounds([])
    for (const [city, point] of Object.entries(coords)) {
      const places = list.filter((p) => p.dataset.city === city)
      if (!places.length) continue
      const xy = point as [number, number],
        info = document.createElement('div')
      info.innerText = city + ' · ' + places.length
      for (const c of places) {
        const a = document.createElement('a')
        a.href = c.querySelector('a')!.href
        a.textContent = c.querySelector('h3')!.textContent
        a.style.display = 'block'
        info.append(a)
      }
      L.circleMarker(xy, { radius: 10, color: 'white', weight: 2, fillColor: '#006d77', fillOpacity: 1 })
        .addTo(markers)
        .bindPopup(info)
      bounds.extend(xy)
    }
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [28, 28], maxZoom: 9 })
  }
}
