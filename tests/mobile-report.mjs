// Depois de prepare --public, page-audit.mjs e profile-mobile.mjs.
// node --import tsx tests/mobile-report.mjs <revisão anterior>
import { readFileSync, existsSync } from 'node:fs'
import { load } from 'cheerio'
import assert from 'node:assert/strict'
import { rev } from '../packages/publishing/release.ts'
import { edition, link } from '../packages/schemas/catalog.ts'
import { forWeb, posterFor } from '../packages/media/web-covers.ts'
import { put, json } from '../packages/cli/io.ts'
const r = rev(),
  before = rev(process.argv[2])
const quality = json('.review/quality/pages.json'),
  qa = json('.review/quality/profiles.json')
assert.equal(quality.id, r.id)
assert.equal(qa.revision, r.id)
assert.deepEqual(quality.findings, [])
assert.deepEqual(qa.failures, [])
const old = json(before.folder + '/mobile-antes.json') || json(before.folder + '/mobile.json', {})
const size = (n) => Math.round(n / 1000) + ' kB'
const bytes = (a, path) => a.measured?.find((x) => x.path === path)?.bytes
const esc = (s) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const family = edition('site', false).map(forWeb)
let total = 0,
  then = 0,
  changes = 0
const cards = family
  .map((d) => {
    const path = link(d)
    const loadPage = (folder) => load(readFileSync(folder + path + 'index.html', 'utf8'))
    const $ = loadPage(r.files),
      pic = d.photos[0]
    const previous = existsSync(before.files + path + 'index.html') && loadPage(before.files)
    const changed =
      !!previous && !!pic && !previous('.reel img').first().attr('src')?.includes(pic.hash.slice(0, 18))
    const result = qa.checked.find((x) => x.id === d.id)
    assert(result)
    const now = bytes(quality, path),
      past = bytes(old, path)
    total += now
    then += past || 0
    if (changed) changes++
    const src = 'screens/390-' + d.id + '-.png'
    const previousFile = '../' + before.id + '/' + src
    const proof = (file, name) =>
      `<a href="${file}"><img loading="lazy" src="${file}" alt="${name} · ${esc(d.name)}" width="390" height="844">${name} ↗</a>`
    return `<article data-changed="${changed}"><small>${esc(d.city)} · ${changed ? 'Nova foto' : 'Enquadramento revisado'}</small>
 <h2>${esc(d.name)}</h2>
 <div class="shots">${existsSync(r.folder + '/' + previousFile) ? proof(previousFile, 'Antes') : ''}${proof(src, 'Agora')}</div>
 <p><b>${result.photos} fotos · ${result.videos} vídeos</b> · ${$('.family-tips details').length} dicas</p>
 <p><b>Capa</b> · ${esc(pic?.alt || d.name)}. ${$('.stage.separate').length ? 'Marca acima da fotografia.' : 'Fotografia até o topo.'}</p>
 ${result.videos ? '<p><b>Prévia do vídeo</b> · ' + esc(posterFor(d)?.alt || 'Vídeo do destino') + '</p>' : ''}
 <div class="end"><span>${past ? size(past) + ' → ' : ''}${size(now)}</span>
 <a href="https://veraosc.com.br${path}">Abrir perfil ↗</a></div></article>`
  })
  .join('')
const n = family.length
const photos = qa.checked.reduce((n, d) => n + d.photos, 0)
const movies = new Set(
  family
    .flatMap((d) => [d.video || d.clip, ...(d.details || []).map((item) => item.video || item.clip)])
    .filter(Boolean),
)
const tipCount = family.reduce((n, d) => n + (d.details?.length || 0), 0)
const mean = total / n
const compare = old.id === before.id && old.measured && family.every((d) => bytes(old, link(d)))
const data = {
  n,
  changes,
  avg: Math.round(mean),
  prev: compare ? Math.round(then / n) : null,
  reduction: compare ? Math.round((1 - total / then) * 100) : null,
}
const report = r.folder + '/auditoria-mobile.html'
put(
  report,
  `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Verão SC • Auditoria mobile</title>
<style>
@font-face{font-family:Jakarta;src:url('site/fonts/jakarta.woff2');font-weight:200 800}
@font-face{font-family:Display;src:url('site/fonts/display.woff2');font-weight:200 800}
*{box-sizing:border-box}body{background:#ebf5f8;font:15px/1.5 Jakarta,system-ui;color:#003957;margin:0}header{background:#002e47;color:white;padding:30px 4vw}
h1,h2{font:800 38px/1.04 Display;letter-spacing:-.036em;margin:4px 0 12px}h1 em,header strong{color:#ffda35}h2{font-size:25px;margin-bottom:14px}
p{margin:9px 0}small{font-size:12px;color:#006c75;text-transform:uppercase;font-weight:800}
nav{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px;align-items:center}
input,select{border:0;border-radius:13px;background:white;color:#003957;padding:12px;font:inherit;max-width:100%}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(410px,100%),1fr));gap:18px;padding:22px 4vw}article{border-radius:18px;background:white;padding:16px;box-shadow:0 4px 14px #0039570d}
.shots{display:flex;gap:12px;justify-content:center;margin:10px 0 17px}
.shots a{min-width:0;text-align:center;flex:1}
a{color:#006174;font-weight:800;text-decoration:none}
img{width:100%;height:auto;aspect-ratio:390/844;object-fit:cover;object-position:top;display:block;border-radius:14px;border:1px solid #e1edf0;margin-bottom:8px}
.end{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border-top:1px solid #d3e4ec;padding-top:12px;margin-top:15px}
</style><header><h1>Verão <em>SC</em> · Perfis no celular</h1>
<p><strong>${n} destinos</strong> · ${changes} trocas de capa · ${photos} fotos · ${movies.size} vídeos distintos · ${tipCount} dicas · testes em ${qa.devices.join(', ')} px</p>
<p>Carga inicial média dos perfis em 390 px${compare ? ' de ' + size(then / n) + ' para ' : ' de '}<strong>${size(mean)}</strong>${compare && data.reduction > 0 ? ' (' + data.reduction + '% a menos)' : ''}. Medição local, sem reproduzir vídeos ou baixar os guias.</p>
<nav><input type="search" aria-label="Busca" placeholder="Destino ou cidade"><select aria-label="Mostrar"><option value="">Todos os perfis</option><option value="true">Novas fotos de capa</option><option value="false">Capas mantidas</option></select><output aria-live="polite"></output></nav></header>
<main>${cards}</main><script>
const norm=s=>s.toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"")
function show(){let n=0,q=norm(document.querySelector("input").value),filter=document.querySelector("select").value
for(let el of document.querySelectorAll("article")){el.hidden=!!(filter&&el.dataset.changed!==filter)||!norm(el.querySelector("h2").textContent+" "+el.querySelector("small").textContent).includes(q);if(!el.hidden)n++}
document.querySelector("output").textContent=n+" de ${n}"}document.querySelector("input").oninput=document.querySelector("select").onchange=show;show()</script></html>`,
)
put(r.folder + '/mobile.json', quality)
put(r.folder + '/profiles.json', qa)
console.log(report, data)
