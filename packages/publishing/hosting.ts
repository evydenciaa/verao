import { put, vault } from '../cli/io.ts'

const domain = 'veraosc.com.br'
const checks = [
  ['', 'NS'],
  ['', 'A'],
  ['', 'AAAA'],
  ['www.', 'A'],
  ['www.', 'AAAA'],
] as const
const types = { NS: 2, A: 1, AAAA: 28 }
async function query(url: string) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(9500),
    headers: { Accept: url.includes('registro.br') ? 'application/rdap+json' : 'application/dns-json' },
  })
  if (!response.ok) throw Error('HTTP ' + response.status)
  return response.json() as Promise<any>
}
export async function hosting() {
  const observed = new Date().toISOString()
  const registry = await query('https://rdap.registro.br/domain/' + domain)
    .then((body) => body.nameservers.map((n: any) => n.ldhName))
    .catch(() => null)
  const providers = await Promise.all(
    ['https://dns.google/resolve', 'https://cloudflare-dns.com/dns-query'].map(async (base) => {
      const values = await Promise.all(
        checks.map(async ([prefix, type]) => {
          const name = prefix + domain
          const data = await query(base + '?name=' + name + '&type=' + type)
            .then((b) =>
              b.Status === 0
                ? (b.Answer || []).filter((r: any) => r.type === types[type]).map((r: any) => r.data)
                : b.Status === 3
                  ? []
                  : null,
            )
            .catch(() => null)
          return { name, type, data }
        }),
      )
      return { resolver: new URL(base).host, values }
    }),
  )
  const summary = { observed, registry, providers }
  put(vault + '/hosting.json', summary)
  return summary
}
