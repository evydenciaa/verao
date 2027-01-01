import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { json, put } from '../packages/cli/io.ts'
import { rev } from '../packages/publishing/release.ts'
import { priorityRoutes } from './mobile-routes.mjs'
const base = '.review/quality/'
const pages = json(base + 'pages.json')
const reports = json(base + 'result.json')
const routes = reports.filter((t) => t.scores.length)
assert.deepEqual(
  routes.map((r) => r.slug),
  priorityRoutes,
)
assert(
  reports.every((r) => r.revision === pages.id),
  'Execute a auditoria inteira sobre a mesma versão.',
)
const median = (values) => [...values].sort((a, b) => a - b)[1]
const num = (v, n = 0) =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: n, maximumFractionDigits: n })
const kb = (n) => num(n / 1000) + ' KB'
const styles = `*{box-sizing:border-box}body{max-width:960px;padding:0 18px 40px;margin:auto;font:16px/1.5 system-ui;background:#effbff;color:#003654}header{margin:22px auto;padding:24px;background:#003654;color:white;border-radius:20px}header b{color:#ffda35}h1,h2{line-height:1.1;letter-spacing:-.03em}main{background:white;padding:20px;border-radius:20px}div{overflow:auto}table{border-collapse:collapse;width:100%;font-size:14px}th,td{padding:11px;border-bottom:1px solid #d0eaf0;text-align:left;white-space:nowrap}th{background:#daf6f4}small{display:block;margin:15px 0}a{color:#006678}summary{font-weight:bold;cursor:pointer;padding:10px}`
const rows = routes
  .map((r) => {
    assert.equal(r.scores.length, 3)
    const mid = (k) => median(r.samples.map((s) => s[k]))
    return (
      '<tr><td>' +
      (r.slug || 'Início') +
      '</td><td><b>' +
      median(r.scores) +
      '/100</b></td><td>' +
      r.scores.join(' · ') +
      '</td><td>' +
      num(mid('lcp') / 1000, 2) +
      ' s</td><td>' +
      num(mid('cls'), 3) +
      '</td><td>' +
      num(mid('tbt')) +
      ' ms</td><td>' +
      kb(mid('bytes')) +
      '</td></tr>'
    )
  })
  .join('')
const link = (t) =>
  '<a href="https://veraosc.com.br' + encodeURI(t.path) + '">' + encodeURI(t.path) + '</a>'
const results = pages.measured.filter((r) => !r.path.startsWith('/destinos/'))
const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Auditoria mobile · Verão SC</title><style>${styles}</style>
<header><b>VERÃO SC  /  ${pages.id}</b><h1>Como o guia abre no celular</h1>Auditoria em navegador local com tela e rede simuladas. A conexão e o aparelho de cada visitante podem mudar estes resultados.</header>
<main><h2>Desempenho no Lighthouse</h2><div><table><tr><th>Página</th><th>Mediana</th><th>Três testes</th><th>LCP</th><th>CLS</th><th>TBT</th><th>Transferência</th></tr>${rows}</table></div>
<small>O LCP indica quando aparece o maior elemento visível. O CLS mede quanto a página muda de posição durante a abertura. Cada coluna usa a mediana das três execuções.</small>
<small>TBT é o tempo total de bloqueio em laboratório. Dados de campo de LCP, INP e CLS indisponíveis. Safari no iPhone e Chrome no Android exigem conferência nos aparelhos.</small>
<h2>Leitura e navegação</h2><p>Foram testadas ${pages.checked} páginas nas larguras de 320, 360, 390 e 430 pixels, com análise automática de acessibilidade em ${pages.canonical} endereços principais. A verificação inclui falhas de mídia, requisições externas e rolagem horizontal da página. Ocorrências registradas no teste de páginas por endereço — ${pages.findings.length}.</p>
<h2>Prioridades para a próxima revisão</h2><p>Comece pelas páginas de maior transferência. Confira a foto principal e as miniaturas em ${results.slice(0, 3).map(link).join(', ')}. Antes de baixar a resolução, compare no celular a nitidez da foto em tela cheia.</p><p>Ao incluir novas unidades, teste o nome, o município e as categorias na busca. Abra o PDF pelo perfil e confirme se a primeira matéria corresponde à capa.</p>
<details><summary>Abertura das ${results.length} páginas principais</summary><small>Leitura inicial dos recursos no navegador a 390 px e densidade 2×. A configuração desse teste difere da simulação do Lighthouse.</small><div><table><tr><th>Endereço</th><th>Transferência</th><th>Imagens no HTML</th></tr>${results.map((t) => '<tr><td>' + link(t) + '</td><td>' + kb(t.bytes) + '</td><td>' + t.imgs + '</td></tr>').join('')}</table></div></details></main></html>`
put(base + 'auditoria.html', html)
const folder = rev(pages.id).folder
if (existsSync(folder + '/manifest.json')) {
  put(folder + '/auditoria.html', html)
  put(folder + '/paginas.json', pages)
  put(folder + '/desempenho.json', reports)
}
console.log(pages.id, base + 'auditoria.html')
assert.equal(pages.findings.length, 0)
assert(reports.every((r) => r.violations.length === 0))
