import { catalog } from '../schemas/catalog.ts'
import { put, secret, today } from './io.ts'
export async function videoCheck(only?: string) {
  const list = catalog()
    .filter((d) => d.video && (!only || d.id === only))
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
  return results
}
