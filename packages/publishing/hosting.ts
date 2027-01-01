import { Resolver } from 'node:dns/promises'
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
async function zone(server: string) {
  try {
    const address = (await new Resolver({ timeout: 2500, tries: 1 }).resolve4(server))[0]
    const resolver = new Resolver({ timeout: 3000, tries: 1 })
    resolver.setServers([address])
    // O proxy pode responder com endereços A em vez de expor o CNAME público.
    const [root, www, alias] = await Promise.all([
      resolver.resolve4(domain).catch(() => null),
      resolver.resolve4('www.' + domain).catch(() => null),
      resolver.resolveCname('www.' + domain).catch((err) => (err.code === 'ENODATA' ? [] : null)),
    ])
    return { server, root, www, alias }
  } catch {
    return { server, root: null, www: null, alias: null }
  }
}
async function probe(www: boolean) {
  const suffix = '/saude?via=verao'
  const url = 'https://' + (www ? 'www.' : '') + domain + suffix
  try {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(8500),
      redirect: 'manual',
      cache: 'no-store',
    })
    const pass = www
      ? r.status === 308 && r.headers.get('location') === 'https://' + domain + suffix
      : r.status === 200 && (await r.text()).trim() === 'ok'
    if (!r.bodyUsed) await r.body?.cancel()
    return { url, status: r.status, pass, cloudflare: r.headers.has('cf-ray') }
  } catch {
    return { url, status: null, pass: false, cloudflare: null }
  }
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
  const [authoritative, https] = await Promise.all([
    Promise.all(['adel.ns.cloudflare.com', 'craig.ns.cloudflare.com'].map(zone)),
    Promise.all([probe(false), probe(true)]),
  ])
  const summary = { observed, registry, providers, authoritative, https }
  put(vault + '/hosting.json', summary)
  return summary
}
