import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, copyFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { json, put, secret, dest, vault, safe } from './io.ts'
import { intake, discover, extract, cleanLink } from './intake.ts'
import { bio } from './bio.ts'
import { rows } from './research.ts'
import { catalog, ed, verify, schema, link } from '../schemas/catalog.ts'
import { inventory, rank, contacts, analyzeVideo } from './research.ts'
import { draftPhoto, importDraft, importBatch } from './editor.ts'
import { compareCovers } from './cover-audit.ts'
import { portfolio } from './portfolio.ts'
import { hosting } from '../publishing/hosting.ts'
import { videoCheck } from './video-check.ts'
import { assets } from './assets.ts'
import { pdf } from '../../apps/magazine/build.ts'
import { variants, issuePath } from '../schemas/issues.ts'
import { allIssues } from '../../apps/magazine/variants.ts'
import { listingPaths } from '../../apps/web/src/pagination.ts'
import { audit } from './audit.ts'
import { serve } from './server.ts'
import { rev, snapshot, approve, deploy, originStatus, capabilities } from '../publishing/release.ts'
const [op = 'doctor', ...args] = process.argv.slice(2)
const flag = (k: string) => args.includes(k)
const get = (k: string) => args[args.indexOf(k) + 1]
const urls = args.filter((x) => /^https\\?:\/\//.test(x))
const id = args[0]
const out = (x: any) => console.log(JSON.stringify(x, null, 2))
if (flag('--public')) process.env.VERAO_RELEASE = '1'
const ids = flag('--all') ? ed('site').ids : [id]
const dynamic = (s: string) => flag('--browser') || s === 'beto-carrero-world'
function validate() {
  for (const k of ['site', 'geral', 'parques']) catalog(k)
}
async function buildWeb() {
  await allIssues()
  const links = [
    '/',
    ...listingPaths(catalog()),
    '/roteiros/',
    '/guias/',
    '/sobre/',
    ...catalog().map(link),
  ]
  put(
    '.cache/web/sitemap.xml',
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      links.map((k) => '<url><loc>https://veraosc.com.br' + k + '</loc></url>').join('') +
      '</urlset>',
  )
  put(
    '.cache/web/robots.txt',
    process.env.VERAO_RELEASE === '1'
      ? 'User-agent: *\nAllow: /\nSitemap: https://veraosc.com.br/sitemap.xml\n'
      : 'User-agent: *\nDisallow: /\n',
  )
  for (const [folder, slug] of [
    ['@fontsource-variable/plus-jakarta-sans', 'jakarta'],
    ['@fontsource/dm-serif-display', 'serif'],
    ['@fontsource-variable/bricolage-grotesque', 'display'],
  ])
    copyFileSync('node_modules/' + folder + '/LICENSE', '.cache/web/fonts/' + slug + '-license.txt')
  execFileSync(process.execPath, ['node_modules/astro/bin/astro.mjs', 'build', '--root', 'apps/web'], {
    env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
    stdio: 'inherit',
  })
}
async function run() {
  mkdirSync(vault, { recursive: true })
  if (op === 'capas')
    return compareCovers(id, flag('--anterior') ? get('--anterior') : undefined, flag('--pdf'))
  if (op === 'perfis') return portfolio(id)
  if (op === 'hosting') return hosting()
  if (op === 'doctor') {
    validate()
    return {
      node: process.version,
      private: vault,
      counts: ['site', 'geral', 'parques'].map((k) => [k, ed(k).ids.length]),
      tools: ['git', 'ffmpeg', 'pnpm'].map((c) => {
        try {
          execFileSync(
            c === 'pnpm' && process.platform === 'win32' ? 'where' : c,
            c === 'pnpm' && process.platform === 'win32'
              ? ['pnpm']
              : [c === 'ffmpeg' ? '-version' : '--version'],
            { stdio: 'ignore' },
          )
          return [c, true]
        } catch {
          return [c, false]
        }
      }),
      whisper: !!process.env.WHISPER_BIN,
    }
  }
  const checkBio = (id: string, observed?: string[]) =>
    bio(
      id,
      rows(id),
      (url) => extract(url, dynamic(id)),
      observed,
      flag('--faltam') ? Number(get('--faltam')) : undefined,
    )
  if (op === 'bio') {
    if (flag('--all') && urls.length) throw Error('Registre links observados por unidade.')
    const result = []
    for (const key of ids) result.push(await checkBio(safe(key), urls.map(cleanLink)))
    return result
  }
  if (op === 'add' || (op === 'prepare' && urls.length)) {
    const key = intake(urls, flag('--id') ? get('--id') : undefined)
    const fresh = await discover(key, dynamic(key))
    out(fresh)
    const profile = await checkBio(key)
    const result = inventory(key)
    if (
      !existsSync(dest(key) + 'index.json') ||
      op === 'add' ||
      fresh.results.some((x) => x.changed || x.erro)
    ) {
      put(secret(key) + '/task.json', {
        ...result,
        bio: profile.entries,
        pendencias: profile.issues,
        step:
          'Conferir fontes, fotos e draft.json. Executar pnpm guide integrar ' +
          key +
          ' --public para montar a revisão local.',
      })
      return { task: secret(key) + '/task.json', ...result }
    }
  }
  if (['inventory', 'discover', 'verify', 'editorial', 'media', 'refresh', 'video'].includes(op)) {
    const report = []
    for (const key of ids) {
      safe(key)
      if (op === 'discover' || op === 'refresh') {
        report.push(await discover(key, dynamic(key)))
        await checkBio(key)
      }
      if (op === 'inventory' || op === 'refresh') report.push(inventory(key))
      if (op === 'media') report.push({ id: key, ranking: await rank(key) })
      if (op === 'video') report.push(analyzeVideo(key))
      if (op === 'verify' || op === 'editorial') {
        const d = verify(schema.parse(json(dest(key) + 'index.json')))
        report.push({
          id: key,
          photos: d.photos.length,
          editions: ['site', 'geral', 'parques'].filter((k) => ed(k).ids.includes(key)),
          ...(op === 'editorial' ? { story: d.story, title: d.title, tip: d.tip, note: d.note } : {}),
        })
      }
    }
    return report
  }
  if (op === 'photo') return draftPhoto(id, args[1], args[2], args[3])
  if (op === 'import') return importDraft(id, args.slice(1))
  if (op === 'check-videos') return videoCheck(id && id !== '--all' ? safe(id) : undefined)
  if (op === 'contacts') return contacts(id, flag('--record') ? get('--record') : undefined)
  if (['build:web', 'build:pdf', 'prepare', 'integrar'].includes(op)) {
    const imported =
      op === 'integrar'
        ? await importBatch(
            args.filter((v) => !v.startsWith('--')),
            flag('--so-site') ? ['site'] : ['auto'],
          )
        : undefined
    validate()
    for (const entry of imported || []) {
      inventory(entry.id)
      await rank(entry.id)
    }
    await assets()
    if (op === 'build:pdf')
      return pdf(
        flag('--edition') ? get('--edition') : 'geral',
        flag('--perfil') ? safe(get('--perfil')) : undefined,
      )
    await buildWeb()
    if (op === 'prepare' || imported) {
      const report = await snapshot()
      const panel = portfolio(report.review)
      if (!imported) return report
      const jobs = variants()
      const profiles = imported.map((item) => ({
        imported: item,
        profile: '/' + item.id + '/',
        personal: jobs
          .filter((v) => v.id === item.id)
          .map((v) => '/guias/' + issuePath(v.kind, v.id) + '.pdf'),
      }))
      return { ...report, ...(profiles.length === 1 ? profiles[0] : { profiles }), panel: panel.file }
    }
    return { dir: resolve('dist') }
  }
  if (op === 'audit') {
    const r = id ? rev(id) : null
    return audit(r?.files || 'dist', r?.folder || '.review')
  }
  if (op === 'preview') {
    const r = rev(id)
    const server = await serve(r.files, Number(process.env.PORT || 4321))
    console.log(server.url + ' · ' + r.id)
    return json(r.folder + '/audit.json')
  }
  if (op === 'origin') return flag('--details') ? capabilities() : { active: originStatus() }
  if (op === 'approve') return approve(id, args[1])
  if (op === 'publish' || op === 'rollback')
    return deploy(id, op === 'rollback', flag('--dry-run'), flag('--whole-files'))
  throw Error('Comando desconhecido. Consulte o README.')
}
run()
  .then(out)
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
