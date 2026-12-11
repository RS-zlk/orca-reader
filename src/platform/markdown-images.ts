import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { readFile, readdir, realpath, stat } from 'node:fs/promises'
import path from 'node:path'

const extensions: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.svg': 'image/svg+xml' }
const allowedMimes = new Set(Object.values(extensions))
const ignored = new Set(['node_modules', '.git', '.orca', 'dist', 'build', '.next', '.cache', 'vendor'])
const cache = new Map<string, { bytes: Buffer; mime: string; cachedAt: number }>()
const limit = 8 * 1024 * 1024
const inflight = new Map<string, Promise<{ bytes: Buffer; mime: string }>>()
const scans = new Map<string, { expires: number; promise: Promise<Map<string, string[]>> }>()
const fileKeys = new Map<string, { mtime: number; size: number; key: string }>()


export function isPublicAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b, c] = ip.split('.').map(Number) as [number, number, number, number]
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 || (b === 0 && c === 0) || (b === 0 && c === 2))) || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0 && c === 113) || (a === 100 && b >= 64 && b <= 127))
  }
  if (isIP(ip) !== 6) return false
  const lower = ip.toLowerCase()
  if (lower.startsWith('::ffff:')) {
    const suffix = lower.slice(7)
    if (isIP(suffix) === 4) return isPublicAddress(suffix)
    const parts = suffix.split(':')
    if (parts.length === 2) { const n = parseInt(parts[0]!, 16) * 65536 + parseInt(parts[1]!, 16); return isPublicAddress(`${n >>> 24}.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`) }
    return false
  }
  // Limit to global unicast. This also rejects unspecified, loopback, ULA,
  // link-local, multicast, IPv4-compatible and transition prefixes.
  return /^[23][0-9a-f]{0,3}:/.test(lower) && !lower.startsWith('2001:db8:') && !lower.startsWith('2002:') && !lower.startsWith('2001:0:')
}

export function sanitizeSvg(bytes: Buffer): Buffer {
  if (bytes.length > 1024 * 1024) throw new Error('SVG too large')
  let svg = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '')
  svg = svg.replace(/^\s*<\?xml\s+[^?]*\?>/, '')
  if (/<!ENTITY/i.test(svg)) throw new Error('SVG entities forbidden')
  svg = svg.replace(/^\s*<!DOCTYPE\s+svg(?:\s+(?:PUBLIC|SYSTEM)\s+(?:"[^"]*"|'[^']*')(?:\s+(?:"[^"]*"|'[^']*'))?)?\s*>/i, '')
  svg = svg.replace(/<style(\s[^>]*)?><!\[CDATA\[([\s\S]*?)\]\]><\/style\s*>/gi, '<style$1>$2</style>')
  const elements = new Set('svg g defs title desc rect circle ellipse line polyline polygon path text tspan lineargradient radialgradient stop clippath mask symbol marker use style filter feflood fegaussianblur feoffset feblend fecomposite femerge femergenode fecolormatrix'.split(' '))
  const attrs = new Set('xmlns width height viewbox version role aria-label id x y x1 y1 x2 y2 cx cy r rx ry d points fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-dasharray opacity transform gradientunits gradienttransform offset stop-color stop-opacity font-family font-size font-weight text-anchor dominant-baseline mask clip-path preserveaspectratio class textlength lengthadjust filter marker-start marker-mid marker-end markerwidth markerheight refx refy orient markerunits href xlink:href xmlns:xlink style'.split(' '))
  const stack: Array<{ name: string; keep: boolean }> = []
  let output = '', cursor = 0, rootSeen = false, rootClosed = false
  const validText = (text: string): boolean => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text) && !/&(?!(?:amp|lt|gt|quot|apos|#[0-9]+|#x[0-9a-fA-F]+);)/.test(text)
  const safeCss = (css: string): string => {
    if (/[\\&<>]|@|(?:url\s*\(|expression\s*\(|behavior\s*:|-moz-binding)/i.test(css)) return ''
    return css
  }
  while (cursor < svg.length) {
    const next = svg.indexOf('<', cursor)
    const text = svg.slice(cursor, next < 0 ? svg.length : next)
    if (!validText(text) || ((!stack.length || rootClosed) && text.trim())) throw new Error('Invalid SVG text')
    if (stack.length && stack.every(item => item.keep)) output += stack[stack.length - 1]?.name.toLowerCase() === 'style' ? safeCss(text) : text
    if (next < 0) break
    if (svg.startsWith('<!--', next)) {
      const end = svg.indexOf('-->', next + 4)
      if (end < 0 || svg.slice(next + 4, end).includes('--')) throw new Error('Invalid SVG comment')
      cursor = end + 3; continue
    }
    let end = next + 1, quote = ''
    for (; end < svg.length; end++) {
      const ch = svg[end]!
      if (quote) { if (ch === quote) quote = '' }
      else if (ch === '"' || ch === "'") quote = ch
      else if (ch === '>') break
      else if (ch === '<') throw new Error('Invalid SVG tag')
    }
    if (end === svg.length || quote) throw new Error('Invalid SVG tag')
    const tag = svg.slice(next + 1, end)
    const closing = /^\/([A-Za-z][\w.-]*)\s*$/.exec(tag)
    if (closing) {
      const current = stack.pop()
      if (!current || current.name !== closing[1]) throw new Error('Invalid SVG nesting')
      if (current.keep && stack.every(item => item.keep)) output += `</${current.name}>`
      if (!stack.length) rootClosed = true
      cursor = end + 1; continue
    }
    const open = /^([A-Za-z][\w.-]*)([\s\S]*)$/.exec(tag)
    if (!open || rootClosed) throw new Error('Invalid SVG element')
    const name = open[1]!, nameLower = name.toLowerCase()
    if (!rootSeen) { if (nameLower !== 'svg') throw new Error('SVG root required'); rootSeen = true }
    const selfClosing = /\/\s*$/.test(open[2]!)
    let rest = open[2]!.replace(/\/\s*$/, ''), safeAttrs = ''
    const seen = new Set<string>()
    while (rest.trim()) {
      const attr = /^\s+([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(rest)
      if (!attr) throw new Error('Invalid SVG attribute')
      rest = rest.slice(attr[0].length)
      const key = attr[1]!, lower = key.toLowerCase(), value = attr[2] ?? attr[3] ?? ''
      if (seen.has(lower) || !validText(value) || value.includes('<')) throw new Error('Invalid SVG attribute')
      seen.add(lower)
      if (!attrs.has(lower) || /^on/i.test(lower) || /(?:javascript\s*:|data\s*:|https?\s*:|\\)/i.test(value) && lower !== 'xmlns' && lower !== 'xmlns:xlink') continue
      if ((lower === 'href' || lower === 'xlink:href') && !/^#[A-Za-z_][\w.:-]*$/.test(value)) continue
      if (lower === 'xmlns:xlink' && value !== 'http://www.w3.org/1999/xlink') continue
      if (value.includes('&') && !['aria-label'].includes(lower)) continue
      if (lower === 'style' && !safeCss(value)) continue
      if (/url\s*\(/i.test(value) && !/^(?:url\(#[A-Za-z_][\w.:-]*\))$/.test(value)) continue
      if (value.includes('&') && !/^(?:&(?:amp|lt|gt|quot|apos|#[0-9]+|#x[0-9a-fA-F]+);|[^&])*$/.test(value)) continue
      if (lower === 'xmlns' && value !== 'http://www.w3.org/2000/svg') throw new Error('Invalid SVG namespace')
      safeAttrs += ` ${key}="${value.replace(/"/g, '&quot;')}"`
    }
    const keep = elements.has(nameLower) && stack.every(item => item.keep)
    if (keep) output += `<${name}${safeAttrs}${selfClosing ? '/>' : '>'}`
    if (!selfClosing) stack.push({ name, keep })
    else if (!stack.length) rootClosed = true
    cursor = end + 1
  }
  if (!rootSeen || !rootClosed || stack.length) throw new Error('Invalid SVG document')
  return Buffer.from(output)
}

function inside(root: string, file: string): boolean {
  const rel = path.relative(root, file)
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel)
}

async function localImage(src: string, docKey: string | undefined, focus: string | null, roots: string[], dependencies: ImageTestDependencies): Promise<{ bytes: Buffer; mime: string }> {
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(src)) throw new Error('Unsupported image URL')
  let decoded: string
  try { decoded = decodeURIComponent(src.split(/[?#]/, 1)[0]!) } catch { throw new Error('Invalid image URL encoding') }
  if (!decoded || decoded.includes('\0') || path.isAbsolute(decoded)) throw new Error('Invalid image path')
  const canonicalRoots = (await Promise.all(roots.map(root => realpath(root).catch(() => '')))).filter(Boolean)
  const ordered = [...new Set([focus ? await realpath(focus).catch(() => '') : '', ...canonicalRoots])].filter(root => canonicalRoots.includes(root))
  let matched: string[] = []
  if (docKey) {
    const scanKey = JSON.stringify(ordered)
    let scan = scans.get(scanKey)
    if (!scan || scan.expires < Date.now()) {
      const promise = (async () => {
        const found = new Map<string, string[]>()
        let scanned = 0
        async function walk(dir: string, depth: number): Promise<void> {
          if (depth > 5 || scanned >= 5000) return
          dependencies.onScanDirectory?.(dir)
          const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
          for (const entry of entries) {
            if (++scanned > 5000) break
            const full = path.join(dir, entry.name)
            if (entry.isDirectory() && !entry.name.startsWith('.') && !ignored.has(entry.name)) await walk(full, depth + 1)
            else if (entry.isFile() && /\.(?:md|markdown|mdx|txt)$/i.test(entry.name)) {
              const info = await stat(full).catch(() => null)
              if (!info || info.size > 4 * 1024 * 1024) continue
              let cached = fileKeys.get(full)
              if (!cached || cached.mtime !== info.mtimeMs || cached.size !== info.size) {
                dependencies.onHashDocument?.(full)
                const text = await readFile(full, 'utf8').catch(() => null)
                if (text === null) continue
                const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
                let hash = 0x811c9dc5
                for (let i = 0; i < normalized.length; i++) {
                  hash = Math.imul(hash ^ normalized.charCodeAt(i), 0x01000193)
                  if (i > 0 && i % 65536 === 0) await new Promise<void>(resolve => setImmediate(resolve))
                }
                cached = { mtime: info.mtimeMs, size: info.size, key: `md:${normalized.length.toString(36)}:${(hash >>> 0).toString(36)}` }
                fileKeys.set(full, cached)
                if (fileKeys.size > 5000) fileKeys.delete(fileKeys.keys().next().value!)
              }
              found.set(cached.key, [...(found.get(cached.key) ?? []), dir])
            }
          }
        }
        for (const root of ordered) await walk(root, 0)
        return found
      })()
      scan = { expires: Number.POSITIVE_INFINITY, promise }
      scans.set(scanKey, scan)
      const currentScan = scan
      void promise.then(() => { currentScan.expires = Date.now() + 5000 }, () => {
        if (scans.get(scanKey) === currentScan) scans.delete(scanKey)
      })
      if (scans.size > 32) scans.delete(scans.keys().next().value!)
    }
    matched = (await scan.promise).get(docKey) ?? []
  }
  for (const dir of [...new Set([...matched, ...ordered])]) {
    const resolved = await realpath(path.resolve(dir, decoded)).catch(() => '')
    if (!resolved || !canonicalRoots.some(root => inside(root, resolved))) continue
    const mime = extensions[path.extname(resolved).toLowerCase()]
    if (!mime) continue
    const info = await stat(resolved).catch(() => null)
    if (!info?.isFile() || info.size > (mime === 'image/svg+xml' ? 1024 * 1024 : 16 * 1024 * 1024)) continue
    let bytes: Buffer = await (dependencies.readImage ?? readFile)(resolved)
    if (mime === 'image/svg+xml') bytes = sanitizeSvg(bytes)
    return { bytes, mime }
  }
  throw new Error('Image not found in workspace')
}

export async function validateImageTarget(urlString: string, resolver: (host: string) => Promise<Array<{ address: string; family: number }>> = host => lookup(host, { all: true, verbatim: true })): Promise<{ url: URL; address: string; family: number }> {
  const url = new URL(urlString)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hostname.toLowerCase() === 'localhost' || url.hostname.toLowerCase().endsWith('.localhost')) throw new Error('Unsafe image URL')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const addresses = isIP(host) ? [{ address: host, family: isIP(host) }] : await resolver(host)
  const fakeIp = (address: string): boolean => /^198\.(?:18|19)\./.test(address) && isIP(address) === 4
  if (!addresses.length || addresses.some(item => !isPublicAddress(item.address) && !(!isIP(host) && fakeIp(item.address)))) throw new Error('Unsafe image host')
  return { url, ...addresses[0]! }
}

export function resolveImageRedirect(current: string, location: string, redirects: number): string {
  if (!location || redirects >= 3) throw new Error('Too many redirects')
  return new URL(location, current).href
}

type ImageTestDependencies = {
  resolver?: (host: string) => Promise<Array<{ address: string; family: number }>>
  request?: typeof httpRequest
  readImage?: (file: string) => Promise<Buffer>
  timeoutMs?: number
  onScanDirectory?: (dir: string) => void
  onHashDocument?: (file: string) => void
}

async function remoteImage(urlString: string, dependencies: ImageTestDependencies, redirects = 0, deadline = Date.now() + (dependencies.timeoutMs ?? 10000)): Promise<{ bytes: Buffer; mime: string }> {
  const remaining = deadline - Date.now()
  if (remaining <= 0) throw new Error('Image request timed out')
  let timer: ReturnType<typeof setTimeout> | undefined
  const target = await Promise.race([
    validateImageTarget(urlString, dependencies.resolver),
    new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Image request timed out')), remaining) })
  ]).finally(() => { if (timer) clearTimeout(timer) })
  const { url } = target
  const selected = target
  return new Promise((resolve, reject) => {
    const request = (dependencies.request ?? (url.protocol === 'https:' ? httpsRequest : httpRequest))(url, { lookup: (_host, options, callback) => {
      if (options.all) callback(null, [selected])
      else callback(null, selected.address, selected.family)
    } }, response => {
      const status = response.statusCode ?? 0
      if (status >= 300 && status < 400) {
        const location = response.headers.location
        response.resume()
        try { void remoteImage(resolveImageRedirect(url.href, location ?? '', redirects), dependencies, redirects + 1, deadline).then(resolve, reject) }
        catch (error) { reject(error) }
        return
      }
      const mime = (response.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase()
      const max = mime === 'image/svg+xml' ? 1024 * 1024 : limit
      if (status !== 200 || !allowedMimes.has(mime) || Number(response.headers['content-length'] ?? 0) > max) { response.destroy(); reject(new Error('Invalid image response')); return }
      const chunks: Buffer[] = []; let size = 0
      response.on('data', (chunk: Buffer) => { size += chunk.length; if (size > max) response.destroy(new Error('Image too large')); else chunks.push(chunk) })
      response.on('error', reject)
      response.on('end', () => { try { const bytes = Buffer.concat(chunks); resolve({ bytes: mime === 'image/svg+xml' ? sanitizeSvg(bytes) : bytes, mime }) } catch (error) { reject(error) } })
    })
    const timeout = setTimeout(() => request.destroy(new Error('Image request timed out')), Math.max(1, deadline - Date.now()))
    request.on('close', () => clearTimeout(timeout))
    request.on('error', reject)
    request.end()
  })
}

export async function readMarkdownImageChunk(input: { src: string; docKey?: string; offset?: number; length?: number }, focus: string | null, roots: string[], dependencies: ImageTestDependencies = {}): Promise<{ base64: string; mime: string; totalBytes: number; nextOffset: number; done: boolean }> {
  if (typeof input.src !== 'string' || input.src.length > 8192) throw new Error('Invalid image source')
  const isRemote = /^https?:/i.test(input.src)
  const key = isRemote ? JSON.stringify(['remote', input.src]) : JSON.stringify([input.src, input.docKey, focus, roots])
  const ttlMs = isRemote ? 60_000 : 5_000
  let entry = cache.get(key)
  if (entry && !input.offset && Date.now() - entry.cachedAt > ttlMs) { cache.delete(key); entry = undefined }
  if (!entry) {
    let pending = inflight.get(key)
    if (!pending) {
      pending = /^https?:/i.test(input.src) ? remoteImage(input.src, dependencies) : localImage(input.src, input.docKey, focus, roots, dependencies)
      inflight.set(key, pending)
      void pending.finally(() => { if (inflight.get(key) === pending) inflight.delete(key) }).catch(() => {})
    }
    entry = { ...await pending, cachedAt: Date.now() }
    cache.delete(key); cache.set(key, entry)
    let total = [...cache.values()].reduce((sum, item) => sum + item.bytes.length, 0)
    while (cache.size > 24 || total > 24 * 1024 * 1024) {
      const oldest = cache.keys().next().value!
      total -= cache.get(oldest)!.bytes.length
      cache.delete(oldest)
    }
  } else { cache.delete(key); cache.set(key, entry) }
  const offset = Number.isFinite(input.offset) ? Math.max(0, Math.floor(input.offset!)) : 0
  const length = Number.isFinite(input.length) ? Math.min(512 * 1024, Math.max(1, Math.floor(input.length!))) : 512 * 1024
  const end = Math.min(entry.bytes.length, offset + length)
  return { base64: entry.bytes.subarray(offset, end).toString('base64'), mime: entry.mime, totalBytes: entry.bytes.length, nextOffset: end, done: end >= entry.bytes.length }
}
