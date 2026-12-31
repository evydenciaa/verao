import { existsSync, readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs'
import { dirname, resolve, relative } from 'node:path'
import { homedir } from 'node:os'
import { createHash } from 'node:crypto'
export const root = process.cwd(),
  vault = resolve(process.env.VERAO_PRIVATE || resolve(homedir(), '.verao-sc'))
if (!relative(root, vault).startsWith('..') && !/^[A-Za-z]:/.test(relative(root, vault)))
  throw Error('Use um diretório privado fora do Git.')
export const sha = (s: Buffer | string) => createHash('sha256').update(s).digest('hex')
export const json = (p: string, fallback?: any) =>
  existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : fallback
export function put(p: string, x: any) {
  mkdirSync(dirname(p), { recursive: true })
  const tmp = p + '.' + process.pid + '.tmp'
  writeFileSync(tmp, typeof x === 'string' || Buffer.isBuffer(x) ? x : JSON.stringify(x, null, 2) + '\n')
  renameSync(tmp, p)
}
export function safe(s: string) {
  if (!/^[a-z0-9][a-z0-9_-]{0,100}$/i.test(s)) throw Error('Identificador inválido')
  return s
}
export const dest = (s: string) => 'content/destinations/' + safe(s) + '/'
export const secret = (id: string) => resolve(vault, 'destinations', safe(id))
export const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())
export const browserOptions = () =>
  process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')
      ? { channel: 'chrome' }
      : {}
