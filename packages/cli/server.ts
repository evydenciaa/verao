import { createGzip } from 'node:zlib'
import { createServer } from 'node:http'
import { createReadStream, statSync } from 'node:fs'
import { resolve, relative, extname } from 'node:path'
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
  '.xml': 'application/xml',
}
export async function serve(folder: string, port = 0) {
  const root = resolve(folder)
  const server = createServer((req, res) => {
    try {
      const name = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname)
      const path = resolve(root, '.' + name + (name.endsWith('/') ? 'index.html' : ''))
      if (relative(root, path).startsWith('..') || !mime[extname(path)] || !statSync(path).isFile())
        throw Error()
      const compress =
        /gzip/.test(req.headers['accept-encoding'] || '') && /\.(html|css|js|svg|xml)$/.test(path)
      res.writeHead(200, {
        'Content-Type': mime[extname(path)],
        'Cache-Control': 'no-store',
        ...(compress
          ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' }
          : { 'Content-Length': statSync(path).size }),
        'X-Content-Type-Options': 'nosniff',
      })
      if (req.method === 'HEAD') res.end()
      else if (compress) createReadStream(path).pipe(createGzip()).pipe(res)
      else createReadStream(path).pipe(res)
    } catch {
      res.writeHead(404)
      res.end('Página não encontrada')
    }
  })
  await new Promise<void>((ok, bad) => {
    server.once('error', bad)
    server.listen(port, '127.0.0.1', ok)
  })
  return { server, url: 'http://127.0.0.1:' + (server.address() as any).port }
}
