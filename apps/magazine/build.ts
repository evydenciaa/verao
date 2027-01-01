import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, existsSync, copyFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { icons } from 'lucide'
import sharp from 'sharp'
import { put, sha, json, browserOptions } from '../../packages/cli/io.ts'
import { ed, type Place, link, type Photo, categories, gps } from '../../packages/schemas/catalog.ts'
import { source } from '../../packages/media/photos.ts'
const icon = (k: keyof typeof icons) =>
  '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" width="17" height="17">' +
  icons[k]
    .map(
      ([tag, a]) =>
        '<' +
        tag +
        ' ' +
        Object.entries(a)
          .map(([k, v]) => k + '="' + v + '"')
          .join(' ') +
        '/>',
    )
    .join('') +
  '</svg>'
const pad = (n: number) => String(n).padStart(2, '0')
const escape = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const host = 'https://veraosc.com.br'
const trim = (x: Place) => x.name.replace('Parque Aquático ', '').replace('Hotel Fazenda ', '')
import { portrait, position } from '../../packages/media/direction.ts'
const logo = readFileSync('packages/design-system/verao-sc.svg', 'utf8')
const reverse = logo.replace('#003957', '#ffffff').replaceAll('#ffbc05', '#ffdb35')
const columns = [
  ['Crianças', 'Para os pequenos', 'Castelo ou ilha para brincar.', 'arco-iris', 'multiparque'],
  [
    'Adrenalina',
    'Para quem gosta de altura',
    'Compare as descidas.',
    'recanto-da-natureza',
    'cascaneia',
  ],
  [
    'Descanso',
    'Para desacelerar',
    'Trilha na mata ou passeio de boia.',
    'cascata-carolina',
    'agua-show-park',
  ],
  ['Hospedagem', 'Para ficar mais um dia', 'Consulte os pacotes.', 'cavera-country', 'recanto-do-sol'],
  ['Economia', 'Para organizar os gastos', 'Planeje o almoço em grupo.', 'zacarias', 'recanto-do-sol'],
]
import { routes } from '../../packages/schemas/routes.ts'
import { issue, issuePath } from '../../packages/schemas/issues.ts'
export { pdfSlug } from '../../packages/schemas/issues.ts'
export async function pdf(kind: string, featured?: string, shared?: import('playwright').Browser) {
  if (!['parques', 'geral'].includes(kind)) throw Error('Escolha geral ou parques.')
  const park = kind === 'parques',
    special = park ? json('content/editions/perfis.json', {}) : {}
  const data = issue(kind, featured).map((d) => {
      const s = special[d.id]
      return s ? { ...d, title: s.title, story: s.story, tip: s.tip, note: s.note } : d
    }),
    conf = ed(kind),
    out = resolve('.cache/web/guias', issuePath(kind, featured)),
    folder = resolve('.cache/books/', kind)
  mkdirSync(folder, { recursive: true })
  const runId = featured ? 'perfil-' + featured : 'index'
  const meta = folder + '/' + runId + '.manifest.json'
  mkdirSync(resolve(out, '..'), { recursive: true })
  const css = readFileSync('apps/magazine/edition.css', 'utf8')
  const printData = data.map(
    ({
      id,
      category,
      name,
      city,
      address,
      story,
      tip,
      note,
      title,
      photos,
      tags,
      video,
      coordinates,
    }) => ({
      id,
      coordinates,
      category,
      name,
      city,
      address,
      story,
      tip,
      note,
      title,
      photos,
      tags,
      video,
    }),
  )
  const signature = sha(
    JSON.stringify([
      featured,
      printData,
      readFileSync('packages/schemas/routes.ts', 'utf8'),
      conf,
      process.env.PRINT_ENGINE || 'vivliostyle',
      css,
      readFileSync('apps/magazine/build.ts', 'utf8'),
      readFileSync('packages/media/direction.ts', 'utf8'),
      logo,
    ]),
  )
  if (
    json(meta, {}).signature === signature &&
    existsSync(out + '.pdf') &&
    existsSync(out + '.webp') &&
    sha(readFileSync(out + '.pdf')) === json(meta).digest
  )
    return json(meta)
  for (const font of ['jakarta', 'serif', 'display', 'italic']) {
    const filename = font + '.woff2'
    const original = '.cache/web/fonts/' + filename
    const target = folder + '/' + filename
    if (!existsSync(target) || !readFileSync(original).equals(readFileSync(target)))
      copyFileSync(original, target)
  }
  const cover = featured
    ? data[0]
    : data.find((x) => x.id === (park ? 'multiparque' : 'agua-show-park') && x.photos.length) ||
      data.find((x) => x.photos.length) ||
      data[0]
  const coverPhoto = portrait(cover, park)
  const fileName = (p: Photo) => p.hash + (p === coverPhoto ? '-srgb3.jpg' : '-inner4.jpg')
  async function printImage(p: Photo) {
    const f = folder + '/' + fileName(p)
    if (!existsSync(f))
      await sharp(await source(p))
        .rotate()
        .toColourspace('srgb')
        .resize({
          width: p === coverPhoto ? 1920 : 1080,
          height: p === coverPhoto ? 1920 : 1200,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .jpeg({
          quality: p === coverPhoto ? 89 : 84,
          mozjpeg: true,
          chromaSubsampling: p === coverPhoto ? '4:4:4' : '4:2:0',
        })
        .toFile(f)
  }
  for (const d of data) for (const p of d.photos.slice(0, 3)) await printImage(p)
  const image = (p?: Photo, cls = '') =>
    p
      ? `<img alt="${escape(p.alt)}" class="${cls}" style="object-position:${position(p)}" src="${fileName(p)}"/>`
      : ''
  const pages: string[] = []
  function add(cls: string, id: string, html: string, nav = true) {
    const bot =
      '<div class="bottom"><a href="#indice">' +
      icon('LayoutList') +
      ' Sumário</a><a href="#roteiros">' +
      icon('Map') +
      ' Regiões</a><span>VERÃO SC &nbsp; / &nbsp; ' +
      pad(pages.length + 1) +
      '</span></div>'
    pages.push(
      '<section class="page ' + cls + '" id="' + id + '">' + html + (nav ? bot : '') + '</section>',
    )
  }
  const top = (s: string, inverted = false) =>
    '<div class="topline"><b>' +
    (inverted ? reverse : logo) +
    '</b><span class="eyebrow">' +
    s +
    '</span></div>'
  if (coverPhoto) await printImage(coverPhoto)
  const title =
    (park ? 'Parques aquáticos' : 'Verão em família') + (featured ? ' · ' + escape(cover.name) : '')
  const coverName = coverPhoto ? escape(trim(cover)) : 'Verão SC'
  const heading = featured
    ? escape(trim(cover)).replace(' · ', '<br><i>· ') + (cover.name.includes(' · ') ? '</i>' : '')
    : park
      ? 'Parques<br><i>aquáticos</i>'
      : 'Férias<br><i>em família</i>'
  const strap = park ? 'Especial parques aquáticos' : 'Guia de férias em família'
  const issueLine = data.length + (park ? ' parques' : ' passeios') + ' em Santa Catarina'
  const city = escape(cover.city)
  const surf = `<svg class="surf" preserveAspectRatio="none" viewBox="0 0 360 48" width="360" height="48" aria-hidden="true">
    <path d="M0 13C92 68 222-26 360 19V48H0Z" fill="#03bbb9"/>
    <path d="M0 26C125 56 248-42 360 26V49H0Z" fill="#1bd9ce"/>
    <path d="M0 37C150 67 235-22 360 27V49H0Z" fill="#008dba"/>
    <path d="M0 13C111 64 260-44 360 22M0 20C94 68 257-30 360 26" fill="none" stroke="#ffffff" stroke-width="1.1"/>
  </svg>`
  add(
    'cover' +
      (featured ? ' custom' : '') +
      (coverPhoto &&
      [
        '068dad',
        'ebfcf3',
        'd476df',
        '21db6c',
        '797234',
        '60bf62',
        'a8fd1f',
        'ce36a2',
        '5e06d3',
        '9163a8',
        '027e99',
        'd655d1',
        '25be76',
      ].includes(coverPhoto.hash.slice(0, 6))
        ? ' people'
        : ''),
    'capa',
    image(coverPhoto, 'full') +
      `<div class="sky"></div>
    <div class="mast"><div class="issue"><span>${strap}</span><span>Nº ${pad(conf.number)} &nbsp;/&nbsp; ${conf.date.slice(0, 4)}</span></div>
    <div class="wordmark">${reverse}</div></div>
    <div class="call"><div class="byline">${featured ? icon('MapPin') + city + ' · SC' : issueLine}</div>
    <h1>${heading}</h1>
    <p>${featured ? issueLine : coverPhoto ? 'Na capa &nbsp; / &nbsp; ' + coverName + ' · ' + city : strap}</p>
    <div class="jump"><a href="#${cover.id}">${featured ? 'Conhecer o destino' : 'Ler a matéria'} ${icon('ArrowUpRight')}</a>
    <a href="#indice">${icon('LayoutList')} Sumário</a></div></div>${surf}`,
    false,
  )
  const tocPages = Math.ceil(data.length / 6)
  const start = 2 + tocPages + (park ? 1 : 0)
  const boundary = (n: number) => Math.ceil((n * data.length) / tocPages)
  for (let n = 0; n < tocPages; n++) {
    add(
      'toc',
      n ? 'indice' + n : 'indice',
      top('Edição ' + pad(conf.number) + ' · ' + conf.date.slice(0, 4)) +
        '<span class="eyebrow">Sumário &nbsp; / &nbsp; ' +
        (n + 1) +
        ' de ' +
        tocPages +
        '</span><h1>' +
        (n ? 'Mais passeios' : 'Por onde ir?') +
        '</h1>' +
        data
          .slice(boundary(n), boundary(n + 1))
          .map(
            (d, j) =>
              '<a class="item" href="#' +
              d.id +
              '">' +
              image(d.photos[0]) +
              '<div>' +
              escape(trim(d)) +
              '<small>' +
              escape(d.city) +
              '</small></div><b>' +
              pad(start + (boundary(n) + j) * 2) +
              '</b></a>',
          )
          .join('') +
        '<p>Toque no destino ou veja as opções por região no rodapé.</p><div class="nextline"><a class="button" href="#' +
        (n + 1 < tocPages ? 'indice' + (n + 1) : 'roteiros') +
        '">' +
        (n + 1 < tocPages ? 'Continuar o sumário' : 'Explorar por região') +
        ' ' +
        icon('ArrowRight') +
        '</a></div>',
    )
  }
  const groups = routes(data)
  if (park) {
    add(
      'atlas water',
      'roteiros',
      top('Parques por região') +
        '<div class="body"><h2>Perto de onde?</h2>' +
        groups
          .map(
            (g) =>
              '<h3>' +
              escape(g.name) +
              '</h3>' +
              g.places
                .map(
                  (d) =>
                    '<a class="way" href="#' +
                    d.id +
                    '"><strong>' +
                    escape(trim(d)) +
                    '</strong><small>' +
                    escape(d.city) +
                    '</small>' +
                    icon('ChevronRight') +
                    '</a>',
                )
                .join(''),
          )
          .join('') +
        '</div><div class="nextline"><a href="#perfis" class="button">Escolher pelo perfil ' +
        icon('ArrowRight') +
        '</a></div>',
    )
  } else {
    const stops = groups.flatMap((g) =>
      Array.from({ length: Math.ceil(g.places.length / 7) }, (_, n) => ({
        ...g,
        batch: g.places.slice(n * 7, n * 7 + 7),
        anchor: 'base-' + g.id + (n ? '-' + n : ''),
      })),
    )
    add(
      'atlas overview',
      'roteiros',
      top('Roteiros da edição') +
        '<div class="body"><h2>Qual é a sua base?</h2><p>Escolha sua base e toque na foto para ver os passeios da região.</p>' +
        groups
          .map((g) => {
            const h = g.places.find((d) => d.id === g.hero) || g.places[0]
            return (
              '<a href="#base-' +
              g.id +
              '" class="area">' +
              image(h.photos[0]) +
              '<div><strong>' +
              escape(g.name) +
              '</strong><small>' +
              g.places.length +
              ' ' +
              (g.places.length === 1 ? 'passeio' : 'passeios') +
              '</small></div>' +
              icon('ChevronRight') +
              '</a>'
            )
          })
          .join('') +
        '</div><div class="nextline"><a class="button" href="#' +
        data[0].id +
        '">Começar pelas matérias ' +
        icon('ArrowRight') +
        '</a></div>',
    )
    for (const [i, g] of stops.entries()) {
      const h = g.places.find((d) => d.id === g.hero) || g.places[0]
      const more = stops[i + 1]
      add(
        'atlas base',
        g.anchor,
        top('Roteiro ' + pad(i + 1) + ' / ' + pad(stops.length)) +
          '<div class="body"><div class="panorama" style="height:' +
          (g.batch.length > 5 ? 84 : g.batch.length > 3 ? 145 : 212) +
          'px">' +
          image(h.photos[0]) +
          '<span>' +
          escape(trim(h)) +
          '</span></div>' +
          '<h2>' +
          escape(g.name) +
          '</h2><p>' +
          escape(g.plan) +
          '</p>' +
          g.batch
            .map(
              (d) =>
                '<a class="way" href="#' +
                d.id +
                '"><strong>' +
                escape(trim(d)) +
                '</strong><small>' +
                escape(d.city) +
                '</small>' +
                icon('ChevronRight') +
                '</a>',
            )
            .join('') +
          '</div><div class="nextline"><a class="button" href="#' +
          (more?.anchor || data[0].id) +
          '">' +
          (more ? 'Próximo roteiro' : 'Ler as matérias') +
          icon('ArrowRight') +
          '</a><a class="button light" href="' +
          host +
          '/roteiros/#' +
          g.id +
          '">No site ' +
          icon('ArrowUpRight') +
          '</a></div>',
      )
    }
  }
  if (park)
    add(
      'profiles',
      'perfis',
      top('Especial de parques') +
        '<h2>Qual é o ritmo<br>da sua turma?</h2>' +
        columns
          .map(([tag, title, body, ...preferred]) => {
            const order = (id: string) => preferred.indexOf(id) + 1 || 100
            const group = data
              .filter((x) => x.tags.includes(tag))
              .sort((a, b) => order(a.id) - order(b.id))
              .slice(0, 2)
            return group.length
              ? '<div class="profile"><strong>' +
                  title +
                  '</strong><p>' +
                  group.map((x) => '<a href="#' + x.id + '">' + escape(trim(x)) + '</a>').join(' ou ') +
                  '. ' +
                  body +
                  '</p></div>'
              : ''
          })
          .join(''),
    )
  for (const [i, d] of data.entries()) {
    const place = escape(trim(d)),
      main = park ? d.photos[1] || d.photos[0] : d.photos[0]
    const first = d.story
    const head = d.title
    const uri = host + link(d)
    add(
      'intro',
      d.id,
      '<div class="bleed">' +
        image(main, 'full') +
        '<span class="pill">' +
        pad(i + 1) +
        ' / ' +
        escape(d.city) +
        '</span>' +
        (main
          ? '<span class="credit">Foto · ' + escape(main.credit) + '</span>'
          : '<strong class="plain">' + place + '</strong>') +
        '</div><div class="body"><div class="eyebrow">' +
        escape(categories[d.category][0]) +
        ' · SC</div><h2>' +
        place +
        '</h2><p>' +
        escape(first) +
        '</p></div><div class="nextline"><a class="button" href="#pratico-' +
        d.id +
        '">Guia prático ' +
        icon('ArrowRight') +
        '</a>' +
        (d.video
          ? '<a class="button light" href="https://www.youtube.com/watch?v=' +
            d.video +
            '">' +
            icon('Play') +
            ' Vídeo</a>'
          : '') +
        '</div>',
    )
    add(
      'practical',
      'pratico-' + d.id,
      top('Guia prático &nbsp; / &nbsp; ' + pad(i + 1)) +
        '<div class="duo">' +
        image(d.photos[park ? 0 : 1]) +
        image(d.photos[2]) +
        '</div><div class="body"><div class="eyebrow">' +
        place +
        ' · ' +
        escape(d.city) +
        '</div><h2>' +
        escape(head) +
        '</h2><p>' +
        escape(d.tip) +
        '</p><div class="note"><strong>Planeje a visita</strong><p>' +
        escape(d.note) +
        '</p></div></div><div class="nextline"><a class="button" href="' +
        uri +
        '#planejar">Preços e horários ' +
        icon('ArrowUpRight') +
        '</a><a class="button light" href="' +
        escape(gps(d)) +
        '">' +
        icon('Navigation') +
        ' Rota</a></div>',
    )
  }
  add(
    'end',
    'fim',
    top('Estúdio Evydência', true) +
      '<h2>Desde 2012, registrando histórias reais.</h2><p>Somos Anderson e Elaine, fotógrafos e pais de dois filhos. Há mais de uma década, recebemos centenas de famílias por ano em nosso estúdio em Tijucas.</p><p>Para criar este guia, pesquisamos os canais oficiais de cada destino. Veja as fontes e os detalhes de cada passeio no site.</p><a class="button" href="' +
      host +
      '/">Explorar no celular ' +
      icon('ArrowUpRight') +
      '</a><a class="button" href="' +
      host +
      '/guias/' +
      issuePath(
        park ? 'geral' : 'parques',
        featured && (park || cover.category === 'parques-aquaticos') ? featured : undefined,
      ) +
      '.pdf">Baixar ' +
      (park ? 'o guia geral' : 'o especial de parques') +
      ' ' +
      icon('Download') +
      '</a><p class="small">Capa · ' +
      coverName +
      '<br>Pesquisa editorial · ' +
      conf.date.split('-').reverse().join('/') +
      '<br>veraosc.com.br</p>',
  )
  const html =
    '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Verão SC · ' +
    title +
    '</title><style>@font-face{font-family:Jakarta;src:url(jakarta.woff2);font-weight:200 800}@font-face{font-family:Serif;src:url(serif.woff2)}@font-face{font-family:Display;src:url(display.woff2);font-weight:200 800}@font-face{font-family:Swash;src:url(italic.woff2);font-style:italic}' +
    css +
    '</style><body class="' +
    (park ? 'park' : 'general') +
    '">' +
    pages.join('') +
    '</body></html>'
  if (/R\$|\b\d{1,2}h\d*\b|\b\d{1,2}:\d\d\b/i.test(html.replace(/<[^>]*>/g, '')))
    throw Error('Valor ou horário no PDF')
  const file = folder + '/' + runId + '.html'
  put(file, html)
  let pageCount = pages.length
  const browser = shared || (await chromium.launch(browserOptions()))
  const page = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2 })
  try {
    await page.goto(pathToFileURL(file).href)
    await page.evaluate(() => document.fonts.ready)
    const conflicts = await page.evaluate(() => {
      const bad: string[] = []
      const headline = document.querySelector<HTMLElement>('.call h1')!
      const deck = document.querySelector<HTMLElement>('.call p')!
      let font = parseFloat(getComputedStyle(headline).fontSize)
      while (
        (headline.scrollWidth > headline.clientWidth + 1 || headline.offsetHeight > 117) &&
        font > 30
      )
        headline.style.fontSize = --font + 'px'
      if (
        headline.scrollWidth > headline.clientWidth + 2 ||
        deck.getBoundingClientRect().bottom > 547 ||
        headline.getBoundingClientRect().top < 340
      )
        bad.push('texto da capa')
      // Redistribuir textos por altura medida e atualizar os destinos do sumário.
      for (const original of document.querySelectorAll<HTMLElement>('.intro,.practical')) {
        let sheet = original,
          pass = 0
        while (pass < 30) {
          const area = sheet.querySelector<HTMLElement>('.body')!
          const actions = sheet.querySelector<HTMLElement>('.nextline')!
          if (!(area.getBoundingClientRect().bottom + 8 > actions.getBoundingClientRect().top)) break
          const paragraphs = Array.from(area.querySelectorAll('p'))
          const overflow: HTMLElement[] = []
          for (const p of paragraphs.reverse()) {
            if (!(area.getBoundingClientRect().bottom + 8 > actions.getBoundingClientRect().top)) break
            const parent = p.closest<HTMLElement>('.note') || p
            if (parent !== p) {
              parent.remove()
              overflow.unshift(parent)
              continue
            }
            const words = (p.textContent || '').split(' ')
            const removed: string[] = []
            while (
              words.length > 0 &&
              area.getBoundingClientRect().bottom + 8 > actions.getBoundingClientRect().top
            ) {
              removed.unshift(words.pop()!)
              p.textContent = words.join(' ')
            }
            if (removed.length) {
              const next = p.cloneNode(false) as HTMLElement
              next.textContent = removed.join(' ')
              overflow.unshift(next)
            }
          }
          if (
            area.getBoundingClientRect().bottom + 8 > actions.getBoundingClientRect().top ||
            !overflow.length
          ) {
            bad.push(original.id + ' sem espaço para o título')
            break
          }
          const extra = sheet.cloneNode(true) as HTMLElement
          extra.id = original.id + '-mais-' + ++pass
          extra.querySelector('.bleed,.duo')?.remove()
          extra.classList.remove('intro')
          extra.classList.add('practical')
          const body = extra.querySelector<HTMLElement>('.body')!
          const head = body.querySelector('h2')!
          body.replaceChildren(head, ...overflow)
          head.textContent = original.querySelector('h2')!.textContent
          const more = document.createElement('a')
          more.className = 'button'
          more.href = '#' + extra.id
          more.textContent = 'Continuar a leitura →'
          actions.replaceChildren(more)
          sheet.after(extra)
          sheet = extra
        }
      }
      const sheets = Array.from(document.querySelectorAll<HTMLElement>('.page'))
      for (const [n, sheet] of sheets.entries()) {
        const folio = sheet.querySelector('.bottom span')
        if (folio) folio.textContent = 'VERÃO SC   /   ' + String(n + 1).padStart(2, '0')
      }
      for (const a of document.querySelectorAll<HTMLAnchorElement>('a.item')) {
        const go = sheets.findIndex((s) => s.id === a.hash.slice(1))
        if (go < 0) bad.push(a.href)
        else a.querySelector('b')!.innerText = String(go + 1).padStart(2, '0')
      }
      for (const sheet of document.querySelectorAll<HTMLElement>('.page')) {
        const block = sheet.querySelector<HTMLElement>('.body')
        const max = sheet.querySelector<HTMLElement>('.nextline,.bottom')
        if (block && max && block.getBoundingClientRect().bottom + 6 > max.getBoundingClientRect().top)
          sheet.classList.add('sizesmall')
        const el = block || sheet.querySelector<HTMLElement>('.profile:last-of-type,.small,.toc p')
        if (el && max && el.getBoundingClientRect().bottom + 4 > max.getBoundingClientRect().top)
          bad.push(sheet.id)
        if (sheet.scrollWidth > 361 || sheet.scrollHeight > 641) bad.push(sheet.id + ' overflow')
      }
      return bad
    })
    if (conflicts.length) throw Error('Revisar diagramação ' + conflicts)
    await sharp(await page.screenshot())
      .webp({ quality: 85 })
      .toFile(out + '.webp')
    pageCount = await page.locator('.page').count()
    put(file, await page.content())
    if (!featured && process.env.PRINT_ENGINE !== 'chromium') {
      const executable =
        process.env.CHROME_PATH ||
        (existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')
          ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
          : chromium.executablePath())
      const bin = resolve('node_modules/@vivliostyle/cli/dist/cli.js')
      execFileSync(
        process.execPath,
        [bin, 'build', file, '-o', out + '.pdf', '--executable-browser', executable],
        { stdio: 'inherit' },
      )
    } else
      await page.pdf({
        path: out + '.pdf',
        preferCSSPageSize: true,
        printBackground: true,
        tagged: true,
        outline: true,
      })
  } finally {
    await page.close()
    if (!shared) await browser.close()
  }
  const manifest = {
    signature,
    kind,
    pages: pageCount,
    digest: sha(readFileSync(out + '.pdf')),
    bytes: readFileSync(out + '.pdf').length,
  }
  put(meta, manifest)
  return manifest
}
