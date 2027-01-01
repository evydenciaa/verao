import { catalog } from '../schemas/catalog.ts'
import { publicURL } from './intake.ts'
import { put, secret, today } from './io.ts'
// Alguns destinos redirecionam para uma URL de curta duração na CDN.
// Valide cada salto e guarde apenas o endereço estável da publicação.
async function probeClip(url: string) {
  let link = url
  for (let i = 0; i < 5; i++) {
    const r = await fetch(await publicURL(link), {
      headers: { Range: 'bytes=0-1', Referer: 'https://veraosc.com.br/' },
      redirect: 'manual',
      signal: AbortSignal.timeout(12000),
    })
    await r.body?.cancel()
    const next = r.headers.get('location')
    if (!next || ![301, 302, 303, 307, 308].includes(r.status)) return r
    link = new URL(next, link).href
  }
  throw Error('Redirecionamentos em excesso no vídeo')
}
export async function videoCheck(only?: string) {
  const places = catalog().filter((d) => !only || d.id === only)
  const list = places
    .filter((d) => d.video)
    .flatMap((d) => [
      { id: d.id, video: d.video, main: true },
      ...(d.details || [])
        .filter((t) => t.video)
        .map((t) => ({ id: d.id, video: t.video!, main: false })),
    ])
  const results: any[] = []
  for (const d of list) {
    const url = 'https://www.youtube.com/watch?v=' + d.video
    try {
      const res = await fetch(
        'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(url),
        { signal: AbortSignal.timeout(12000) },
      )
      if (!res.ok) throw Error('YouTube ' + res.status)
      const body: any = await res.json()
      const row = {
        id: d.id,
        url,
        title: body.title,
        author: body.author_name,
        channel: body.author_url,
        date: today(),
      }
      put(secret(d.id) + (d.main ? '/youtube.json' : '/youtube-' + d.video + '.json'), row)
      results.push(row)
    } catch (e) {
      results.push({ id: d.id, url, error: String(e) })
    }
  }
  // Os clipes ficam no site do destino. Conferir a resposta sem baixar o filme.
  for (const d of places) {
    for (const [index, t] of [d, ...(d.details || [])].entries()) {
      if (!t.clip) continue
      const url = t.clip
      try {
        const r = await probeClip(url)
        const mime = r.headers.get('content-type') || ''
        if (!r.ok || !/^video\/mp4\b/i.test(mime)) throw Error('MP4 ' + r.status + ' ' + mime)
        const row = { id: d.id, url, title: index ? t.title : d.caption, mime, date: today() }
        put(secret(d.id) + '/clip-' + index + '.json', row)
        results.push(row)
      } catch (e) {
        results.push({ id: d.id, url, error: String(e) })
      }
    }
  }
  return results
}
