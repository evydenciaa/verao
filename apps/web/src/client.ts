import { autocomplete, ranker, norm, type Item } from './search'
import { listing } from './listing'
import { setupVideo } from './video'
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
const many = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s))
const toast = $('#toast')
let notice: number,
  temp = false,
  saved: string[] = []
try {
  saved = JSON.parse(localStorage.getItem('verao.favorites') || '[]')
  if (!Array.isArray(saved)) saved = []
} catch {
  temp = true
}
function tell(msg: string, undo?: () => void, label = 'Desfazer') {
  clearTimeout(notice)
  toast.hidden = false
  toast.innerText = msg
  if (undo) {
    const b = document.createElement('button')
    b.innerText = label
    b.onclick = undo
    toast.append(b)
  }
  notice = window.setTimeout(() => (toast.hidden = true), 4200)
}
function refreshNotice() {
  if (!navigator.onLine) return
  tell('Este conteúdo pode ter mudado.', () => location.reload(), 'Atualizar')
}
window.addEventListener(
  'error',
  (e) => {
    const el = e.target
    if (el instanceof HTMLImageElement && !el.srcset && el.src.startsWith(location.origin + '/fotos/'))
      refreshNotice()
  },
  true,
)
function showSaved() {
  for (const f of many('[data-save]'))
    f.setAttribute('aria-pressed', String(saved.includes(f.dataset.save!)))
  if (document.body.dataset.screen === 'saved') {
    const cards = many('#results .card')
    for (const c of cards) c.hidden = !saved.includes(c.dataset.id!)
    resultCount(cards.filter((c) => !c.hidden).length)
  }
}
function resultCount(n: number) {
  $('#count').textContent = n + ' ' + (n === 1 ? 'destino' : 'destinos')
  $('.empty').hidden = n !== 0
}
function toggle(id: string) {
  const has = saved.includes(id)
  saved = has ? saved.filter((x) => x !== id) : [...saved, id]
  try {
    localStorage.setItem('verao.favorites', JSON.stringify(saved))
  } catch {
    temp = true
  }
  showSaved()
  tell(
    (has ? 'Removido' : 'Passeio salvo') + (temp ? ' · lista temporária' : ''),
    has ? () => toggle(id) : undefined,
  )
}
document.addEventListener('click', (e) => {
  const button = (e.target as Element).closest<HTMLElement>('[data-save]')
  if (button) {
    e.preventDefault()
    toggle(button.dataset.save!)
  }
})
showSaved()
window.addEventListener('pageshow', () => {
  try {
    if (!temp) {
      const value = JSON.parse(localStorage.getItem('verao.favorites') || '[]')
      if (Array.isArray(value)) saved = value
    }
  } catch {}
  showSaved()
})
many('[data-share]').forEach(
  (b) =>
    (b.onclick = async () => {
      const url = new URL(b.dataset.share!, location.origin).href
      try {
        if (navigator.share) {
          if (
            b.dataset.file &&
            navigator.canShare?.({
              files: [new File([''], b.dataset.file, { type: 'application/pdf' })],
            })
          ) {
            try {
              const res = await fetch(url)
              if (res.ok && res.headers.get('content-type')?.includes('application/pdf')) {
                const file = new File([await res.blob()], b.dataset.file, { type: 'application/pdf' })
                if (navigator.canShare({ files: [file] })) {
                  await navigator.share({ title: document.title, files: [file] })
                  return
                }
              }
            } catch (e) {
              if ((e as Error).name === 'AbortError') return
            }
          }
          await navigator.share({ title: document.title, url })
          return
        }
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
      try {
        await navigator.clipboard.writeText(url)
        tell('Link copiado')
      } catch {
        window.prompt('Copie o link', url)
      }
    }),
)
const anchors = many('.utility a')
if (anchors.length) {
  const sections = anchors
    .map((a) => ({ a, target: $(a.getAttribute('href')!) }))
    .sort((x, y) => x.target.offsetTop - y.target.offsetTop)
  let scheduled = false
  const highlight = () => {
    scheduled = false
    const active = sections
      .filter((x) => x.target.getBoundingClientRect().top < innerHeight * 0.35)
      .at(-1)
    for (const s of sections) {
      if (s.a.hasAttribute('aria-current') === (s === active)) continue
      if (s === active) s.a.setAttribute('aria-current', 'location')
      else s.a.removeAttribute('aria-current')
    }
  }
  addEventListener(
    'scroll',
    () => {
      if (!scheduled) {
        scheduled = true
        requestAnimationFrame(highlight)
      }
    },
    { passive: true },
  )
  highlight()
}
function openTopic() {
  if (!/^#dica-\d+$/.test(location.hash)) return
  const topic = document.getElementById(location.hash.slice(1))
  if (topic instanceof HTMLDetailsElement) {
    topic.open = true
    topic.scrollIntoView()
  }
}
openTopic()
window.addEventListener('hashchange', openTopic)
if (location.hash === '#planejar') document.querySelector('#planejar')?.scrollIntoView()
const back = $('.back')
if (back && history.length > 1 && document.referrer.startsWith(location.origin + '/'))
  back.onclick = (e) => {
    e.preventDefault()
    history.back()
  }
const until = $('[data-until]')
if (
  until &&
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date()) >
    until.dataset.until!
)
  until.hidden = true
const stack: HTMLDialogElement[] = []
function openDialog(d: HTMLDialogElement, source?: HTMLElement) {
  if (d.open) return
  stack.push(d)
  const trigger = source || (document.activeElement as HTMLElement)
  d.showModal()
  history.pushState({ ...history.state, overlay: d.id }, '', location.href)
  d.addEventListener(
    'close',
    () => {
      const at = stack.indexOf(d)
      if (at >= 0) stack.splice(at, 1)
      if (history.state?.overlay === d.id) history.back()
      trigger?.focus({ preventScroll: true })
    },
    { once: true },
  )
}
window.onpopstate = () => {
  const top = stack.at(-1)
  if (top?.open && history.state?.overlay !== top.id) top.close()
}
many('[data-close]').forEach((b) => (b.onclick = () => b.closest('dialog')?.close()))
const player = $<HTMLDialogElement>('#player')
if (player) setupVideo(player, $('[data-video]'), openDialog)
// As miniaturas permanecem visíveis mesmo sem JavaScript. A foto cheia só é solicitada perto da tela.
function promote(img: HTMLImageElement, first = false) {
  if (!img.dataset.hires) return
  photos?.unobserve(img)
  if (first) {
    img.fetchPriority = 'high'
    img.loading = 'eager'
  }
  img.addEventListener('error', () => img.removeAttribute('srcset'), { once: true })
  img.srcset = img.dataset.hires
  delete img.dataset.hires
}
const photos =
  'IntersectionObserver' in window
    ? new IntersectionObserver(
        (entries) => {
          for (const e of entries)
            if (e.isIntersecting && e.intersectionRatio && e.target.isConnected)
              promote(e.target as HTMLImageElement)
        },
        // Na abertura da Home a primeira faixa fica a poucos pixels da dobra.
        // Espere o gesto de rolagem antes de baixar uma segunda cópia da capa.
        { rootMargin: document.querySelector('#quick') ? '0px' : '50px 0px', threshold: 0.001 },
      )
    : undefined
function observe(node: Element, first = false) {
  for (const img of node.querySelectorAll<HTMLImageElement>('img[data-hires]')) {
    if (first || !photos) promote(img, first)
    else photos.observe(img)
  }
}
function unobserve(node: Element) {
  for (const img of node.querySelectorAll('img[data-hires]')) photos?.unobserve(img)
}
if (document.body.dataset.screen !== 'list') observe(document.body)
window.addEventListener('pagehide', () => photos?.disconnect())
window.addEventListener('pageshow', (e) => {
  if (e.persisted) observe(document.body)
})
const preview = $('[data-preview]')
if (preview) preview.onclick = () => $('[data-video]').click()
// O navegador faz o gesto e o encaixe. A mesma posição comanda a faixa de miniaturas e os indicadores.
function carousel(track: HTMLElement, buttons: HTMLElement[], update?: (n: number) => void) {
  if (!track) return
  let active = 0
  const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  const move = (n: number) => track.scrollTo({ left: n * track.clientWidth, behavior })
  buttons.forEach((b, i) => (b.onclick = () => move(i)))
  track.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
    e.preventDefault()
    move(active + (e.key === 'ArrowRight' ? 1 : -1))
  }
  track.addEventListener(
    'scroll',
    () => {
      const n = Math.round(track.scrollLeft / track.clientWidth)
      if (n === active || !buttons[n]) return
      active = n
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(n === i)))
      update?.(n)
    },
    { passive: true },
  )
}
carousel($('.features'), many('[data-feature]'))
const reel = $('.reel')
const thumbs = many('.photos [data-pick]')
carousel(reel, thumbs, (n) => {
  const total = $('.stage .total')
  const key = thumbs[n].dataset.pick!
  total.dataset.show = key
  total.setAttribute('aria-label', key === 'video' ? 'Assistir ao vídeo' : 'Abrir galeria de fotos')
  const direct = $('.stage .video')
  if (direct) direct.hidden = key === 'video'
  $('[data-counter]').innerText = n + 1 + ' / ' + thumbs.length
  const strip = $('.photos')
  const item = thumbs[n].getBoundingClientRect(),
    rail = strip.getBoundingClientRect()
  strip.scrollBy({ left: item.left - rail.left + (item.width - rail.width) / 2, behavior: 'instant' })
})
const gal = $<HTMLDialogElement>('#gallery')
if (gal) {
  const pics = Array.from(document.querySelectorAll<HTMLImageElement>('.reel [data-show] img'))
  gal.addEventListener('close', () => {
    if (reel && reel.getBoundingClientRect().bottom > 0 && thumbs.length) {
      const i = thumbs.findIndex((b) => b.dataset.pick === String(index))
      if (i >= 0) reel.scrollTo({ left: i * reel.clientWidth, behavior: 'instant' })
    }
  })
  const viewer = $('#viewer'),
    zoom = $('#zoom'),
    album = $<HTMLDialogElement>('#album')
  function zoomTo(on: boolean) {
    zoom.setAttribute('aria-pressed', String(on))
    zoom.setAttribute('aria-label', on ? 'Reduzir imagem' : 'Ampliar 2 vezes')
    viewer.classList.toggle('zoomed', on)
    const photo = viewer.querySelector('img')
    if (photo) photo.sizes = on ? '200vw' : '100vw'
    viewer.scrollTo(
      (viewer.scrollWidth - viewer.clientWidth) / 2,
      (viewer.scrollHeight - viewer.clientHeight) / 2,
    )
  }
  zoom.onclick = () => zoomTo(!viewer.classList.contains('zoomed'))
  viewer.ondblclick = () => zoom.click()
  const tiles = $('#tiles'),
    movies = $('#movies')
  const panes = many('[data-pane]')
  for (const btn of panes)
    btn.onclick = () => {
      const showPhotos = btn.dataset.pane === 'images'
      tiles.hidden = !showPhotos
      movies.hidden = showPhotos
      for (const el of panes) el.setAttribute('aria-pressed', String(btn === el))
      album.scrollTop = 0
    }
  for (const b of many('[data-album]'))
    b.onclick = () => {
      if (album.open) {
        gal.close()
        return
      }
      if (!tiles.childElementCount)
        for (const [n, p] of pics.entries()) {
          const item = document.createElement('button')
          item.setAttribute('aria-label', 'Foto ' + (n + 1) + ' · ' + p.alt)
          const mini = new Image()
          mini.width = mini.height = n === 0 ? 480 : 240
          mini.loading = 'lazy'
          mini.src = p.src.replace(/-\d+\.webp$/, n === 0 ? '-480.webp' : '-240.webp')
          mini.alt = ''
          mini.style.objectPosition = p.style.objectPosition
          item.append(mini)
          item.onclick = () => {
            if (gal.open) {
              slide(n)
              album.close()
            } else {
              slide(n)
              openDialog(gal, item)
            }
          }
          tiles.append(item)
        }
      panes[0].click()
      openDialog(album, b)
    }
  let index = 0,
    start = 0,
    startY = 0,
    single = false
  function slide(n: number) {
    if (!pics.length) return
    index = (n + pics.length) % pics.length
    const p = pics[index],
      img = new Image()
    img.sizes = '100vw'
    img.fetchPriority = 'high'
    img.srcset = p.dataset.original || p.dataset.hires || p.srcset
    img.src = p.src
    img.alt = p.alt
    zoomTo(false)
    viewer.replaceChildren(img)
    viewer.style.backgroundImage = 'url("' + p.src + '")'
    const finish = () => {
      if (img.isConnected) viewer.style.backgroundImage = ''
    }
    img.onload = finish
    img.onerror = () => {
      finish()
      if (img.srcset) {
        img.removeAttribute('srcset')
        img.src = p.src
      }
    }
    $('#credit').innerText =
      index + 1 + ' / ' + pics.length + ' · ' + p.alt + ' — ' + (p.dataset.credit || $('h1').innerText)
  }
  many('[data-show]').forEach(
    (b) =>
      (b.onclick = () => {
        if (b.dataset.show === 'video') {
          preview.click()
          return
        }
        if (pics.length) {
          slide(+b.dataset.show!)
          openDialog(gal)
        }
      }),
  )
  $('#prev').onclick = () => slide(index - 1)
  $('#next').onclick = () => slide(index + 1)
  gal.onkeydown = (e) => {
    if (viewer.classList.contains('zoomed')) return
    if (e.key === 'ArrowLeft') slide(index - 1)
    if (e.key === 'ArrowRight') slide(index + 1)
  }
  gal.ontouchstart = (e) => {
    single = e.touches.length === 1 && !viewer.classList.contains('zoomed')
    start = e.changedTouches[0].clientX
    startY = e.changedTouches[0].clientY
  }
  gal.ontouchend = (e) => {
    if ((window.visualViewport?.scale || 1) > 1) return
    let dx = e.changedTouches[0].clientX - start
    if (single && Math.abs(dx) > Math.max(48, Math.abs(e.changedTouches[0].clientY - startY) * 1.4))
      slide(index - Math.sign(dx))
  }
}
const copyAddress = $('#copy-address')
if (copyAddress)
  copyAddress.onclick = async () => {
    const text = $('#address').innerText.trim()
    try {
      await navigator.clipboard.writeText(text)
      tell('Endereço copiado')
    } catch {
      window.prompt('Copie o endereço', text)
    }
  }
const form = document.querySelector<HTMLFormElement>('form.search')
const items: Item[] = JSON.parse($('#search-index')?.textContent || '[]')
const rank = ranker(items)
const filters = $<HTMLDialogElement>('#filters')
let allowed = new Set(items.map((item) => item.id))
if (filters) {
  const list = listing(observe, unobserve, (id) => saved.includes(id))
  const city = $<HTMLSelectElement>('#city'),
    q = $<HTMLInputElement>('#q'),
    params = new URLSearchParams(location.search)
  const checks = Array.from(filters.querySelectorAll<HTMLInputElement>('input'))
  const restore = () => {
    q.value = params.get('q') || ''
    city.value =
      Array.from(city.options).find((x) => norm(x.value) === norm(params.get('cidade') || ''))?.value ||
      ''
    checks.forEach((c) => (c.checked = params.getAll(c.name).includes(c.value)))
  }
  const maparea = $('#maparea'),
    mapbtn = $('#mapbtn'),
    listbtn = $('#listbtn')
  const picks = many('[data-type-pick]')
  let shown: Item[] = []
  let changed = false
  function persist() {
    const url = new URL(location.href)
    if (changed) url.pathname = $('#results').dataset.base!
    for (const key of ['categoria', 'perfil', 'q', 'cidade', 'modo']) {
      url.searchParams.delete(key)
      params.getAll(key).forEach((v) => url.searchParams.append(key, v))
    }
    if (params.get('modo') !== 'mapa') url.searchParams.delete('foco')
    if (url.href !== location.href || (changed && history.state?.visit)) {
      history.replaceState(changed ? { ...history.state, visit: undefined } : history.state, '', url)
    }
  }
  let draw: ((v: Item[]) => void) | undefined
  function filter(apply: boolean, initial = false) {
    const chosen = (name: string) =>
      checks.filter((c) => c.name === name && c.checked).map((c) => c.value)
    const types = chosen('categoria'),
      tags = chosen('perfil')
    const visible = rank(q.value).filter(
      (c) =>
        (!city.value || c.city === city.value) &&
        (!types.length || types.includes(c.category)) &&
        (!tags.length || tags.some((t) => c.tags.includes(t))),
    )
    $('#apply').toggleAttribute('disabled', !visible.length)
    $('#apply').innerText =
      'Ver ' + visible.length + (visible.length === 1 ? ' resultado' : ' resultados')
    if (!apply) return
    const count = types.length + tags.length + Number(!!city.value)
    const labels = $('#applied')
    labels.replaceChildren()
    const chip = (text: string, remove: () => void) => {
      const b = document.createElement('button')
      b.textContent = text + ' ×'
      b.setAttribute('aria-label', 'Remover filtro ' + text)
      b.onclick = () => {
        remove()
        filter(true)
        ;(labels.querySelector('button') || $('[data-panel]')).focus({ preventScroll: true })
      }
      labels.append(b)
    }
    if (city.value)
      chip(city.value, () => {
        city.value = ''
      })
    for (const c of checks.filter((c) => c.checked))
      chip(c.closest('label')?.textContent?.trim() || c.value, () => {
        c.checked = false
      })
    $('#n').hidden = !count
    $('#n').innerText = String(count)
    $('#clear').hidden = !count && !q.value
    for (const b of picks)
      b.setAttribute(
        'aria-pressed',
        String(b.dataset.typePick ? types.includes(b.dataset.typePick) : !types.length),
      )
    shown = visible
    allowed = new Set(visible.map((item) => item.id))
    for (const k of ['categoria', 'perfil', 'q', 'cidade']) params.delete(k)
    if (city.value) params.set('cidade', city.value)
    if (q.value) params.set('q', q.value)
    checks.filter((c) => c.checked).forEach((c) => params.append(c.name, c.value))
    changed = !initial || !!(count || q.value)
    persist()
    list.render(visible, changed, params.get('modo') === 'mapa')
    resultCount(visible.length)
    if (!maparea.hidden) draw?.(visible)
  }
  restore()
  filter(true, true)
  for (const button of picks)
    button.onclick = () => {
      const key = button.dataset.typePick
      const deselect = button.getAttribute('aria-pressed') === 'true'
      for (const c of checks)
        if (c.name === 'categoria') c.checked = !!key && !deselect && c.value === key
      filter(true)
    }
  // O histórico do painel conserva a consulta anterior até fechar. Reaplicar a seleção confirmada.
  addEventListener('popstate', () => {
    if (!filters.open) persist()
  })
  filters.onclick = (e) => {
    if (e.target === filters && e.clientY < filters.getBoundingClientRect().top) filters.close()
  }
  let startSheet = 0
  const handle = $('.sheet-head')
  handle.ontouchstart = (e) => {
    startSheet = e.touches[0].clientY
  }
  handle.ontouchend = (e) => {
    if (e.changedTouches[0].clientY - startSheet > 65) filters.close()
  }
  $('#finder').onsubmit = (e) => {
    if (e.defaultPrevented) return
    e.preventDefault()
    filter(true)
  }
  q.oninput = () => filter(true)
  filters.onchange = () => filter(false)
  $('[data-panel]').onclick = () => {
    restore()
    filter(false)
    openDialog(filters)
  }
  filters.addEventListener('close', restore)
  $('#reset-filters').onclick = () => {
    city.value = ''
    checks.forEach((c) => (c.checked = false))
    filter(false)
  }
  $('#apply').onclick = () => {
    filter(true)
    filters.close()
  }
  $('#clear').onclick = () => {
    q.value = city.value = ''
    if (!maparea.hidden) $('#fit-map').click()
    checks.forEach((c) => (c.checked = false))
    filter(true)
  }
  let loading: Promise<typeof import('./map')> | undefined
  async function view(map: boolean) {
    list.mode(map)
    maparea.hidden = !map
    document.body.classList.toggle('on-map', map)
    mapbtn.setAttribute('aria-pressed', String(map))
    mapbtn.setAttribute('aria-expanded', String(map))
    listbtn.setAttribute('aria-pressed', String(!map))
    if (map) params.set('modo', 'mapa')
    else params.delete('modo')
    persist()
    if (!map) return
    try {
      maparea.setAttribute('aria-busy', 'true')
      const mod = await (loading ??= import('./map'))
      if (maparea.hidden) return
      draw ??= mod.createMap((selected) => {
        if (selected) city.value = selected
        void view(false)
        filter(true)
        $('#count').scrollIntoView({ block: 'nearest' })
      })
      draw(shown)
      list.mapReady()
    } catch {
      loading = undefined
      void view(false)
      tell('Mapa indisponível. Consulte as rotas nas fichas.', () => location.reload(), 'Atualizar')
    } finally {
      maparea.removeAttribute('aria-busy')
    }
  }
  listbtn.onclick = () => void view(false)
  mapbtn.onclick = () => void view(true)
  if (params.get('modo') === 'mapa') void view(true)
}
if (form) autocomplete(form, items, rank, (id) => allowed.has(id))
export {}
