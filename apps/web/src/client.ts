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
if (player) {
  $('[data-video]').onclick = () => {
    const id = $('[data-video]').dataset.video!
    const frame = document.createElement('iframe')
    frame.title = 'Vídeo do destino no YouTube'
    frame.allow = 'fullscreen; picture-in-picture'
    frame.referrerPolicy = 'strict-origin-when-cross-origin'
    frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?rel=0'
    $('#frame').replaceChildren(frame)
    openDialog(player)
  }
  player.addEventListener('close', () => $('#frame').replaceChildren())
}
const reel = $('.reel')
if (reel) {
  const strip = $('.photos'),
    thumbs = many('.photos [data-pick]')
  const total = $('.stage .total')
  const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  let active = 0
  const move = (n: number) => reel.scrollTo({ left: n * reel.clientWidth, behavior })
  thumbs.forEach((b, i) => (b.onclick = () => move(i)))
  reel.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
    e.preventDefault()
    move(active + (e.key === 'ArrowRight' ? 1 : -1))
  }
  reel.addEventListener(
    'scroll',
    () => {
      const n = Math.round(reel.scrollLeft / reel.clientWidth)
      if (n === active || !thumbs[n]) return
      active = n
      total.dataset.show = String(n)
      $('[data-counter]').innerText = n + 1 + ' / ' + thumbs.length
      thumbs.forEach((b, i) => b.setAttribute('aria-pressed', String(i === n)))
      const item = thumbs[n].getBoundingClientRect()
      const rail = strip.getBoundingClientRect()
      strip.scrollBy({ left: item.left - rail.left + (item.width - rail.width) / 2, behavior })
    },
    { passive: true },
  )
}
const gal = $<HTMLDialogElement>('#gallery')
if (gal) {
  const pics = Array.from(document.querySelectorAll<HTMLImageElement>('.photos img'))
  let index = 0,
    start = 0
  function slide(n: number) {
    if (!pics.length) return
    index = (n + pics.length) % pics.length
    const p = pics[index],
      img = new Image()
    img.src = p.src
    img.alt = p.alt
    $('#viewer').replaceChildren(img)
    $('#credit').innerText = index + 1 + ' / ' + pics.length + ' · ' + p.alt + ' — ' + $('h1').innerText
  }
  many('[data-show]').forEach(
    (b) =>
      (b.onclick = () => {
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
  gal.ontouchstart = (e) => (start = e.changedTouches[0].clientX)
  gal.ontouchend = (e) => {
    let dx = e.changedTouches[0].clientX - start
    if (Math.abs(dx) > 52) slide(index - Math.sign(dx))
  }
}
const filters = $<HTMLDialogElement>('#filters')
if (filters) {
  const city = $<HTMLSelectElement>('#city'),
    q = $<HTMLInputElement>('#q'),
    params = new URLSearchParams(location.search)
  const checks = Array.from(filters.querySelectorAll<HTMLInputElement>('input'))
  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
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
    const visible = cards.filter(
      (c) =>
        (!city.value || c.dataset.city === city.value) &&
        (!types.length || types.includes(c.dataset.type!)) &&
        (!tags.length || tags.some((t) => c.dataset.tags!.split('|').includes(t))) &&
        norm(q.value)
          .split(/\s+/)
          .every((word) => norm(c.dataset.q!).includes(word)),
    )
    $('#apply').innerText =
      'Ver ' + visible.length + (visible.length === 1 ? ' resultado' : ' resultados')
    if (!apply) return
    const count = types.length + tags.length + Number(!!city.value)
    $('#n').innerText = count ? '(' + count + ')' : ''
    for (const k of ['categoria', 'perfil', 'q', 'cidade']) params.delete(k)
    if (city.value) params.set('cidade', city.value)
    if (q.value) params.set('q', q.value)
    checks.filter((c) => c.checked).forEach((c) => params.append(c.name, c.value))
    const url = location.pathname + (params.size ? '?' + params.toString() : '')
    history.replaceState(history.state, '', url)
    cards.forEach((c) => (c.hidden = !visible.includes(c)))
    resultCount(visible.length)
    if (!maparea.hidden) draw?.(visible)
  }
  restore()
  filter(true)
  $('#finder').onsubmit = (e) => {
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
export {}
