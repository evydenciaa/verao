import { existsSync, readFileSync } from 'node:fs'
import { release } from 'node:os'
import { basename } from 'node:path'
import sharp from 'sharp'
import { browserOptions, json, put, sha } from '../../packages/cli/io.ts'
import { source } from '../../packages/media/photos.ts'
import type { Photo } from '../../packages/schemas/catalog.ts'
import { fitCover } from './covers.ts'

export type Engine = 'chromium' | 'vivliostyle'
export type PrintManifest = {
  signature: string
  kind: string
  pages: number
  preview: string
  digest: string
  bytes: number
}
export type PrintPhoto = { photo: Photo; role: 'cover' | 'inner' | 'detail' }
export const fonts = ['jakarta', 'serif', 'display', 'italic']

async function encode({ photo, role }: PrintPhoto) {
  const cover = role === 'cover',
    inner = role === 'inner'
  return sharp(await source(photo))
    .rotate()
    .toColourspace('srgb')
    .resize({
      width: cover ? 1920 : inner ? 830 : 524,
      height: cover ? 1920 : inner ? 930 : 594,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .jpeg({
      quality: cover ? 89 : inner ? 78 : 72,
      mozjpeg: true,
      chromaSubsampling: cover ? '4:4:4' : '4:2:0',
    })
    .toBuffer()
}
const encoder = sha(JSON.stringify([sharp.versions, encode.toString(), process.platform, process.arch]))

function manifest(file: string) {
  try {
    return json(file)
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
  }
}

// Os JPEGs são compartilhados por várias versões. Só existem na pasta privada de impressão.
export async function printImage(file: string, image: PrintPhoto) {
  const meta = file + '.json'
  const signature = sha(JSON.stringify([encoder, basename(file), image.photo.hash, image.role]))
  const record = manifest(meta)
  if (record?.signature === signature && existsSync(file) && sha(readFileSync(file)) === record.digest)
    return
  const bytes = await encode(image)
  put(file, bytes)
  put(meta, { signature, digest: sha(bytes) })
}

// O HTML já contém os textos, recortes, hashes das fotos, links, ícones, marca e CSS.
// Apenas as etapas posteriores à composição precisam de identidade adicional.
export function printKey(
  html: string,
  engine: Engine,
  browser: string,
  renderer: string,
  fontDigests = fonts.map((name) => sha(readFileSync('.cache/web/fonts/' + name + '.woff2'))),
) {
  return sha(
    JSON.stringify({
      html: sha(html),
      fontDigests,
      engine,
      browser,
      options: browserOptions(),
      environment: [process.version, process.platform, process.arch, release()],
      playwright: json('node_modules/playwright/package.json').version,
      vivliostyle:
        engine === 'vivliostyle'
          ? json('node_modules/@vivliostyle/cli/package.json').version
          : undefined,
      encoder,
      fitCover: sha(fitCover.toString()),
      renderer: sha(renderer),
    }),
  )
}

export function reusable(
  meta: string,
  out: string,
  signature: string,
  kind: string,
): PrintManifest | undefined {
  const record = manifest(meta)
  if (
    record?.signature !== signature ||
    record.kind !== kind ||
    !Number.isInteger(record.pages) ||
    record.pages < 1 ||
    !existsSync(out + '.pdf') ||
    !existsSync(out + '.webp')
  )
    return
  if (sha(readFileSync(out + '.webp')) !== record.preview) return
  const pdf = readFileSync(out + '.pdf')
  if (pdf.length === record.bytes && sha(pdf) === record.digest) return record
}
