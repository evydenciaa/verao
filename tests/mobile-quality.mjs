import { digest } from '../packages/cli/audit.ts'
import { serve } from '../packages/cli/server.ts'
import { browserOptions, put } from '../packages/cli/io.ts'
import { chromium } from 'playwright'
import { AxeBuilder } from '@axe-core/playwright'

import { readFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { priorityRoutes } from './mobile-routes.mjs'
const { url, server } = await serve('dist')
const dest = '.review/quality'
mkdirSync(dest, { recursive: true })
const { spawn } = await import('node:child_process')
const revision = digest('dist').id
const commit =
  process.env.GIT_COMMIT ||
  (() => {
    try {
      return execFileSync('git', ['rev-parse', 'HEAD'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim()
    } catch {
      return null
    }
  })()
const results = []
try {
  const b = await chromium.launch(browserOptions())
  for (const slug of [
    ...priorityRoutes,
    'vila-encantada/',
    'oceanic-aquarium/',
    'guias/',
    'sobre/',
    'recanto-do-sol/',
    'multiparque/',
    'recanto-da-natureza/',
  ]) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
    const p = await c.newPage()
    await p.goto(url + '/' + slug)
    await p.waitForTimeout(500)
    const a = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze()
    const violations = a.violations.map((v) => ({
      id: v.id,
      example: v.nodes[0].target,
      problem: v.nodes[0].failureSummary,
    }))
    console.log(slug, violations)
    results.push({ slug, revision, commit, browser: b.version(), violations, scores: [], samples: [] })
    await c.close()
  }
  await b.close()
  if (!process.argv.includes('--axe'))
    for (const test of results.filter((r) => priorityRoutes.includes(r.slug))) {
      for (let n = 0; n < 3; n++) {
        const file = dest + '/' + (test.slug.replaceAll('/', '-') || 'inicio') + n + '.json'
        await new Promise((ok, no) => {
          const proc = spawn(
            process.execPath,
            [
              'node_modules/lighthouse/cli/index.js',
              url + '/' + test.slug,
              '--quiet',
              '--only-categories=performance',
              '--output=json',
              '--output-path=' + file,
              '--chrome-flags=--headless',
            ],
            {
              stdio: 'inherit',
              env: {
                ...process.env,
                ...(process.platform === 'win32'
                  ? {
                      CHROME_PATH:
                        process.env.CHROME_PATH ||
                        'C:/Program Files/Google/Chrome/Application/chrome.exe',
                    }
                  : {}),
              },
            },
          )
          proc.on('exit', (code) => (code ? no(Error('Lighthouse ' + code)) : ok()))
        })
        const r = JSON.parse(readFileSync(file))
        if (r.runtimeError) throw new Error(r.runtimeError.message)
        test.environment = {
          version: r.lighthouseVersion,
          browser: r.environment.hostUserAgent,
          screen: r.configSettings.screenEmulation,
          cache: 'vazio',
          method: r.configSettings.throttlingMethod,
          throttling: r.configSettings.throttling,
        }
        test.samples.push({
          measuredAt: r.fetchTime,
          lcp: r.audits['largest-contentful-paint'].numericValue,
          cls: r.audits['cumulative-layout-shift'].numericValue,
          bytes: r.audits['total-byte-weight'].numericValue,
          tbt: r.audits['total-blocking-time'].numericValue,
        })
        test.scores.push(Math.round(r.categories.performance.score * 100))
        put(dest + '/result.json', results)
      }
      console.log(test.slug, test.scores)
    }
  put(dest + '/result.json', results)
} finally {
  server.close()
}
