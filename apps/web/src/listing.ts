import { cardSet, cardSizes } from '../../../packages/media/card'
import type { Item } from './search'

function createCard(item: Item) {
  const template = (id: string) => (document.getElementById(id) as HTMLTemplateElement).content
  const card = template('card-template').firstElementChild!.cloneNode(true) as HTMLElement
  Object.assign(card.dataset, {
    city: item.city,
    brand: item.brand,
    type: item.category,
    id: item.id,
    tags: item.tags.join('|'),
  })
  card.querySelector('a')!.href = '/' + item.id + '/'
  card.querySelector('h3')!.textContent = item.name
  card.querySelector('p')!.textContent = item.title || ''
  card
    .querySelector('.meta')!
    .replaceChildren(template('card-' + item.category).cloneNode(true), item.city)
  if (!item.video) card.querySelector('.play')!.remove()
  if (item.photo && item.crop) {
    const image = new Image(960, 660)
    image.alt = item.alt || ''
    image.style.objectPosition = item.focus || 'center'
    image.loading = 'lazy'
    image.decoding = 'async'
    image.fetchPriority = 'low'
    image.sizes = cardSizes
    image.dataset.hires = cardSet(item.crop)
    image.src = item.photo.replace(/-240\.webp$/, '-144.webp')
    card.querySelector('.blank')!.replaceWith(image)
  }
  const favorite = card.querySelector('button')!
  favorite.dataset.save = item.id
  favorite.setAttribute('aria-label', 'Salvar ' + item.name)
  return card
}

type Visit = { id: string; limit: number; top: number; index: number; left?: number }

// O índice já está na página. Não há uma cadeia de downloads para chegar ao resultado 30.
export function listing(
  observe: (node: Element, first: boolean) => void,
  unobserve: (node: Element) => void,
  favorite: (id: string) => boolean,
) {
  const grid = document.getElementById('results')!
  const more = document.getElementById('show-more') as HTMLAnchorElement
  const progress = document.getElementById('progress')!
  const previous = document.querySelector<HTMLElement>('.previous-page')
  const strip = document.getElementById('map-cards')!
  const size = Number(grid.dataset.size)
  const initialPage = Number(grid.dataset.page)
  const base = grid.dataset.base!
  let results: Item[] = [],
    start = 0,
    end = 0,
    suspended = false
  let observer: IntersectionObserver | undefined
  let visit: Visit | undefined = history.state?.visit
  let firstLoad = true
  let restoring = !!visit

  function pause() {
    observer?.disconnect()
    observer = undefined
  }
  function resume() {
    pause()
    if (suspended || restoring || more.hidden || !('IntersectionObserver' in window)) return
    observer = new IntersectionObserver(
      (entries, source) => {
        if (source !== observer || !entries.some((e) => e.isIntersecting)) return
        // Leitura por teclado não deve fazer o controle focado fugir pela tela.
        if (document.activeElement !== more) append()
      },
      { rootMargin: Math.round(innerHeight / 2) + 'px 0px' },
    )
    observer.observe(more)
  }
  function update() {
    const done = end >= results.length
    more.hidden = done
    progress.textContent =
      results.length <= size
        ? ''
        : (start ? start + 1 + ' a ' : '') +
          end +
          ' de ' +
          results.length +
          (done ? ' · Fim da lista' : '')
    if (!done) more.href = base + 'pagina/' + (Math.floor(end / size) + 1) + '/'
    resume()
  }
  function append(keyboard = false) {
    if (suspended || end >= results.length) return
    pause()
    let added: HTMLElement[]
    try {
      added = results.slice(end, end + size).map(createCard)
    } catch {
      progress.textContent = 'Não foi possível mostrar os próximos destinos. Tente novamente.'
      return
    }
    grid.append(...added)
    end += added.length
    for (const card of added) connect(card, false)
    if (keyboard) added[0].querySelector('a')!.focus({ preventScroll: true })
    update()
  }
  function connect(card: HTMLElement, first: boolean) {
    card.querySelector('button')!.setAttribute('aria-pressed', String(favorite(card.dataset.id!)))
    observe(card, first)
  }
  more.onclick = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    append(e.detail === 0)
  }
  more.onkeydown = (e) => {
    if (e.key === ' ') {
      e.preventDefault()
      append(true)
    }
  }
  function remember(e: MouseEvent) {
    const link = (e.target as Element).closest('a')
    if (!link || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const card = link.closest<HTMLElement>('[data-id]')!
    const index = results.findIndex((x) => x.id === card.dataset.id)
    if (index < 0) return
    const point: Visit = {
      id: results[index].id,
      index,
      limit: end,
      top: link.getBoundingClientRect().top,
      ...(strip.contains(link) && { left: strip.scrollLeft }),
    }
    history.replaceState({ ...history.state, visit: point }, '')
  }
  grid.addEventListener('click', remember)
  strip.addEventListener('click', remember)
  function restoreAnchor() {
    if (!visit || !restoring) return
    const map = visit.left !== undefined
    if (map && suspended && !strip.children.length) return
    const target = map && suspended ? strip : grid
    const card =
      Array.from(target.children).find((el) => (el as HTMLElement).dataset.id === visit?.id) ||
      target.firstElementChild
    const link = card instanceof HTMLAnchorElement ? card : card?.querySelector('a')
    if (link) {
      if (target === strip) strip.scrollLeft = visit.left || 0
      link.focus({ preventScroll: true })
      window.scrollBy({ top: link.getBoundingClientRect().top - visit.top, behavior: 'instant' })
    }
    restoring = false
    resume()
  }
  let loaded = false
  window.addEventListener('pagehide', pause)
  window.addEventListener('pageshow', (e) => {
    loaded = true
    if (e.persisted) return resume()
    if (restoring) void document.fonts.ready.then(() => requestAnimationFrame(restoreAnchor))
  })
  return {
    render(items: Item[], filtered: boolean, map: boolean) {
      pause()
      if (!firstLoad) {
        restoring = false
        visit = undefined
      }
      suspended = map
      results = items
      const page = firstLoad && !filtered ? initialPage : 1
      if (previous) previous.hidden = page === 1
      grid.dataset.page = String(page)
      grid.dataset.total = String(items.length)
      start = (page - 1) * size
      const index = visit ? items.findIndex((x) => x.id === visit?.id) : -1
      end = Math.min(items.length, Math.max(start + size, visit?.limit || 0, index + 1))
      const existing = new Map(
        Array.from(grid.children, (el) => [(el as HTMLElement).dataset.id, el as HTMLElement]),
      )
      const nodes = results.slice(start, end).map((item) => existing.get(item.id) || createCard(item))
      const changed =
        grid.childElementCount !== nodes.length || nodes.some((n, i) => grid.children[i] !== n)
      if (changed) {
        unobserve(grid)
        grid.replaceChildren(...nodes)
      }
      nodes.forEach((n, i) => connect(n, !map && (restoring ? i + start === index : i === 0)))
      firstLoad = false
      update()
    },
    mode(map: boolean) {
      suspended = map
      if (map) pause()
      else resume()
    },
    mapReady() {
      if (loaded && restoring) requestAnimationFrame(restoreAnchor)
    },
  }
}
