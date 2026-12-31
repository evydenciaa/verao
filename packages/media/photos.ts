import sharp from 'sharp'
import { existsSync, readFileSync, mkdirSync } from 'node:fs'
import { put, vault, sha } from '../cli/io.ts'
import { edition, media, type Photo } from '../schemas/catalog.ts'
import { publicURL } from '../cli/intake.ts'
export const raw = (p: Photo) => vault + '/candidates/' + p.key + '.img'
export async function source(p: Photo) {
  const path = raw(p)
  if (!existsSync(path)) {
    const r = await fetch(await publicURL(p.source), {
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    })
    if (!r.ok) throw Error('Rever origem ' + p.source)
    const b = Buffer.from(await r.arrayBuffer())
    if (sha(b) !== p.hash) throw Error('Conteúdo alterado ' + p.key)
    put(path, b)
  }
  if (sha(readFileSync(path)) !== p.hash) throw Error('Arquivo modificado ' + p.key)
  return path
}
export async function photos() {
  const dir = '.cache/web'
  mkdirSync(dir + '/fotos', { recursive: true })
  for (const d of edition())
    for (const p of d.photos) {
      const path = await source(p)
      for (const w of [240, 480, 720, 960, 1440]) {
        let f = dir + media(p, w)
        if (!existsSync(f))
          await sharp(path)
            .rotate()
            .toColourspace('srgb')
            .resize({ width: w, withoutEnlargement: true })
            .webp({ quality: w <= 480 ? 76 : 86 })
            .toFile(f)
      }
    }
}
