export interface Item {
  id: string
  brand: string
  name: string
  city: string
  category: string
  label: string
  tags: string[]
  alias: string
  keywords: string
  photo?: string
  title?: string
  video?: boolean
  crop?: string
  focus?: string
  alt?: string
}
export const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
const skip = new Set([
  'a',
  'o',
  'os',
  'as',
  'de',
  'da',
  'do',
  'dos',
  'das',
  'no',
  'na',
  'nos',
  'nas',
  'em',
  'para',
  'pra',
  'com',
  'e',
  'um',
  'uma',
  'que',
  'tem',
  'por',
  'onde',
  'ir',
  'dia',
  'sc',
  'fazer',
  'passear',
  'passeio',
  'passeios',
  'quero',
  'ver',
  'meus',
  'minha',
  'meu',
])
export const compactWords = (text: string) => [...new Set(norm(text).split(' '))].join(' ')
function near(a: string, b: string) {
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false
  if (a.length > b.length) [a, b] = [b, a]
  let k = 0
  while (k < a.length && a[k] === b[k]) k++
  if (a.length !== b.length) return a.slice(k) === b.slice(k + 1)
  return (
    a.slice(k + 1) === b.slice(k + 1) ||
    (a[k] === b[k + 1] && a[k + 1] === b[k] && a.slice(k + 2) === b.slice(k + 2))
  )
}
export function ranker(items: Item[]) {
  const index = items.map((item) => {
    const name = norm(item.name),
      city = norm(item.city)
    const fields = [
      name,
      norm(item.alias),
      city,
      norm(item.label + ' ' + item.tags.join(' ')),
      item.keywords,
    ]
    return { item, name, city, fields: fields.map((s) => s.split(' ')) }
  })
  let previous: string | undefined,
    matches: Item[] = []
  return function rank(input: string) {
    const query = norm(input.slice(0, 120))
    if (previous === query) return matches
    previous = query
    if (!query) return (matches = items)
    const words = query.split(' ').filter((w) => w && !skip.has(w))
    matches = index
      .map(({ item, name, city, fields }) => {
        let score =
          name === query
            ? 200
            : name.startsWith(query)
              ? 80
              : name.includes(query)
                ? 55
                : city === query
                  ? 30
                  : 0
        for (const term of words) {
          let best = 0
          for (const [i, field] of fields.entries())
            for (const w of field) {
              const quality =
                w === term
                  ? 22
                  : w.startsWith(term)
                    ? 18
                    : term.length >= 4 && w.includes(term)
                      ? 12
                      : i < 4 && near(w, term)
                        ? 8
                        : 0
              best = Math.max(best, quality - i * 2)
            }
          if (!best) return { item, score: -1 }
          score += best
        }
        return { item, score }
      })
      .filter((x) => x.score >= 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.item)
    return matches
  }
}
type Option = { label: string; detail: string; link: string; photo?: string; symbol?: string }
export function autocomplete(
  form: HTMLFormElement,
  items: Item[],
  rank: ReturnType<typeof ranker>,
  allowed: (id: string) => boolean,
) {
  const input = form.querySelector('input')!,
    list = document.querySelector<HTMLElement>('#choices')!
  const live = document.querySelector<HTMLElement>('#suggest-status')!
  let active = -1,
    options: Option[] = []
  function select(n: number) {
    active = n
    for (const [i, el] of Array.from(list.children).entries())
      el.setAttribute('aria-selected', String(i === n))
    if (n < 0) {
      input.removeAttribute('aria-activedescendant')
      return
    }
    const el = list.children[n]
    input.setAttribute('aria-activedescendant', el.id)
    el.scrollIntoView({ block: 'nearest' })
  }
  function close() {
    select(-1)
    list.hidden = true
    input.setAttribute('aria-expanded', 'false')
    live.textContent = ''
  }
  const viewport = window.visualViewport
  function fit() {
    if (!viewport || list.hidden) return
    const remaining = viewport.height + viewport.offsetTop - form.getBoundingClientRect().bottom - 18
    list.style.setProperty('--max-list', Math.max(128, remaining) + 'px')
  }
  viewport?.addEventListener('resize', fit)
  viewport?.addEventListener('scroll', fit)
  function refresh() {
    const query = norm(input.value)
    const results = rank(input.value).filter((d) => allowed(d.id))
    const extras: Option[] = []
    if (query) {
      if (form.id === 'quick' && query.length >= 3) {
        const categories = new Map(results.map((d) => [d.category, d.label]))
        for (const [id, label] of categories) {
          const singular = (s: string) =>
            norm(s)
              .split(' ')
              .map((w) => w.replace(/s$/, ''))
              .join(' ')
          if (!singular(label).startsWith(singular(query))) continue
          const count = items.filter((i) => i.category === id).length
          extras.push({
            label,
            detail: 'Categoria · ' + count + (count === 1 ? ' destino' : ' destinos'),
            link:
              id === 'parques-aquaticos'
                ? '/parques-aquaticos/'
                : '/explorar/?categoria=' + encodeURIComponent(id),
            symbol: id === 'parques-aquaticos' ? 'water' : 'category',
          })
        }
      }
      for (const name of [...new Set(results.map((d) => d.city))]) {
        const cityQuery =
          query === 'bc' ? 'balneario camboriu' : query === 'floripa' ? 'florianopolis' : query
        if (!norm(name).startsWith(cityQuery)) continue
        const count = results.filter((r) => r.city === name).length
        const params = new URLSearchParams(location.search)
        params.delete('q')
        params.set('cidade', name)
        extras.push({
          label: name,
          detail: 'Cidade · ' + count + (count === 1 ? ' destino' : ' destinos'),
          link:
            (form.id === 'finder' ? location.pathname.replace(/pagina\/\d+\/$/, '') : '/explorar/') +
            '?' +
            params,
          symbol: 'pin',
        })
      }
    } else if (form.id !== 'finder') {
      for (const [label, detail, link, symbol] of [
        ['Parques aquáticos', 'Piscinas e toboáguas', '/parques-aquaticos/', 'water'],
        ['Dia de chuva', 'Passeios cobertos', '/explorar/?perfil=Coberto', 'rain'],
        ['Férias com hospedagem', 'Hotéis, parques e resorts', '/explorar/?perfil=Hospedagem', 'hotel'],
      ])
        extras.push({ label, detail, link, symbol })
    }
    const choices = query
      ? results
      : items.filter(
          (d) =>
            ['agua-show-park', 'vila-encantada', 'unipraias', 'oceanic-aquarium'].includes(d.id) &&
            allowed(d.id),
        )
    options = [
      ...extras.slice(0, 3),
      ...choices.map((d) => ({
        label: d.name,
        detail: d.city + ' · ' + d.label,
        photo: d.photo,
        link: '/' + d.id + '/',
      })),
    ].slice(0, 6)
    if ((!query || !options.length) && form.id === 'finder') return close()
    list.replaceChildren()
    select(-1)
    for (const [i, option] of options.entries()) {
      const row = document.createElement('li')
      row.id = 'option-' + i
      row.setAttribute('role', 'option')
      row.setAttribute('aria-selected', 'false')
      if (option.photo) {
        const image = new Image(48, 48)
        image.alt = ''
        image.src = option.photo
        row.append(image)
      } else
        row.append(
          document
            .querySelector<HTMLTemplateElement>('#s-' + (option.symbol || 'pin'))!
            .content.cloneNode(true),
        )
      const text = document.createElement('div')
      const label = document.createElement('strong'),
        detail = document.createElement('small')
      label.textContent = option.label
      detail.textContent = option.detail
      text.append(label, detail)
      row.append(text)
      row.onclick = () => location.assign(option.link)
      list.append(row)
    }
    if (!options.length) {
      const row = document.createElement('li')
      row.setAttribute('role', 'option')
      row.setAttribute('aria-disabled', 'true')
      row.textContent = 'Nenhum resultado. Tente outra cidade ou atração.'
      list.append(row)
    }
    list.hidden = false
    fit()
    list.scrollTop = 0
    input.setAttribute('aria-expanded', 'true')
    live.textContent = options.length ? options.length + ' sugestões' : 'Nenhuma sugestão'
  }
  list.onmousedown = (e) => e.preventDefault()
  input.addEventListener('focus', refresh)
  input.addEventListener('click', refresh)
  input.addEventListener('input', refresh)
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return
    if (e.key === 'Escape' && !list.hidden) {
      e.preventDefault()
      close()
    }
    if (e.key === 'Tab') close()
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (list.hidden) refresh()
      if (!options.length || list.hidden) return
      select(
        e.key === 'ArrowDown'
          ? (active + 1) % options.length
          : active <= 0
            ? options.length - 1
            : active - 1,
      )
    }
  })
  form.addEventListener(
    'submit',
    (e) => {
      if (active >= 0 && !list.hidden) {
        e.preventDefault()
        location.assign(options[active].link)
      }
      close()
      input.blur()
    },
    true,
  )
  document.addEventListener('pointerdown', (e) => {
    if (!form.contains(e.target as Node)) close()
  })
  document.addEventListener('focusin', (e) => {
    if (!form.contains(e.target as Node)) close()
  })
  window.addEventListener('pagehide', close)
}
