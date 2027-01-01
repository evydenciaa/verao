import { readFileSync, readdirSync, existsSync, unlinkSync } from 'node:fs'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { browserOptions, json, sha, put } from '../cli/io.ts'
import { edition, media, type Place } from '../schemas/catalog.ts'
import { coverForHome, forWeb, webPosition as position } from './web-covers.ts'

// A marca pode ocupar o canto livre da foto panorâmica, sem cruzar os rostos.
const socialCorner: Record<string, 'left' | 'right'> = {
  '7c0e37': 'right',
  '1a7f4d': 'left',
  '5ec2d4': 'left',
  d12988: 'left',
  '657618': 'right',
  bfd584: 'left',
  '3aacd9': 'right',
  '9257d3': 'left',
  '5b04c8': 'right',
  ebfcf3: 'left',
  '9ba533': 'left',
  '06e423': 'left',
  '16f497': 'right',
  '068dad': 'left',
  d655d1: 'left',
  '510119': 'right',
  f29375: 'left',
  '83816d': 'right',
  '4238c3': 'left',
  cb603c: 'left',
  '595d20': 'right',
}
const socialFocus: Record<string, string> = {
  ebfcf3: '50% 29%',
  '16f497': '50% 0%',
  '4114b9': '50% 0%',
  '7c0e37': '49% 60%',
  '9ba533': '51% 7%',
  '5b04c8': '48% 0%',
  '5ec2d4': '50% 0%',
}
const dir = '.cache/web'
const asset = (path: string) => readFileSync(dir + '/' + path)
async function icons() {
  const svg = readFileSync('packages/design-system/sol-mar.svg')
  put(dir + '/favicon.svg', svg)
  const raster = (w: number) => sharp(svg, { density: 720 }).resize(w, w).png().toBuffer()
  for (const [name, size] of [
    ['favicon-96', 96],
    ['apple-touch-icon', 180],
    ['icon-512', 512],
  ] as const)
    put(dir + '/' + name + '.png', await raster(size))
  const sizes = [16, 32, 48]
  const header = Buffer.alloc(6 + 16 * sizes.length)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(sizes.length, 4)
  const images = [header]
  let offset = header.length
  for (const [i, size] of sizes.entries()) {
    const png = await raster(size),
      pos = 6 + 16 * i
    header[pos] = header[pos + 1] = size
    header.writeUInt16LE(1, pos + 4)
    header.writeUInt16LE(32, pos + 6)
    header.writeUInt32LE(png.length, pos + 8)
    header.writeUInt32LE(offset, pos + 12)
    images.push(png)
    offset += png.length
  }
  put(dir + '/favicon.ico', Buffer.concat(images))
}

export type SocialImage = { path: string; alt: string }
export async function buildSocial() {
  await icons()
  const list = edition().map(forWeb)
  const logo = readFileSync('packages/design-system/verao-sc.svg', 'utf8')
    .replace('#003957', '#fff')
    .replaceAll('#ffbc05', '#ffda35')
  const font = asset('fonts/titulos.woff2').toString('base64')
  const template = `<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><style>
    @font-face{font-family:Display;src:url(data:font/woff2;base64,${font});font-weight:200 800}
    *{box-sizing:border-box}body{margin:0;width:1200px;height:630px;background:linear-gradient(145deg,#003557,#00acc1);text-align:center;font-family:Display,sans-serif;color:white}
    img,main{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
    main{background:linear-gradient(#00223ee6,transparent 29%,transparent 43%,#001a35d9 84%,#001c35f5)}
    header svg{margin-top:38px;width:302px;filter:drop-shadow(0 3px 10px #001d3777)}
    header[class]{padding:0 46px}header[class] svg{width:245px}
    header.left{text-align:left}header.right{text-align:right}
    article{position:absolute;bottom:72px;width:100%}
    h1{margin:0 auto 12px;max-width:608px;text-wrap:balance;font-size:72px;line-height:.99;font-weight:800;letter-spacing:-.04em;text-shadow:0 3px 18px #001d3799}
    b{display:inline-flex;align-items:center;gap:10px;border-radius:48px;background:#ffda35;color:#002d4a;padding:7px 24px;font-size:28px;font-weight:750}
    footer svg{position:absolute;bottom:0;left:0;width:100%}
    </style><body><img alt=""><main><header>${logo}</header><article><h1></h1><b></b></article>
    <footer><svg viewBox="0 0 1200 62"><path fill="#00c8c8" d="M0 9C355 103 875 -38 1200 24V63H0Z"/><path fill="#027ba7" d="M0 31C290 95 904 -23 1200 37V63H0Z"/><path d="M0 3C349 92 856 -44 1200 19" fill="none" stroke="#fff" stroke-width="4"/></svg></footer></main></body></html>`
  const result: Record<string, SocialImage> = {}
  const old = json('.cache/social.json', {})
  const chrome = await chromium.launch(browserOptions())
  try {
    const page = await chrome.newPage({ viewport: { width: 1200, height: 630 } })
    await page.setContent(template)
    async function draw(key: string, place: Place, general = false) {
      const pic = place.photos[0]
      const name = general
        ? 'Férias em família'
        : place.name.replace('Parque Aquático ', '').replace('Hotel Fazenda ', '')
      const city = general ? 'Santa Catarina' : place.city + ' · SC'
      const image = pic ? asset(media(pic, 1440).slice(1)) : undefined
      const pos = pic ? socialFocus[pic.hash.slice(0, 6)] || position(pic) : 'center'
      const corner = pic && socialCorner[pic.hash.slice(0, 6)]
      const fingerprint = sha(JSON.stringify([template, name, city, pos, corner, image && sha(image)]))
      const prev = old[key]
      if (
        prev?.fingerprint === fingerprint &&
        prev.path?.startsWith('/social/') &&
        existsSync(dir + prev.path) &&
        sha(readFileSync(dir + prev.path)) === prev.hash
      ) {
        result[key] = prev
        return
      }
      const src = image ? 'data:image/webp;base64,' + image.toString('base64') : ''
      await page.evaluate(
        async ({ name, city, pos, src, corner }) => {
          const header = document.querySelector('header')!
          if (corner) header.className = corner
          else header.removeAttribute('class')
          const img = document.querySelector('img')!
          img.hidden = !src
          if (src) {
            img.src = src
            img.style.objectPosition = pos
            await img.decode()
          }
          const h = document.querySelector('h1')!
          h.textContent = name
          document.querySelector('b')!.textContent = city
          h.style.fontSize = '72px'
          await document.fonts.ready
          let size = 72
          while ((h.scrollWidth > 608 || h.offsetHeight > 138) && size > 35)
            h.style.fontSize = --size + 'px'
          if (h.scrollWidth > 608 || h.offsetHeight > 138) throw Error('Rever título social ' + name)
        },
        { name, city, pos, src, corner },
      )
      const frame = await page.screenshot()
      let jpg = await sharp(frame).jpeg({ quality: 87, mozjpeg: true }).toBuffer()
      if (jpg.length > 520000) jpg = await sharp(frame).jpeg({ quality: 74, mozjpeg: true }).toBuffer()
      if (jpg.length >= 600000) throw Error('Prévia acima do limite ' + key)
      const hash = sha(jpg)
      const path = '/social/' + key + '-' + hash.slice(0, 12) + '.jpg'
      put(dir + path, jpg)
      const card = {
        path,
        hash,
        fingerprint,
        alt: 'Verão SC · ' + name + ' em ' + city + (pic ? ' — ' + pic.alt : ''),
      }
      result[key] = card
    }
    await draw('inicio', coverForHome(list), true)
    for (const d of list) await draw(d.id, d)
    const used = new Set(Object.values(result).map((v) => v.path))
    for (const f of readdirSync(dir + '/social'))
      if (/^[a-z0-9_-]+\.jpg$/.test(f) && !used.has('/social/' + f)) unlinkSync(dir + '/social/' + f)
    put('.cache/social.json', result)
  } finally {
    await chrome.close()
  }
}
