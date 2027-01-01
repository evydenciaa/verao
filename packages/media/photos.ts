import sharp from 'sharp'
import { loadBuffer } from 'cheerio'
import { routes } from '../schemas/routes.ts'
import { coverForHome, forWeb } from './web-covers.ts'
import { focus, leadPath, leadWidths, widths, type Shape } from './responsive.ts'
import { existsSync, readFileSync, mkdirSync } from 'node:fs'
import { put, vault, sha } from '../cli/io.ts'
import { edition, media, type Photo } from '../schemas/catalog.ts'
import { publicURL } from '../cli/intake.ts'
export const raw = (p: Photo) => vault + '/candidates/' + p.key + '.img'
// Alguns sites oficiais mantêm as fotos na página ou em uma CDN com endereço temporário.
export async function fetchPhoto(url: string, hash?: string) {
  const signal = AbortSignal.timeout(20000)
  const embedded = new URL(url).hash === '#inline-jpeg'
  let post = !!hash && /^(www\.)?instagram\.com$/.test(new URL(url).hostname)
  for (let hop = 0; hop <= 3; hop++) {
    const r = await fetch(await publicURL(url), { redirect: 'manual', signal })
    const to = r.headers.get('location')
    if (to && [301, 302, 303, 307, 308].includes(r.status)) {
      await r.body?.cancel()
      url = new URL(to, url).href
      continue
    }
    if (!r.ok) break
    if (embedded && hash) {
      for (const m of (await r.text()).matchAll(/data:image\/jpeg;base64,([a-z0-9+/=]+)/gi)) {
        const data = Buffer.from(m[1], 'base64')
        if (sha(data) === hash) return data
      }
      break
    }
    // Mantemos o link permanente no catálogo. A URL temporária da miniatura nunca vai para o Git.
    if (post && r.headers.get('content-type')?.startsWith('text/html')) {
      post = false
      const $ = loadBuffer(Buffer.from(await r.arrayBuffer()))
      const preview = $('meta[property="og:image"]').first().attr('content')
      if (!preview) break
      url = new URL(preview, url).href
      continue
    }
    if (!r.headers.get('content-type')?.startsWith('image/')) break
    return Buffer.from(await r.arrayBuffer())
  }
  throw Error('Rever foto em ' + new URL(url).hostname)
}
export async function source(p: Photo) {
  const path = raw(p)
  if (!existsSync(path)) {
    try {
      const b = await fetchPhoto(p.source, p.hash)
      if (sha(b) !== p.hash) throw Error('Conteúdo alterado ' + p.key)
      put(path, b)
    } catch (cause) {
      if (/^(www\.)?instagram\.com$/.test(new URL(p.source).hostname))
        throw Error(
          'Foto do Instagram indisponível ou alterada. Restaure o original privado de ' +
            p.key +
            ' ou refaça a curadoria.',
          { cause },
        )
      throw cause
    }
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
    const missing = leadWidths(shape)
      .map((size) => ({ size, dest: keep(leadPath(photo, shape, size)) }))
      .filter(({dest}) => !existsSync(dest))
    if (!missing.length) return
    const img = sharp(await source(photo))
      .rotate()
      .toColourspace('srgb')
    const { width, height } = (await img.metadata()).autoOrient
    const ratio = { profile: 1.07, square: 1, landscape: 1.82, card: 1.56 }[shape]
    const w = Math.min(width, Math.round(height * ratio)),
      h = Math.min(height, Math.round(width / ratio))
    const [x, y] = focus(photo)
    const cropped = img
      .extract({
        left: Math.round(((width - w) * x) / 100),
        top: Math.round(((height - h) * y) / 100),
        width: w,
        height: h,
      })
    await Promise.all(missing.map(({size, dest}) =>
      cropped.clone().resize({ width: size, withoutEnlargement: true })
        .webp({ quality: shape === 'profile' ? 79 : 72, effort: 5 })
        .toFile(dest)))
  }
  await lead(coverForHome(list)?.photos[0], 'square')
  for (const d of list) {
    await lead(d.photos[0], 'profile')
    await lead(d.photos[0], 'card')
  }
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
