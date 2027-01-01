import { chromium } from 'playwright'
import { existsSync, unlinkSync } from 'node:fs'
import { resolve } from 'node:path'
import { browserOptions } from '../../packages/cli/io.ts'
import { issueBatch, issuePath } from '../../packages/schemas/issues.ts'
import { tree } from '../../packages/cli/audit.ts'
import { pdf } from './build.ts'
export async function allIssues() {
  const { jobs, issue } = issueBatch()
  const dir = resolve('.cache/web/guias/destaques')
  const planned = new Set(
    jobs.flatMap(({ kind, id }) =>
      ['pdf', 'webp'].map((ext) => resolve('.cache/web/guias', issuePath(kind, id) + '.' + ext)),
    ),
  )
  if (existsSync(dir)) for (const f of tree(dir)) if (!planned.has(f)) unlinkSync(f)
  const chrome = await chromium.launch(browserOptions())
  const batch = { issue, prepared: new Map<string, Promise<void>>() }
  try {
    for (const kind of ['geral', 'parques']) await pdf(kind, undefined, chrome, batch)
    for (const kind of ['geral', 'parques']) {
      const profiles = jobs.filter((j) => j.kind === kind)
      // O miolo e as fotos já foram preparados pela edição principal.
      // Limitar as páginas simultâneas evita abrir uma guia por destino.
      for (let i = 0; i < profiles.length; i += 3)
        await Promise.all(profiles.slice(i, i + 3).map((task) => pdf(kind, task.id, chrome, batch)))
    }
  } finally {
    await chrome.close()
  }
}
