import { catalog } from '../schemas/catalog.ts'
import { publicURL } from './intake.ts'
import { put, secret, today } from './io.ts'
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
    for (const [index, t] of (d.details || []).entries()) {
      if (!t.clip) continue
      const url = t.clip
      try {
        const r = await fetch(await publicURL(url), {
          // Um HEAD pode responder 200 mesmo quando o player recebe 403.
          headers: { Range: 'bytes=0-1', Referer: 'https://veraosc.com.br/' },
          redirect: 'error',
          signal: AbortSignal.timeout(12000),
        })
        await r.body?.cancel()
        const mime = r.headers.get('content-type') || ''
        if (!r.ok || !/^video\/mp4\b/i.test(mime)) throw Error('MP4 ' + r.status + ' ' + mime)
        const row = { id: d.id, url, title: t.title, mime, date: today() }
        put(secret(d.id) + '/clip-' + (index + 1) + '.json', row)
        results.push(row)
      } catch (e) {
        results.push({ id: d.id, url, error: String(e) })
      }
    }
  }
  return results
}
