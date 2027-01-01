import sharp from 'sharp'
import { routes } from '../schemas/routes.ts'
import { coverForHome, forWeb } from './web-covers.ts'
import { focus, leadPath, widths, type Shape } from './responsive.ts'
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
  const list = edition().map(forWeb)
  const used = new Set<string>()
  const keep = (file: string) => {
    used.add(file.split('/').pop()!)
    return dir + file
  }
  async function lead(photo: Photo | undefined, shape: Shape) {
    if (!photo) return
    const dest = keep(leadPath(photo, shape))
    if (existsSync(dest)) return
    const img = sharp(await source(photo))
      .rotate()
      .toColourspace('srgb')
    const { width, height } = (await img.metadata()).autoOrient
    const ratio = shape === 'square' ? 1 : 1.82
    const w = Math.min(width, Math.round(height * ratio)),
      h = Math.min(height, Math.round(width / ratio))
    const [x, y] = focus(photo)
    await img
      .extract({
        left: Math.round(((width - w) * x) / 100),
        top: Math.round(((height - h) * y) / 100),
        width: w,
        height: h,
      })
      .resize({ width: 672, withoutEnlargement: true })
      .webp({ quality: 72, effort: 6 })
      .toFile(dest)
  }
  await lead(coverForHome(list)?.photos[0], 'square')
  for (const r of routes(list))
    await lead((r.places.find((x) => x.id === r.hero) || r.places[0]).photos[0], 'landscape')
  for (const d of list)
    for (const p of d.photos) {
      const path = await source(p)
      for (const w of widths) {
        const f = keep(media(p, w))
        if (!existsSync(f))
          await sharp(path)
            .rotate()
            .toColourspace('srgb')
            .resize({ width: w, withoutEnlargement: true })
            .webp({ quality: w === 144 ? 62 : w <= 480 ? 76 : 86 })
            .toFile(f)
      }
    }
  return used
}
