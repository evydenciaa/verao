import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { existsSync, readFileSync, statSync } from 'node:fs'
import sharp from 'sharp'
import { browserOptions, json, put, sha } from './io.ts'
import { rev } from '../publishing/release.ts'
import { issuePath, variants } from '../schemas/issues.ts'
import { catalog, eligible } from '../schemas/catalog.ts'
import { raw } from '../media/photos.ts'
import { coverArt } from '../../apps/magazine/covers.ts'
const esc = (v: string) =>
  v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export async function compareCovers(id: string, previous?: string, print = false) {
  const r = rev(id),
    before = previous ? rev(previous) : undefined
  const manifest = json(r.folder + '/manifest.json', {})
  if (manifest.source !== sha(JSON.stringify(catalog())))
    throw Error('Compare uma revisão do catálogo atual.')
  if (before && (!existsSync(before.files) || r.id === before.id))
    throw Error('Escolha outra revisão disponível.')
  const notes = json('apps/magazine/curadoria.json', {})
  const places = catalog().map((d) => ({
    ...d,
    photos: d.photos.filter((p) => eligible(p, 'pdf', manifest.mode !== 'public')),
  }))
  const jobs = [{ kind: 'geral', id: '' }, { kind: 'parques', id: '' }, ...variants()]
  const cards = []
  let compared = 0
  for (const job of jobs) {
    const park = job.kind === 'parques'
    const place = places.find((d) => d.id === (job.id || (park ? 'multiparque' : 'agua-show-park')))!
    const stem = '/guias/' + issuePath(job.kind, job.id || undefined)
    const [render, info] = [
      r.files + stem + '.webp',
      json(
        '.cache/books/' + job.kind + '/' + (job.id ? 'perfil-' + job.id : 'index') + '.manifest.json',
        {},
      ),
    ]
    if (
      !existsSync(render) ||
      sha(readFileSync(render)) !== info.preview ||
      sha(readFileSync(r.files + stem + '.pdf')) !== info.digest
    )
      throw Error('Prova diferente do arquivo de impressão em ' + stem)
    const art = coverArt(place, park, !!job.id)
    const photo = art.photo
    const available = photo && existsSync(raw(photo))
    const original = available ? await sharp(raw(photo)).metadata() : undefined
    const photoId = photo?.hash.slice(0, 6)
    const old =
      before && existsSync(before.files + stem + '.webp') ? '../' + before.id + '/site' + stem : ''
    if (old) compared++
    const title = job.id ? place.name : park ? 'Especial de parques' : 'Férias em família'
    const image = (src: string, label: string) =>
      `<a href="${src}.pdf"><img src="${src}.webp" alt="${label} · ${esc(title)}" loading="lazy" width="360" height="640">${label} ↗</a>`
    const src = 'site' + stem
    const size = (statSync(r.files + stem + '.pdf').size / 1e6).toFixed(1).replace('.', ',')
    cards.push(`<article data-kind="${job.kind}" data-new="${!old}"><small>${park ? 'Parques' : 'Geral'} · ${info.pages} páginas · ${size} MB</small>
  <h2>${esc(title)}</h2><div class="pair">${old ? image(old, 'Anterior') : ''}${image(src, old ? 'Atual' : before ? 'Estreia' : 'Atual')}</div>
  <p>${esc(notes[photoId || ''] || art.deck)}</p>
  <footer>${esc(place.city)} · ${art.framing === 'vista' ? 'Marca acima da foto' : 'Foto até o topo'} · ${art.x}% × ${art.y}%<br>
  ${original ? original.width + ' × ' + original.height + ' px · ' : ''}${esc(photo?.credit || place.name)}</footer></article>`)
  }
  const out = r.folder + '/auditoria-capas.html'
  put(
    out,
    `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Revisão das capas · Verão SC</title><style>
 *{box-sizing:border-box}body{margin:0;background:#eef6f7;color:#002a40;font:16px/1.5 system-ui}header{padding:30px 4vw 24px;background:#002a40;color:white}
 h1{font-size:clamp(29px,4vw,50px);letter-spacing:-.045em;margin:0}h1 i{font:italic bold 1em Georgia;color:#ffdd3b}
 nav{display:flex;gap:10px;flex-wrap:wrap;align-items:center}input,select{font:inherit;max-width:100%;padding:10px;border:0;border-radius:7px}
 main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(425px,100%),1fr));gap:24px;padding:28px 4vw}
 article{background:white;padding:20px;border-radius:12px;box-shadow:0 5px 18px #002a400a}h2{margin:5px 0 14px;line-height:1.2;letter-spacing:-.035em}
 .pair{display:flex;gap:12px;background:#e1eef1;padding:12px;justify-content:center}
 a{flex:1;max-width:50%;color:#005966;font-weight:bold;text-align:center;font-size:14px}
 img{width:100%;height:auto;display:block;margin:0 auto 9px}small{letter-spacing:.06em;color:#006273;text-transform:uppercase;font-weight:700}
 footer{font-size:14px;color:#425d68;border-top:1px solid #dde6eb;padding-top:10px}
 </style><header><h1>Verão <i>SC</i> · Revisão das capas</h1>
 <p>${jobs.length} capas${before ? ' · ' + compared + ' comparações e ' + (jobs.length - compared) + ' estreias' : ''}. Abra a foto para ler a edição correspondente.</p>
 <nav><input type="search" placeholder="Destino ou cidade" aria-label="Destino ou cidade">
 <select aria-label="Edição"><option value="">Todas as capas</option><option value="geral">Guia geral</option><option value="parques">Parques aquáticos</option>${before ? '<option value="new">Estreias</option>' : ''}</select><output aria-live="polite"></output></nav></header>
 <main>${cards.join('')}</main><script>const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'')
 function filter(){let n=0,q=norm(document.querySelector('input').value),kind=document.querySelector('select').value
 document.querySelectorAll('article').forEach(a=>{a.hidden=!norm(a.textContent).includes(q)||(kind==='new'?a.dataset.new!=='true':kind&&kind!==a.dataset.kind);if(!a.hidden)n++})
 document.querySelector('output').textContent=n+' de ${jobs.length}'}
 document.querySelector('input').oninput=document.querySelector('select').onchange=filter;filter()</script></html>`,
  )
  return { out, covers: jobs.length, compared, pdf: print ? await printComparison(out) : undefined }
}

async function printComparison(out: string) {
  const browser = await chromium.launch(browserOptions())
  try {
    const page = await browser.newPage({ viewport: { width: 432, height: 768 } })
    await page.goto(pathToFileURL(out).href)
    await page.addStyleTag({
      content: `
    @page{size:432px 768px;margin:0}
    @font-face{font-family:Jakarta;src:url(site/fonts/jakarta.woff2);font-weight:200 800}
    @font-face{font-family:Display;src:url(site/fonts/display.woff2);font-weight:200 800}
    @font-face{font-family:Swash;src:url(site/fonts/italic.woff2);font-style:italic}
    body{font:500 16px/1.45 Jakarta;background:white;-webkit-print-color-adjust:exact}
    header,article{width:432px;height:768px;position:relative;padding:24px;box-shadow:none;border-radius:0;break-after:page}
    header{background:#002940;display:flex;flex-direction:column;justify-content:center}
    header small{color:#7ce6e0;font:800 11px Jakarta;letter-spacing:.14em}
    header h1{font:800 50px/.98 Display;letter-spacing:-.045em;margin:16px 0 24px}
    header i{font:italic 49px/1 Swash;color:#ffdc45}
    header div{display:flex;justify-content:space-between}
    header img{width:49%;margin:0}
    header p{color:white;font:500 17px/1.6 Jakarta;margin:25px 0 0}
    main{display:block;padding:0}
    article:last-child{break-after:auto}
    .folio{display:flex;align-items:center;justify-content:space-between;background:#002940;color:#ffdd3b;font:800 11px Jakarta;letter-spacing:.11em;margin:-24px -24px 18px;padding:14px 24px}
    .folio b{color:white}
    article small{font:800 11px Jakarta;letter-spacing:.09em}
    h2{font:800 30px/1 Display;letter-spacing:-.04em;min-height:60px;display:flex;align-items:center;margin:4px 0 13px;text-wrap:balance}
    .pair{background:transparent;padding:0;gap:12px}
    .pair a {font:800 12px Jakarta;color:#006974;text-decoration:none;max-width:186px}
    .pair a:first-child:not(:only-child){color:#596974}
    .pair img{width:186px;height:331px;box-shadow:0 3px 7px #00294020}
    article p{font:500 16px/1.5 Jakarta; margin:21px 0 0;text-wrap:pretty}
    footer{position:absolute;bottom:21px;width:384px;line-height:1.6;font-size:13px}
    `,
    })
    // O navegador descomprime WebP ao imprimir. O JPEG evita guardar 102 mapas de bits no PDF.
    const previews = await page.evaluate(() => Array.from(document.images, (im) => im.src))
    const jpeg: string[] = []
    for (const url of previews) {
      const data = await sharp(fileURLToPath(url))
        .jpeg({ quality: 91, chromaSubsampling: '4:4:4', mozjpeg: true })
        .toBuffer()
      jpeg.push('data:image/jpeg;base64,' + data.toString('base64'))
    }
    const problems = await page.evaluate(async (images) => {
      Array.from(document.images).forEach((im, i) => {
        im.src = images[i]
      })
      const covers = Array.from(document.querySelectorAll('article'))
      const first = covers
        .slice(0, 2)
        .map((el) => el.querySelector('.pair a:last-child img')!.outerHTML)
        .join('')
      const count = covers.filter((c) => c.dataset.new === 'false').length
      document.querySelector('header')!.innerHTML =
        '<small>ESTÚDIO EVYDÊNCIA &nbsp; / &nbsp; REVISÃO INTERNA</small><h1>Verão SC<br><i>Caderno de capas</i></h1><div>' +
        first +
        '</div><p>' +
        covers.length +
        ' capas' +
        (count ? ' · ' + count + ' comparações e ' + (covers.length - count) + ' estreias' : '') +
        '.<br>Escolhas de fotografia, enquadramento e leitura no celular.</p>'
      for (const [i, card] of covers.entries()) {
        card.insertAdjacentHTML(
          'afterbegin',
          '<div class="folio"><b>VERÃO SC &nbsp; / &nbsp; CAPAS</b>' +
            String(i + 1).padStart(2, '0') +
            ' &nbsp; / &nbsp; ' +
            covers.length +
            '</div>',
        )
        for (const link of card.querySelectorAll('a')) {
          link.removeAttribute('href')
          link.lastChild!.textContent = link.lastChild!.textContent!.replace(' ↗', '')
        }
      }
      await Promise.all(
        Array.from(document.images, (im) => {
          im.loading = 'eager'
          return im.decode()
        }),
      )
      await document.fonts.ready
      return covers
        .filter(
          (c) =>
            c.querySelector('p')!.getBoundingClientRect().bottom >
            c.querySelector('footer')!.getBoundingClientRect().top - 6,
        )
        .map((c) => c.querySelector('h2')!.innerText)
    }, jpeg)
    if (problems.length) throw Error('Revisar texto de ' + problems.join(', '))
    const file = out.replace(/\.html$/, '.pdf')
    await page.pdf({
      path: file,
      preferCSSPageSize: true,
      printBackground: true,
      tagged: true,
      outline: true,
    })
    return file
  } finally {
    await browser.close()
  }
}
