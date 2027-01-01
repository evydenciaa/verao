// Relatório privado da publicação e dos ensaios de laboratório. Nunca gravar o relatório na árvore pública.
import { rev } from '../packages/publishing/release.ts'
import { put, json } from '../packages/cli/io.ts'
import assert from 'node:assert/strict'
const review = rev(process.argv[2])
const folder = review.folder + '/'
const state = json(folder + 'deployment.json')
assert(state && state.id === review.id)
const summary = state.summary
const tests = json(folder + 'desempenho.json')
const before =
  json(folder + 'referencia.json') || json(rev(state.previous).folder + '/desempenho.json', [])
const median = (samples) => [...samples].sort((a, b) => a - b)[Math.floor(samples.length / 2)]
const br = (x, n = 0) =>
  Number(x).toLocaleString('pt-BR', { minimumFractionDigits: n, maximumFractionDigits: n })
const mb = (x) => br(x / 1000000, 2) + ' MB'
const label = (s) => (s ? '/' + s : '/')
const cell = (old, val, format) =>
  '<td>' + (old === undefined ? '' : format(old) + ' → ') + '<b>' + format(val) + '</b></td>'
const pages = tests
  .filter((r) => r.scores.length)
  .map((r) => {
    assert(r.revision === review.id && r.scores.length === 3)
    const original = before.find((b) => b.slug === r.slug || b.path === r.slug)
    const old = original?.runs || original?.samples
    const field = (key, format = br) =>
      cell(
        old ? median(old.map((o) => o[key])) : undefined,
        median(r.samples.map((o) => o[key])),
        format,
      )
    const score = original?.scores || old?.map((o) => o.score)
    return (
      '<tr><th><a href="https://veraosc.com.br/' +
      r.slug +
      '">' +
      label(r.slug) +
      '</a></th>' +
      cell(score ? median(score) : undefined, median(r.scores), br) +
      field('bytes', (n) => br(n / 1000) + ' kB') +
      field('lcp', (n) => br(n / 1000, 2) + ' s') +
      field('cls', (n) => br(n, 4)) +
      field('tbt', (n) => br(n) + ' ms') +
      '</tr>'
    )
  })
  .join('')
const audit = json(folder + 'audit.json')
const checks = json(folder + 'paginas.json')
assert.equal(checks.id, review.id)
const space = json(folder + 'capacidade.json')
const storage =
  space?.id === review.id
    ? '<p>O espaço ocupado pelas revisões na VPS passou de ' +
      br(space.before / 1e9, 2) +
      ' GB para ' +
      br(space.after / 1e9, 2) +
      ' GB. Durante a troca, a maior ocupação observada foi ' +
      br(space.peak / 1e9, 2) +
      ' GB, incluindo os arquivos temporários da transferência.</p>'
    : ''
const accepted = state.history.join(' · ')
const first = tests[0].environment
const delta = 100 * (1 - state.sentBytes / summary.bytes)
const duration = br((state.times.confirmado ?? state.times.validado) / 1000, 1)
function extra(name) {
  const saved = folder + name + '.json'
  let report = json(saved)
  if (!report && json('.review/quality/pages.json', {}).id === review.id) {
    report = json('.review/quality/' + name + '.json')
    if (report) put(saved, report)
  }
  return report ?? []
}
const list = extra('listas')
const visits = extra('cache')
put(
  folder + 'publicacao.html',
  `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Verão SC • Publicação ${review.id}</title>
<style>*{box-sizing:border-box}body{margin:auto;max-width:1050px;padding:22px;font:16px/1.55 system-ui;background:#eefbfb;color:#003754}header,section{background:white;padding:clamp(17px,3vw,34px);border-radius:22px;margin-bottom:20px}header{color:white;background:#003754}strong{color:#ffda35}h1,h2,p{margin:0 0 .65em}h1{font-size:clamp(28px,4vw,42px);line-height:1.1}h2{line-height:1.2}a{color:#005f75}div{overflow:auto}table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;white-space:nowrap;padding:11px 9px;border-bottom:1px solid #bfe8e6}thead{background:#e7f8f5}small,code{overflow-wrap:anywhere}p:last-child{margin:0}b{color:#00654e}footer{padding:14px}</style>
<header><em>Verão SC · Relatório privado</em><h1>${br(delta, 2)}% menos conteúdo enviado</h1><p><strong>${mb(state.sentBytes)}</strong> enviados para uma edição de ${mb(summary.bytes)}. A comparação usa o volume de um envio completo.</p><small>${state.previous} → ${review.id} · ${new Date(state.at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} em Brasília</small></header>
<section><h2>O que mudou na publicação</h2>
<p>${br(summary.files)} arquivos na edição, com ${summary.reused} preservados no mesmo caminho, ${summary.added} novos, ${summary.changed} alterados e ${summary.removed} retirados.</p>
<p>Somente por arquivos inteiros, seriam ${mb(summary.uniqueFileBytes)} de conteúdo único em relação à base. Por blocos, a previsão foi de ${mb(summary.transferBytes)}. O manifesto e os cabeçalhos somaram ${mb(state.controlBytes)} à parte. Esses totais não incluem SSH, TCP e as leituras de teste pelo site.</p>
<p>${state.times.confirmado ? 'O processo levou' : 'A validação pública terminou em'} ${duration} s, com ${state.confirmedBatches} ${state.confirmedBatches === 1 ? 'lote' : 'lotes'} e ${state.retries === 0 ? 'sem retomadas' : state.retries + ' retomada' + (state.retries === 1 ? '' : 's')}. ${state.recovered ? 'O recibo foi recuperado após consulta ao histórico da VPS. ' : ''}A VPS exigiu até ${mb(summary.requiredBytes)} de folga adicional estimada antes da montagem e terminou com ${br(state.freeAfter / 1e9, 2)} GB livres no volume.</p>
${storage}<p>Revisões protegidas <code>${accepted}</code>. Foram recolhidas ${state.cleanup?.removed.length || 0} versões. ${state.cleanup?.warning ? 'Conferir pendência na limpeza.' : 'Limpeza sem alerta.'}</p></section>
<section><h2>Celular antes e depois</h2><p>Medianas de três execuções por rota no Lighthouse ${first.version}, com cache vazio e rede simulada. ${first.screen.width} × ${first.screen.height} px. LCP mede a exibição do maior elemento, CLS mede deslocamentos de layout e TBT soma o tempo de bloqueio da página.</p>
<div><table><thead><tr><th>Rota</th><th>Nota</th><th>Tráfego</th><th>LCP</th><th>CLS</th><th>TBT</th></tr></thead><tbody>${pages}</tbody></table></div><p><small>O ensaio não mede INP nem o percentil 75 de usuários reais. A pontuação pode variar conforme o aparelho e a rede.</small></p></section>
<section><h2>Carregamento com o Caddy local</h2><div><table><thead><tr><th>Página</th><th>Primeira visita</th><th>Segunda visita</th></tr></thead><tbody>${visits
    .filter((x) => x.visit === 'cold')
    .map(
      (r) =>
        '<tr><th>' +
        r.path +
        '</th><td>' +
        br(r.bytes) +
        ' B</td><td>' +
        br(visits.find((x) => x.path === r.path && x.visit === 'warm').bytes) +
        ' B</td></tr>',
    )
    .join(
      '',
    )}</tbody></table></div><small>Emulação de 390 px, densidade 2×. O servidor e as condições diferem do Lighthouse.</small></section>
<section><h2>Verificações</h2><p>${audit.pages} páginas em quatro larguras. ${checks.canonical} endereços principais com análise automática de acessibilidade. ${checks.findings.length ? 'Ocorrências na varredura ' + checks.findings.length : 'Nenhuma ocorrência registrada na varredura'}. ${list.length} listas e ${audit.socialImages} imagens sociais.</p><p>${audit.personalized} edições personalizadas e 2 principais verificadas localmente. Após a troca, ${state.proof.checks} testes de HTTPS, incluindo cabeçalhos de ${state.proof.pdfHeaders} revistas e comparação de conteúdo por SHA-256 em ${state.proof.verified.length} caminhos.</p><a href="auditoria.html">Desempenho por página</a> · <a href="auditoria-mobile.html">Revisão das fichas</a> · <a href="https://veraosc.com.br/explorar/">Abrir Explorar</a></section></html>`,
)
console.log(folder + 'publicacao.html')
