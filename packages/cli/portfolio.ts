import { existsSync } from 'node:fs'
import { catalog, link, media, social } from '../schemas/catalog.ts'
import { issuePath } from '../schemas/issues.ts'
import { json, secret, put, today } from './io.ts'
import { contacts } from './research.ts'
import { rev } from '../publishing/release.ts'

const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const visit = (url: string, text: string) =>
  /^(https:\/\/|mailto:|tel:|http:\/\/127\.0\.0\.1:\d+\/|site\/)/.test(url)
    ? '<a target="_blank" rel="noopener noreferrer" href="' + esc(url) + '">' + esc(text) + '</a>'
    : ''
export function portfolio(revision?: string) {
  const r = rev(revision),
    manifest = json(r.folder + '/manifest.json')
  if (!manifest || !['review', 'public'].includes(manifest.mode))
    throw Error('Escolha uma revisão válida.')
  const port = Number(process.env.PORT || 4321)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Porta inválida')
  const cards = catalog().map((d) => {
    const path = secret(d.id)
    const bio = json(path + '/bio.json', {}),
      crm = contacts(d.id)
    const inventory = json(path + '/inventory.json', {}),
      yt = json(path + '/youtube.json', {})
    const scopes = d.category === 'parques-aquaticos' ? ['geral', 'parques'] : ['geral']
    const guides = scopes
      .map((k) => {
        const src = 'site/guias/' + issuePath(k, d.id)
        if (!existsSync(r.folder + '/' + src + '.pdf')) throw Error('Gere as capas da revisão primeiro.')
        return (
          '<a class="cover" href="' +
          src +
          '.pdf"><img loading="lazy" width="90" height="160" src="' +
          src +
          '.webp" alt="' +
          esc(d.name) +
          '">' +
          (k === 'geral' ? 'Geral' : 'Parques') +
          ' ↗</a>'
        )
      })
      .join('')
    const urls = [...new Set<string>([d.site, ...social(d).map((x) => x[1]), ...crm.channels])]
    const buttons = urls
      .map((u) =>
        visit(
          u,
          u === d.site
            ? 'Site oficial'
            : social(d).find((x) => x[1] === u)?.[0] ||
                (u.startsWith('https://m.me/') ? 'Messenger a conferir' : u.replace('mailto:', '')),
        ),
      )
      .join('')
    const sources = (bio.entries || [])
      .map(
        (x: any) =>
          '<li>' +
          esc(x.type) +
          ' · ' +
          visit(x.url, x.label || new URL(x.url).hostname) +
          ' <small>via ' +
          esc(new URL(x.origin).hostname) +
          '</small></li>',
      )
      .join('')
    const pics = d.photos.filter((p) => p.rights !== 'withdrawn' && existsSync(r.files + media(p, 240)))
    const videos = [
      ...(d.video || d.clip
        ? [
            {
              url: d.clip || 'https://www.youtube.com/watch?v=' + d.video,
              label: yt.title || d.caption,
              author: d.videoAuthor,
            },
          ]
        : []),
      ...(d.details || [])
        .filter((t) => t.clip || t.video)
        .map((t) => ({
          url: t.clip || 'https://www.youtube.com/watch?v=' + t.video,
          label: t.title,
          author: t.clip ? d.name : t.author || d.videoAuthor,
        })),
    ]
    const mediaList = videos
      .map((x) => '<li>' + visit(x.url, x.label) + ' · ' + esc(x.author || 'Conferir autoria') + '</li>')
      .join('')
    const tips = (d.details || [])
      .map((t) => '<li><strong>' + esc(t.title) + '</strong><p>' + esc(t.body) + '</p></li>')
      .join('')
    return (
      '<article id="' +
      d.id +
      '"><div class="covers">' +
      guides +
      '</div><div><small>' +
      esc(d.city) +
      ' · ' +
      esc(d.address) +
      '</small><h2>' +
      esc(d.name) +
      '</h2>' +
      '<p>' +
      esc(d.story) +
      '</p><div class="links">' +
      buttons +
      '</div>' +
      '<p class="status">Último contato · ' +
      esc(crm.last) +
      ' &nbsp; / &nbsp; Marketing · ' +
      esc(crm.marketing || 'não confirmado') +
      '</p>' +
      '<div class="links">' +
      visit('http://127.0.0.1:' + port + link(d), 'Abrir ficha local') +
      visit('site/guias/' + issuePath('geral', d.id) + '.pdf', 'PDF de apresentação') +
      '</div>' +
      '<details><summary>Bio, links e fontes · ' +
      (bio.entries?.length || 0) +
      ' links na pesquisa</summary>' +
      '<p>' +
      esc(bio.biography || 'Sem leitura de bio vinculada a esta unidade.') +
      '</p><ul>' +
      sources +
      '</ul>' +
      '<p>' +
      esc((bio.issues || []).join(' ')) +
      '</p><p>O site aponta para o Instagram em ' +
      (bio.siteRefersToProfile?.length || 0) +
      ' página(s) pesquisada(s).</p>' +
      '<p>' +
      d.sources.map((u, i) => visit(u, 'Fonte ' + (i + 1))).join(' · ') +
      '</p></details>' +
      '<details><summary>' +
      pics.length +
      ' fotos selecionadas · ' +
      (inventory.images?.length || 0) +
      ' imagens no inventário</summary><div class="gallery">' +
      pics
        .map(
          (p) =>
            '<a href="' +
            esc(p.source) +
            '"><img loading="lazy" alt="' +
            esc(p.alt) +
            '" src="site' +
            media(p, 240) +
            '"><small>' +
            esc(p.alt) +
            '</small></a>',
        )
        .join('') +
      '</div></details>' +
      '<details><summary>Vídeos · ' +
      videos.length +
      '</summary>' +
      (videos.length ? '<ol>' + mediaList + '</ol>' : '<p>Sem vídeo selecionado</p>') +
      '</details><details><summary>Dicas para a família · ' +
      (d.details?.length || 0) +
      '</summary>' +
      (d.quick ? '<p>' + d.quick.map(esc).join(' · ') + '</p>' : '') +
      '<ol>' +
      tips +
      '</ol></details></div></article>'
    )
  })
  const proof = r.folder + '/capas.html'
  const issues = ['geral', 'parques']
    .map((kind) => {
      const entries = [
        { id: '', name: 'Edição principal', city: 'Santa Catarina' },
        ...catalog().filter((d) => kind === 'geral' || d.category === 'parques-aquaticos'),
      ]
      const grid = entries
        .map((d) => {
          const path = 'site/guias/' + issuePath(kind, d.id || undefined)
          return `<a href="${path}.pdf" target="_blank" rel="noopener"><img src="${path}.webp" alt="" width="180" height="320" loading="lazy"><b>${esc(d.name)}</b><small>${esc(d.city)}</small></a>`
        })
        .join('')
      return `<section id="${kind}"><h2>${kind === 'geral' ? 'Férias em família' : 'Parques aquáticos'} · ${entries.length} capas</h2><div>${grid}</div></section>`
    })
    .join('')
  put(
    proof,
    `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Prova de capas · Verão SC</title><style>
  *{box-sizing:border-box}body{margin:0 auto;background:#f1fcff;color:#003654;font:16px/1.4 system-ui;max-width:1440px;padding:20px}nav{position:sticky;top:0;background:#003654;color:white;padding:12px 16px;display:flex;flex-wrap:wrap;gap:18px;border-radius:20px}a{color:inherit;font-weight:650}nav a{color:#ffdf52}section{scroll-margin-top:92px}section div{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,185px),1fr));gap:18px}section a{text-decoration:none}img{width:100%;height:auto;display:block;margin-bottom:8px;box-shadow:0 5px 12px #04355122;border-radius:8px}small{display:block;font-weight:400}h1{letter-spacing:-.04em}
  </style><h1>Verão SC · Prova de capas</h1><nav><a href="#geral">Geral</a><a href="#parques">Parques</a><a href="perfis.html">Perfis</a><span>Revisão ${r.id}</span></nav><p>Abra uma capa para conferir o PDF desta revisão.</p>${issues}</html>`,
  )
  const file = r.folder + '/perfis.html'
  put(
    file,
    `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Verão SC · Perfis do Estúdio</title><style>
  *{box-sizing:border-box}body{background:#edf7fa;color:#123752;font:16px/1.5 system-ui;margin:0 auto;max-width:1050px;padding:18px}
  header{background:linear-gradient(125deg,#004090,#006575);color:white;border-radius:20px;padding:25px}
  h1,h2{letter-spacing:-.04em;margin:5px 0;line-height:1.08}h1{font-size:40px}h2{font-size:27px}header small{color:#ffdf59}
  p{margin:10px 0}a{color:#005f85;font-weight:650;overflow-wrap:anywhere}
  article{display:grid;grid-template-columns:210px 1fr;gap:22px;padding:25px;border-radius:19px;margin:18px 0;background:white}
  .covers,.links,.gallery{display:flex;flex-wrap:wrap;gap:9px;align-content:start}
  img{display:block;border-radius:6px;box-shadow:0 4px 13px #01446325;margin-bottom:6px}.cover{text-align:center;font-size:13px}
  .links a{border-radius:24px;background:#e3f5fc;padding:9px 14px;text-decoration:none;font-size:14px}
  .gallery a{width:120px;font-size:13px}.gallery img{object-fit:cover;width:120px;height:88px}
  .status{font-size:14px;font-weight:650;background:#fff7dc;padding:8px 12px;border-radius:8px}
  details{border-top:1px solid #dae7ed;margin-top:12px}summary{cursor:pointer;padding:12px 0 4px;font-weight:650}
  input{font:inherit;padding:12px 18px;width:100%;border:0;border-radius:15px;margin-top:10px}
  [hidden]{display:none}@media(max-width:710px){article{grid-template-columns:1fr;padding:18px}}
  </style><header><small>ESTÚDIO EVYDÊNCIA  /  USO INTERNO</small><h1>Verão SC · Perfis</h1><p>${cards.length} destinos · ${today()} · Prova ${r.id}</p>
  <p>As capas abrem os PDFs da prova. As fichas usam a prévia da porta ${port}. Links de bios são pistas de pesquisa. Confirme a unidade e o canal antes do contato. ${manifest.mode === 'public' ? 'Edição pública. Painel de pesquisa privado.' : 'Prova de trabalho. Confira as permissões das fotos.'}</p>
  <a href="capas.html" style="color:#ffdf59">Conferir todas as capas</a>
  <input type="search" aria-label="Buscar perfil" placeholder="Destino, cidade, canal ou atração"></header>${cards.join('')}
  <script>const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'');document.querySelector('input').oninput=e=>document.querySelectorAll('article').forEach(el=>el.hidden=!norm(el.textContent).includes(norm(e.target.value.trim())))</script></html>`,
  )
  return { file, proof, profiles: cards.length }
}
