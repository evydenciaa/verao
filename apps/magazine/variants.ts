import { chromium } from 'playwright'
import { existsSync, unlinkSync } from 'node:fs'
import { resolve } from 'node:path'
import { browserOptions } from '../../packages/cli/io.ts'
import { variants, issuePath } from '../../packages/schemas/issues.ts'
import { tree } from '../../packages/cli/audit.ts'
import { pdf } from './build.ts'
export async function allIssues() {
  const jobs = variants()
  const dir = resolve('.cache/web/guias/destaques')
  const planned = new Set(
    jobs.flatMap(({ kind, id }) =>
      ['pdf', 'webp'].map((ext) => resolve('.cache/web/guias', issuePath(kind, id) + '.' + ext)),
    ),
  )
  if (existsSync(dir)) for (const f of tree(dir)) if (!planned.has(f)) unlinkSync(f)
  for (const kind of ['geral', 'parques']) await pdf(kind)
  const chrome = await chromium.launch(browserOptions())
  try {
    for (const kind of ['geral', 'parques']) {
      for (const task of jobs.filter((j) => j.kind === kind)) await pdf(kind, task.id, chrome)
    }
  } finally {
    await chrome.close()
  }
}
