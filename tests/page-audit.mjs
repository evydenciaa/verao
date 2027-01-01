// Auditoria móvel local. As requisições externas e os PDFs não fazem parte da abertura de página.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { AxeBuilder } from '@axe-core/playwright'
import { serve } from '../packages/cli/server.ts'
import { browserOptions, put } from '../packages/cli/io.ts'
import { digest } from '../packages/cli/audit.ts'
const { id, files } = digest('dist')
const paths = files
  .filter(([f]) => f.endsWith('index.html'))
  .map(([f]) => '/' + f.replace(/index\.html$/, ''))
const { url, server } = await serve('dist')
const browser = await chromium.launch(browserOptions())
const findings = [],
  measured = []
try {
  for (const path of paths) {
    const c = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    })
    const p = await c.newPage()
    const problems = []
    const record = (message) => problems.push(String(message))
    p.on('pageerror', (err) => record(err.message))
    p.on('response', (r) => {
      if (!r.ok()) record(r.status() + ' ' + r.url())
    })
    await p.route('**/*', (route) => {
      const uri = route.request().url()
      if (uri.startsWith(url + '/') && !uri.endsWith('.pdf')) return route.continue()
      record(uri)
      return route.abort()
    })
    await p.goto(url + path)
    await p.evaluate(() => document.fonts.ready)
    await p.waitForTimeout(225)
    const first = await p.evaluate(() => ({
      bytes: Math.round(
        performance
          .getEntriesByType('resource')
          .reduce(
            (total, item) => total + item.encodedBodySize,
            performance.getEntriesByType('navigation')[0].encodedBodySize,
          ),
      ),
      imgs: document.images.length,
      title: document.title,
      widths: [...document.images].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src),
    }))
    if (first.widths.length) record('Falha de imagem ' + first.widths)
    measured.push({ path, ...first })
    for (const width of [390, 320, 360, 430]) {
      await p.setViewportSize({ width, height: 844 })
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1))
        record('Largura ' + width)
    }
    if (!path.startsWith('/destinos/')) {
      await p.setViewportSize({ width: 390, height: 844 })
      const a = await new AxeBuilder({ page: p })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
      for (const v of a.violations) record(v.id + ' ' + v.nodes[0].target)
    }
    if (problems.length) findings.push({ path, problems })
    await c.close()
  }
  const result = {
    id,
    checked: paths.length,
    canonical: paths.filter((p) => !p.startsWith('/destinos/')).length,
    findings,
    measured: measured.sort((a, b) => b.bytes - a.bytes),
  }
  put('.review/quality/pages.json', result)
  console.log(
    id,
    'HTML',
    result.checked,
    'axe',
    result.canonical,
    'Maior tráfego inicial',
    result.measured.slice(0, 4).map(({ path, bytes }) => [path, bytes]),
  )
  assert.deepEqual(findings, [])
} finally {
  await browser.close()
  server.close()
}
