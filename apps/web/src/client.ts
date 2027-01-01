import { autocomplete, ranker, norm, type Item } from './search'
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
function tell(msg: string, undo?: () => void) {
  clearTimeout(notice)
  toast.hidden = false
  toast.innerText = msg
  if (undo) {
    const b = document.createElement('button')
    b.innerText = 'Desfazer'
    b.onclick = undo
    toast.append(b)
  }
  notice = window.setTimeout(() => (toast.hidden = true), 4200)
}
const favs = many('[data-save]'),
  cards = many('#results .card')
function showSaved() {
  for (const f of favs) f.setAttribute('aria-pressed', String(saved.includes(f.dataset.save!)))
  if (document.body.dataset.screen === 'saved') {
    for (const c of cards) c.hidden = !saved.includes(c.dataset.id!)
    resultCount(cards.filter((c) => !c.hidden).length)
  }
}
function resultCount(n: number) {
  $('#count').innerText = n + ' ' + (n === 1 ? 'destino' : 'destinos')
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
favs.forEach(
  (b) =>
    (b.onclick = (e) => {
      e.preventDefault()
      toggle(b.dataset.save!)
    }),
)
showSaved()
window.addEventListener('pageshow', () => {
  try {
    if (!temp) saved = JSON.parse(localStorage.getItem('verao.favorites') || '[]')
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
if (back && document.referrer.startsWith(location.origin + '/'))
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
function openDialog(d: HTMLDialogElement) {
  const trigger = document.activeElement as HTMLElement
  d.showModal()
  history.pushState({ overlay: d.id }, '', location.href)
  d.addEventListener(
    'close',
    () => {
      if (history.state?.overlay === d.id) history.back()
      trigger?.focus({ preventScroll: true })
    },
    { once: true },
  )
}
window.onpopstate = () => {
  document.querySelector<HTMLDialogElement>('dialog[open]')?.close()
}
many('[data-close]').forEach((b) => (b.onclick = () => b.closest('dialog')?.close()))
const player = $<HTMLDialogElement>('#player')
if (player) setupVideo(player, $('[data-video]'), openDialog)
// As miniaturas permanecem visíveis mesmo sem JavaScript. A foto cheia só é solicitada perto da tela.
if ('IntersectionObserver' in window) {
  const photos = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting || e.intersectionRatio === 0) continue
        const img = e.target as HTMLImageElement
        img.srcset = img.dataset.hires!
        delete img.dataset.hires
        photos.unobserve(img)
      }
    },
    { rootMargin: '50px 0px', threshold: 0.001 },
  )
  many('img[data-hires]').forEach((img) => photos.observe(img))
} else
  for (const img of document.querySelectorAll<HTMLImageElement>('img[data-hires]'))
    img.srcset = img.dataset.hires!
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
    img.srcset = p.dataset.hires || p.srcset
    img.src = p.src
    img.alt = p.alt
    $('#viewer').replaceChildren(img)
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
    if (e.key === 'ArrowLeft') slide(index - 1)
    if (e.key === 'ArrowRight') slide(index + 1)
  }
  gal.ontouchstart = (e) => {
    single = e.touches.length === 1
    start = e.changedTouches[0].clientX
    startY = e.changedTouches[0].clientY
  }
  gal.ontouchend = (e) => {
    let dx = e.changedTouches[0].clientX - start
    if (single && Math.abs(dx) > Math.max(48, Math.abs(e.changedTouches[0].clientY - startY) * 1.4))
      slide(index - Math.sign(dx))
  }
}
const form = document.querySelector<HTMLFormElement>('form.search')
const items: Item[] = JSON.parse(form?.dataset.index || '[]')
const rank = ranker(items)
const filters = $<HTMLDialogElement>('#filters')
if (filters) {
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
  const maparea = $('#maparea')
  let draw: ((v: HTMLElement[]) => void) | undefined
  function filter(apply: boolean) {
    const chosen = (name: string) =>
      checks.filter((c) => c.name === name && c.checked).map((c) => c.value)
    const types = chosen('categoria'),
      tags = chosen('perfil')
    const scored = new Map(rank(q.value).map((item, i) => [item.id, i]))
    const visible = cards
      .filter(
        (c) =>
          (!city.value || c.dataset.city === city.value) &&
          (!types.length || types.includes(c.dataset.type!)) &&
          (!tags.length || tags.some((t) => c.dataset.tags!.split('|').includes(t))) &&
          scored.has(c.dataset.id!),
      )
      .sort((a, b) => scored.get(a.dataset.id!)! - scored.get(b.dataset.id!)!)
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
    $('#n').innerText = count ? '(' + count + ')' : ''
    for (const k of ['categoria', 'perfil', 'q', 'cidade']) params.delete(k)
    if (city.value) params.set('cidade', city.value)
    if (q.value) params.set('q', q.value)
    checks.filter((c) => c.checked).forEach((c) => params.append(c.name, c.value))
    const url = location.pathname + (params.size ? '?' + params.toString() : '')
    history.replaceState(history.state, '', url)
    cards.forEach((c) => (c.hidden = !visible.includes(c)))
    const grid = $('#results')
    for (const c of visible) grid.append(c)
    resultCount(visible.length)
    if (!maparea.hidden) draw?.(visible)
  }
  restore()
  filter(true)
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
    checks.forEach((c) => (c.checked = false))
    filter(true)
  }
  $('#mapbtn').onclick = async () => {
    maparea.hidden = !maparea.hidden
    $('#mapbtn').setAttribute('aria-expanded', String(!maparea.hidden))
    if (!maparea.hidden)
      try {
        draw ??= (await import('./map')).createMap()
        draw(cards.filter((c) => !c.hidden))
      } catch {
        tell('Mapa indisponível. Consulte as rotas nas fichas.')
        maparea.hidden = true
      }
  }
}
if (form) autocomplete(form, items, rank)
export {}
