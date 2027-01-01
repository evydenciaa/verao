import { copyFileSync, mkdirSync, readdirSync, unlinkSync, existsSync } from 'node:fs'
import { buildSocial } from '../media/social.ts'
import { photos } from '../media/photos.ts'
import { edition, media } from '../schemas/catalog.ts'
export async function assets() {
  const dir = '.cache/web/'
  mkdirSync(dir + 'fonts', { recursive: true })
  mkdirSync(dir + 'guias', { recursive: true })
  for (const [f, to] of [
    [
      '@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2',
      'jakarta',
    ],
    [
      '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2',
      'display',
    ],
    [
      '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2',
      'titulos',
    ],
    ['@fontsource/dm-serif-display/files/dm-serif-display-latin-400-italic.woff2', 'italic'],
    ['@fontsource/dm-serif-display/files/dm-serif-display-latin-400-normal.woff2', 'serif'],
  ])
    copyFileSync('node_modules/' + f, dir + 'fonts/' + to + '.woff2')
  copyFileSync('packages/design-system/mark.svg', dir + 'sol.svg')
  const used = new Set(
    edition().flatMap((d) =>
      d.photos.flatMap((p) => [240, 480, 720, 960, 1440].map((w) => media(p, w).split('/').pop())),
    ),
  )
  if (existsSync(dir + 'fotos'))
    for (const f of readdirSync(dir + 'fotos')) if (!used.has(f)) unlinkSync(dir + 'fotos/' + f)
  await photos()
  await buildSocial()
}
