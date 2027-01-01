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
import { coverFor, photographs, wave, underline, rays, batches, waterIndex } from './art.ts'
import { position } from '../../packages/media/direction.ts'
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
      d = { ...d, photos: photographs(d, park) }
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
      details,
      quick,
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
      // Só estes dois tópicos participam do miolo. Os demais são exclusivos do site.
      details: details && details.length >= 4 && photos.length >= 5 ? details.slice(0, 2) : [],
      quick,
      tags,
      video,
    }),
  )
  const engine = !featured && process.env.PRINT_ENGINE === 'vivliostyle' ? 'vivliostyle' : 'chromium'
  const signature = sha(
    JSON.stringify([
      featured,
      printData,
      readFileSync('packages/schemas/routes.ts', 'utf8'),
      conf,
      engine,
      css,
      readFileSync('apps/magazine/build.ts', 'utf8'),
      readFileSync('apps/magazine/art.ts', 'utf8'),
      readFileSync('packages/schemas/catalog.ts', 'utf8'),
      ...['jakarta', 'serif', 'display', 'italic'].map((n) =>
        sha(readFileSync('.cache/web/fonts/' + n + '.woff2')),
      ),
      readFileSync('packages/media/direction.ts', 'utf8'),
      logo,
    ]),
  )
  if (
    json(meta, {}).signature === signature &&
    existsSync(out + '.pdf') &&
    existsSync(out + '.webp') &&
    sha(readFileSync(out + '.webp')) === json(meta).preview &&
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
  const coverPhoto = coverFor(cover, park, !!featured)
  const heroes = new Set(
    data.map((d) => (d.photos[0] === coverPhoto && d.photos[3] ? d.photos[3] : d.photos[0])),
  )
  const fileName = (p: Photo) =>
    p.hash + (p === coverPhoto ? '-srgb3.jpg' : heroes.has(p) ? '-inner5.jpg' : '-detail5.jpg')
  async function printImage(p: Photo) {
    const f = folder + '/' + fileName(p)
    if (!existsSync(f))
      await sharp(await source(p))
        .rotate()
        .toColourspace('srgb')
        .resize({
          width: p === coverPhoto ? 1920 : heroes.has(p) ? 1000 : 640,
          height: p === coverPhoto ? 1920 : heroes.has(p) ? 1100 : 720,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .jpeg({
          quality: p === coverPhoto ? 89 : heroes.has(p) ? 84 : 81,
          mozjpeg: true,
          chromaSubsampling: p === coverPhoto ? '4:4:4' : '4:2:0',
        })
        .toFile(f)
  }
  for (const d of data) for (const p of d.photos.slice(0, 3)) await printImage(p)
  const image = (p?: Photo, cls = '') =>
    p
      ? `<img alt="${escape(p.alt)}" class="${cls}" style="object-position:${p.hash.startsWith('027e99') ? '50% 65%' : p.hash.startsWith('16f497') ? '50% 0%' : position(p)}" src="${fileName(p)}"/>`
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
  const coverName = escape(trim(cover))
  const framed =
    coverPhoto &&
    [
      '576ac8',
      '510119',
      'bfd584',
      '1a7f4d',
      '068dad',
      '9163a8',
      '797234',
      '4114b9',
      'ebfcf3',
      '16f497',
      '3aacd9',
      '9257d3',
      '60bf62',
    ].includes(coverPhoto.hash.slice(0, 6))
  const city = escape(cover.city)
  const stamp = park ? 'parques' : 'passeios'
  const strap = park ? 'Especial parques aquáticos' : 'Guia de férias em família'
  const titleParts = coverName.split(' · ')
  const heading = featured
    ? titleParts.length > 1
      ? titleParts[0] + '<br><i>· ' + titleParts.slice(1).join(' · ') + '</i>'
      : coverName
    : park
      ? 'Parques<br><i>aquáticos</i>'
      : 'Férias<br><i>em família</i>'
  const caption = featured ? escape(cover.title) : coverPhoto ? coverName + ' · ' + city : strap
  const paper = park ? '#003654' : '#fffdf6'
  add(
    'cover' + (featured ? ' custom' : ''),
    'capa',
    `<div class="cover-shot${framed ? ' framed' : ''}">${image(coverPhoto, 'full')}<div class="sky"></div>${wave(paper)}</div>
    <div class="mast"><div class="issue"><span>${strap}</span><span>Nº ${pad(conf.number)}  /  ${conf.date.slice(0, 4)}</span></div>
    <div class="wordmark">${reverse}</div></div>
    <a class="stamp" href="#indice">${rays}<b>${data.length}</b><span>${stamp}</span></a>
    <div class="call"><div class="byline">${featured ? icon('MapPin') + city + ' · SC' : 'Santa Catarina'}</div>
    <div class="headline"><h1>${heading}</h1>${underline}</div>
    <p>${featured ? '' : '<b>Na capa</b> '}${caption}</p>
    <div class="jump"><a href="#${cover.id}">${featured ? 'Ver o destino' : 'Ler a matéria'} ${icon('ArrowUpRight')}</a>
    <a href="#indice">${icon('LayoutList')} Sumário</a></div></div>`,
    false,
  )
  const tocPages = Math.ceil(data.length / 6)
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
        (n ? 'Mais <i>passeios</i>' : 'Por onde <i>ir?</i>') +
        '</h1>' +
        data
          .slice(boundary(n), boundary(n + 1))
          .map(
            (d) =>
              '<a class="item" href="#' +
              d.id +
              '">' +
              image(d.photos[0]) +
              '<div>' +
              escape(trim(d)) +
              '<small>' +
              escape(d.city) +
              '</small></div><b>' +
              '00' +
              '</b></a>',
          )
          .join('') +
        '<p>Toque na foto ou no nome para abrir a matéria.</p><div class="nextline"><a class="button" href="#' +
        (n + 1 < tocPages ? 'indice' + (n + 1) : 'roteiros') +
        '">' +
        (n + 1 < tocPages ? 'Continuar o sumário' : 'Explorar por região') +
        ' ' +
        icon('ArrowRight') +
        '</a></div>',
    )
  }
  const groups = routes(data)
  if (groups.flatMap((g) => g.places).length !== data.length)
    throw Error('Confira os municípios em packages/schemas/routes.ts')
  if (park) {
    const maps = waterIndex(groups)
    for (const [n, part] of maps.entries())
      add(
        'atlas water',
        n ? 'roteiros' + n : 'roteiros',
        top('Parques por região' + (maps.length > 1 ? ' · ' + (n + 1) + '/' + maps.length : '')) +
          '<div class="body"><div class="panorama">' +
          image(part[0].places[0].photos[0]) +
          '<span>' +
          escape(trim(part[0].places[0])) +
          '</span></div><h2>Perto de <i>onde?</i></h2>' +
          part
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
          '</div><div class="nextline"><a href="#' +
          (maps[n + 1] ? 'roteiros' + (n + 1) : 'perfis') +
          '" class="button">' +
          (maps[n + 1] ? 'Mais regiões' : 'Escolher pelo perfil') +
          ' ' +
          icon('ArrowRight') +
          '</a></div>',
      )
  } else {
    const stops = groups.flatMap((g) =>
      batches(g.places, 5).map((batch, n) => ({
        ...g,
        batch,
        part: n,
        anchor: 'base-' + g.id + (n ? '-' + n : ''),
      })),
    )
    add(
      'atlas overview',
      'roteiros',
      top('Roteiros da edição') +
        '<div class="body"><h2>Onde você vai <i>ficar?</i></h2><p>Toque numa região para montar seu roteiro.</p>' +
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
      const h = g.batch.find((d) => d.id === g.hero) || g.batch[0]
      const more = stops[i + 1]
      add(
        'atlas base',
        g.anchor,
        top('Roteiro ' + pad(i + 1) + ' / ' + pad(stops.length)) +
          '<div class="body"><div class="panorama" style="height:' +
          (g.batch.length === 5 ? 136 : g.batch.length === 4 ? 175 : 213) +
          'px">' +
          image(h.photos[0]) +
          '<span>' +
          escape(trim(h)) +
          '</span></div>' +
          '<h2>' +
          escape(g.name) +
          '</h2><p>' +
          escape(g.part ? trim(h) + ' · ' + h.tip : g.plan) +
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
          (more?.id === g.id ? 'Mais na região' : more ? 'Próximo roteiro' : 'Ler as matérias') +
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
        '<h2>Qual é o ritmo<br><i>da sua turma?</i></h2>' +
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
      main = d.photos[0] === coverPhoto && d.photos[3] ? d.photos[3] : d.photos[0]
    if (main) await printImage(main)
    const first = d.story
    const quick = d.quick
      ?.map(
        (line, n) =>
          '<div class="step"><b>' +
          pad(n + 1) +
          '</b><div><strong>' +
          ['Para brincar', 'Para desacelerar', 'Antes de sair'][n] +
          '</strong><p>' +
          escape(line) +
          '</p></div></div>',
      )
      .join('')
    const head = d.title
    const uri = host + link(d)
    add(
      quick ? 'intro field' : 'intro',
      d.id,
      '<div class="bleed">' +
        image(main, 'full') +
        wave('#fff') +
        '<span class="pill">' +
        pad(i + 1) +
        ' / ' +
        escape(d.city) +
        '</span>' +
        (main
          ? '<span class="credit">Foto · ' + escape(main.credit) + '</span>'
          : '<strong class="plain">' + place + '</strong>') +
        '</div><div class="body"><div class="eyebrow">' +
        icon(park ? 'Waves' : 'Compass') +
        escape(categories[d.category][0]) +
        ' · SC</div><h2>' +
        place +
        '</h2>' +
        (quick || '<p>' + escape(first) + '</p>') +
        '</div><div class="nextline"><a class="button" href="#pratico-' +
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
        image(d.photos[1]) +
        image(d.photos[2]) +
        '</div><div class="body"><div class="eyebrow">' +
        place +
        ' · ' +
        escape(d.city) +
        '</div><h2>' +
        escape(head) +
        '</h2><p>' +
        escape(d.tip) +
        '</p><div class="note"><strong>' +
        icon('Sun') +
        ' Antes de ir</strong><p>' +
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
    if (d.details && d.details.length >= 4 && d.photos.length >= 5) {
      const [first, second] = d.details
      const photos = d.photos.slice(4, 6)
      for (const photo of photos) await printImage(photo)
      const more =
        second.video || second.clip
          ? '<a class="button light" href="' +
            (second.clip ? uri + '#dica-2' : 'https://www.youtube.com/watch?v=' + second.video) +
            '">' +
            icon('Play') +
            ' Vídeo</a>'
          : ''
      add(
        'practical family',
        'familia-' + d.id,
        top('Em família &nbsp; / &nbsp; ' + pad(i + 1)) +
          '<div class="duo">' +
          photos.map((p) => image(p)).join('') +
          '</div><div class="body"><div class="eyebrow">' +
          place +
          ' · ' +
          escape(d.city) +
          '</div><h2>' +
          escape(first.title) +
          '</h2><p>' +
          escape(first.body) +
          '</p><div class="note"><strong>' +
          icon('Sun') +
          escape(second.title) +
          '</strong><p>' +
          escape(second.body) +
          '</p></div></div><div class="nextline"><a class="button" href="' +
          uri +
          '#familia">Mais dicas no guia ' +
          icon('ArrowUpRight') +
          '</a>' +
          more +
          '</div>',
      )
    }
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
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(Array.from(document.images, (img) => img.decode()))
    })
    const conflicts = await page.evaluate(() => {
      const bad: string[] = []
      for (const heading of document.querySelectorAll<HTMLElement>('h1,h2,h3')) {
        const title = heading.innerText.replace(/\s+/g, ' ').trim()
        if (title) heading.setAttribute('aria-label', title)
      }
      for (const h of document.querySelectorAll('h1,h2,h3')) {
        if (h.matches('.toc h1')) h.setAttribute('aria-level', '2')
        if (h.matches('.base h2,.practical h2')) h.setAttribute('aria-level', '3')
        // Preservar o espaço entre palavras quando o Chromium cria marcadores em títulos com quebra.
        for (const br of h.querySelectorAll('br')) br.before('\u00a0')
        const walker = document.createTreeWalker(h, NodeFilter.SHOW_TEXT)
        const nodes = []
        while (walker.nextNode()) nodes.push(walker.currentNode)
        for (const t of nodes) {
          const words = (t.textContent || '').split(' ')
          if (words.length < 2) continue
          const fragment = document.createDocumentFragment()
          for (const [j, word] of words.entries()) {
            if (j) fragment.append('\u00a0', document.createElement('wbr'))
            fragment.append(word)
          }
          t.parentNode?.replaceChild(fragment, t)
        }
        h.normalize()
      }
      const headline = document.querySelector<HTMLElement>('.call h1')!
      const mast = document.querySelector<HTMLElement>('.byline')!
      const stamp = document.querySelector<HTMLElement>('.stamp')!
      if (
        mast.scrollWidth > mast.clientWidth ||
        mast.getBoundingClientRect().top < stamp.getBoundingClientRect().bottom
      ) {
        const text = new Range()
        text.selectNodeContents(mast)
        if (text.getBoundingClientRect().right > stamp.getBoundingClientRect().left - 2)
          stamp.style.top = '298px'
      }
      const deck = document.querySelector<HTMLElement>('.call p')!
      let font = parseFloat(getComputedStyle(headline).fontSize)
      while (
        (headline.scrollWidth > headline.clientWidth + 1 || headline.offsetHeight > 111) &&
        font > 29
      )
        headline.style.fontSize = --font + 'px'
      const jump = document.querySelector('.jump')!
      if (
        headline.scrollWidth > headline.clientWidth + 1 ||
        deck.getBoundingClientRect().bottom > jump.getBoundingClientRect().top - 3 ||
        headline.offsetHeight > 112
      )
        bad.push('texto da capa')
      // Redistribuir textos por altura medida e atualizar os destinos do sumário.
      for (const original of document.querySelectorAll<HTMLElement>('.intro,.practical')) {
        const img = original.querySelector<HTMLElement>('.bleed,.duo')!
        const gap =
          original.querySelector('.body')!.getBoundingClientRect().bottom +
          12 -
          original.querySelector('.nextline')!.getBoundingClientRect().top
        if (gap > 0 && img.offsetHeight)
          img.style.height =
            Math.max(img.classList.contains('bleed') ? 200 : 88, img.offsetHeight - Math.ceil(gap)) +
            'px'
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
      for (const sheet of document.querySelectorAll<HTMLElement>('.water,.base')) {
        const panorama = sheet.querySelector<HTMLElement>('.panorama')!
        const room =
          sheet.querySelector('.nextline')!.getBoundingClientRect().top -
          sheet.querySelector('.body')!.getBoundingClientRect().bottom
        const height = Math.min(232, panorama.offsetHeight + Math.floor(room) - 15)
        if (height < 55) panorama.remove()
        else panorama.style.height = height + 'px'
      }
      const sheets = Array.from(document.querySelectorAll<HTMLElement>('.page'))
      for (const [n, sheet] of sheets.entries()) {
        const folio = sheet.querySelector('.bottom span')
        if (!folio) continue
        const pageNumber = String(n + 1).padStart(2, '0')
        folio.textContent = 'VERÃO SC   /   ' + pageNumber
        if (sheet.classList.contains('practical') && sheets[n + 1]) {
          const forward = document.createElement('a')
          forward.setAttribute('href', '#' + sheets[n + 1].id)
          forward.textContent =
            (sheets[n + 1].id === 'fim'
              ? 'Créditos'
              : sheets[n + 1].classList.contains('intro')
                ? 'Próximo'
                : 'Continuar') + ' →'
          folio.before(forward)
          folio.textContent = pageNumber
        }
      }
      for (const a of document.querySelectorAll<HTMLAnchorElement>('a.item')) {
        const go = sheets.findIndex((s) => s.id === a.hash.slice(1))
        if (go < 0) bad.push(a.href)
        else {
          a.querySelector('b')!.innerText = String(go + 1).padStart(2, '0')
          const toc = a.closest('.page')!.id
          for (
            let i = go;
            i < sheets.length && (i === go || sheets[i].classList.contains('practical'));
            i++
          )
            sheets[i].querySelector('.bottom a')?.setAttribute('href', '#' + toc)
        }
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
      for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'))
        if (!document.getElementById(a.hash.slice(1))) bad.push('link ' + a.hash)
      return bad
    })
    if (conflicts.length) throw Error('Revisar diagramação ' + conflicts)
    await sharp(await page.screenshot())
      .resize({ width: 360 })
      .webp({ quality: 80 })
      .toFile(out + '.webp')
    pageCount = await page.locator('.page').count()
    put(file, await page.content())
    if (engine === 'vivliostyle') {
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
    preview: sha(readFileSync(out + '.webp')),
    digest: sha(readFileSync(out + '.pdf')),
    bytes: readFileSync(out + '.pdf').length,
  }
  put(meta, manifest)
  return manifest
}
