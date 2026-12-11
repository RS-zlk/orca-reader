import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, symlink, rm, readFile, realpath } from 'node:fs/promises'
import { createServer, request as httpRequest } from 'node:http'
import path from 'node:path'
import os from 'node:os'
import { docKeyForText } from '../shared/doc-key.ts'
import { isPublicAddress, readMarkdownImageChunk, sanitizeSvg, validateImageTarget, resolveImageRedirect } from '../src/platform/markdown-images.ts'

test('rejects private addresses, loopback and mapped IPv6', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.1.1', '::1', 'fc00::1', 'fe80::1', '::ffff:7f00:1']) assert.equal(isPublicAddress(ip), false, ip)
  assert.equal(isPublicAddress('8.8.8.8'), true)
})

test('each redirect target is resolved and checked for private DNS and prohibited schemes', async () => {
  const publicDns = async () => [{ address: '8.8.8.8', family: 4 }]
  const mixedDns = async () => [{ address: '8.8.8.8', family: 4 }, { address: '10.0.0.1', family: 4 }]
  assert.equal((await validateImageTarget('https://example.test/x', publicDns)).address, '8.8.8.8')
  await assert.rejects(validateImageTarget('https://example.test/x', mixedDns))
  for (const location of ['http://127.0.0.1/', 'file:///etc/passwd', 'https://user:pass@example.test/']) {
    const redirected = resolveImageRedirect('https://example.test/x', location, 0)
    await assert.rejects(validateImageTarget(redirected, publicDns))
  }
  assert.equal(resolveImageRedirect('https://example.test/a', '/next', 2), 'https://example.test/next')
  assert.throws(() => resolveImageRedirect('https://example.test/a', '/next', 3))
})

test('SVG removes active elements, event handlers and unsafe links', () => {
  assert.match(sanitizeSvg(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><text>ok</text></svg>')).toString(), /text/)
  const cleaned = sanitizeSvg(Buffer.from('<svg><script>alert(1)</script><foreignObject><text>bad</text></foreignObject><rect onload="x" fill="url(http://x)"/><a href="javascript:x"><text>bad</text></a><text>safe</text></svg>')).toString()
  assert.doesNotMatch(cleaned, /script|foreignObject|onload|javascript|http:\/\/x|bad/i)
  assert.match(cleaned, /<text>safe<\/text>/)
  for (const payload of ['<!DOCTYPE svg>', '<rect><text></rect>', '<x:script/>', '<rect id="a" id="b"/>']) assert.throws(() => sanitizeSvg(Buffer.from(`<svg>${payload}</svg>`)))
})

test('local image lookup respects document directory, chunks, path boundaries and schemes', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'orca-image-'))
  const outside = await mkdtemp(path.join(os.tmpdir(), 'orca-outside-'))
  try {
    await mkdir(path.join(root, 'docs'))
    const text = '# example'
    await writeFile(path.join(root, 'docs', 'doc.md'), text)
    const image = Buffer.alloc(600000, 42)
    await writeFile(path.join(root, 'docs', 'image.png'), image)
    await writeFile(path.join(outside, 'secret.png'), image)
    await symlink(path.join(outside, 'secret.png'), path.join(root, 'docs', 'link.png'))
    const input = { src: 'image.png', docKey: docKeyForText(text) }
    const first = await readMarkdownImageChunk(input, root, [root])
    assert.equal(Buffer.from(first.base64, 'base64').length, 512 * 1024)
    assert.equal(first.done, false)
    assert.ok(JSON.stringify(first).length < 1024 * 1024)
    const last = await readMarkdownImageChunk({ ...input, offset: first.nextOffset }, root, [root])
    assert.equal(last.done, true)
    assert.deepEqual(Buffer.concat([Buffer.from(first.base64, 'base64'), Buffer.from(last.base64, 'base64')]), image)
    for (const src of ['link.png', '../secret.png', 'file:///tmp/a.png', '//127.0.0.1/a.png', 'http://127.0.0.1/a.png', '%00.png', '%XX']) await assert.rejects(readMarkdownImageChunk({ src }, root, [root]))
  } finally { await rm(root, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true }) }
})

test('fake IP applies only to DNS names and documentation ranges are narrow', async () => {
  const fakeDns = async () => [{ address: '198.18.1.173', family: 4 }]
  assert.equal((await validateImageTarget('https://example.test/a', fakeDns)).address, '198.18.1.173')
  await assert.rejects(validateImageTarget('https://198.18.0.1/x.svg', fakeDns))
  for (const ip of ['198.51.5.5', '203.0.10.5', '192.0.10.5']) assert.equal(isPublicAddress(ip), true, ip)
  for (const ip of ['198.51.100.5', '203.0.113.5', '192.0.0.5', '192.0.2.5']) assert.equal(isPublicAddress(ip), false, ip)
})

test('scientific SVG keeps safe drawing content and removes active references', () => {
  const svg = '<!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><style><![CDATA[.a { fill: #fff; stroke: black }]]></style><symbol id="glyph"><path d="M0 0"/></symbol><use xlink:href="#glyph" style="fill:#ffffff"/><use href="https://evil/x.svg#a"/><rect fill="url(http://evil)" onload="x"/><text>&#8226; &#x2022;</text><script>alert(1)</script></svg>'
  const clean = sanitizeSvg(Buffer.from(svg)).toString()
  for (const value of ['<style>', 'fill: #fff', 'style="fill:#ffffff"', 'xlink:href="#glyph"', '&#8226;', '&#x2022;']) assert.ok(clean.includes(value), value)
  assert.doesNotMatch(clean, /evil|onload|<script|url\(/i)
  assert.throws(() => sanitizeSvg(Buffer.from('<!DOCTYPE svg [<!ENTITY x "a">]><svg/>')))
  const references = sanitizeSvg(Buffer.from('<svg><defs><clipPath id="clip"/></defs><rect clip-path="url(#clip)"/><rect clip-path="url(https://evil/x)"/><rect style="fill:red;expression(alert(1))"/><style>@import "https://evil";</style></svg>')).toString()
  assert.match(references, /clip-path="url\(#clip\)"/)
  assert.doesNotMatch(references, /https:|expression|@import/)
})

test('unmatched document never searches other directories and concurrent chunks survive many images', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'orca-many-'))
  try {
    await mkdir(path.join(root, 'other'))
    await writeFile(path.join(root, 'other', 'wrong.png'), 'wrong')
    await assert.rejects(readMarkdownImageChunk({ src: 'wrong.png', docKey: 'md:missing' }, root, [root]))
    await Promise.all(Array.from({ length: 8 }, (_, i) => writeFile(path.join(root, `${i}.png`), Buffer.alloc(600000, i))))
    const first = await Promise.all(Array.from({ length: 8 }, (_, i) => readMarkdownImageChunk({ src: `${i}.png` }, root, [root])))
    const rest = await Promise.all(first.map((item, i) => readMarkdownImageChunk({ src: `${i}.png`, offset: item.nextOffset }, root, [root])))
    assert.ok(rest.every(item => item.done && item.totalBytes === 600000))
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('concurrent chunks coalesce reads for more than four images', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'orca-coalesce-'))
  try {
    await Promise.all(Array.from({ length: 8 }, (_, i) => writeFile(path.join(root, `${i}.png`), Buffer.alloc(600000, i))))
    const counts = new Map<string, number>()
    const deps = { readImage: async (file: string) => {
      counts.set(file, (counts.get(file) ?? 0) + 1)
      await new Promise<void>(resolve => setTimeout(resolve, 10))
      return readFile(file)
    } }
    await Promise.all(Array.from({ length: 8 }, (_, i) => Promise.all([
      readMarkdownImageChunk({ src: `${i}.png`, offset: 0 }, root, [root], deps),
      readMarkdownImageChunk({ src: `${i}.png`, offset: 524288 }, root, [root], deps),
      readMarkdownImageChunk({ src: `${i}.png`, offset: 0 }, root, [root], deps)
    ])))
    await Promise.all(Array.from({ length: 8 }, (_, i) => readMarkdownImageChunk({ src: `${i}.png`, offset: 524288 }, root, [root], deps)))
    assert.equal(counts.size, 8)
    assert.ok([...counts.values()].every(count => count === 1))
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('document scan is coalesced and missing docKey skips scanning', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'orca-scan-'))
  try {
    await mkdir(path.join(root, 'docs'))
    const content = '# matching document'
    await writeFile(path.join(root, 'docs', 'doc.md'), content)
    await writeFile(path.join(root, 'root.png'), 'root')
    await Promise.all(Array.from({ length: 8 }, (_, i) => writeFile(path.join(root, 'docs', `${i}.png`), String(i))))
    const scanned: string[] = [], hashed: string[] = []
    const deps = { onScanDirectory: (dir: string) => scanned.push(dir), onHashDocument: (file: string) => hashed.push(file) }
    await readMarkdownImageChunk({ src: 'root.png' }, root, [root], deps)
    assert.equal(scanned.length, 0)
    const docKey = docKeyForText(content)
    await Promise.all(Array.from({ length: 8 }, (_, i) => readMarkdownImageChunk({ src: `${i}.png`, docKey }, root, [root], deps)))
    const canonicalRoot = await realpath(root)
    assert.equal(scanned.filter(dir => dir === canonicalRoot).length, 1)
    assert.equal(scanned.filter(dir => dir === path.join(canonicalRoot, 'docs')).length, 1)
    assert.deepEqual(hashed, [path.join(canonicalRoot, 'docs', 'doc.md')])
    await readMarkdownImageChunk({ src: 'missing.png', docKey }, root, [root], deps).catch(() => {})
    assert.equal(scanned.length, 2)
    assert.equal(hashed.length, 1)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('remote downloads enforce redirect validation, limits, deadlines and coalescing', async () => {
  const hits = new Map<string, number>()
  const server = createServer((req, res) => {
    const url = req.url ?? '/'
    hits.set(url, (hits.get(url) ?? 0) + 1)
    if (url === '/localhost') { res.writeHead(302, { location: 'http://localhost/private' }); res.end(); return }
    if (url === '/file') { res.writeHead(302, { location: 'file:///etc/passwd' }); res.end(); return }
    if (url.startsWith('/redirect')) { const n = Number(url.slice(9)); res.writeHead(302, { location: `/redirect${n + 1}` }); res.end(); return }
    if (url === '/large-header') { res.writeHead(200, { 'content-type': 'image/png', 'content-length': 9 * 1024 * 1024 }); res.end(); return }
    if (url === '/large-stream') { res.writeHead(200, { 'content-type': 'image/png' }); res.end(Buffer.alloc(8 * 1024 * 1024 + 1)); return }
    if (url === '/timeout') { res.writeHead(200, { 'content-type': 'image/png' }); res.write('a'); return }
    res.writeHead(200, { 'content-type': 'image/png' })
    setTimeout(() => res.end(Buffer.alloc(600000, 42)), 20)
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as { port: number }).port
  const resolver = async () => [{ address: '8.8.8.8', family: 4 }]
  const pinned: string[] = []
  const request: typeof httpRequest = ((url: URL, options: any, callback: any) => {
    options.lookup(url.hostname, { all: false }, (_error: unknown, address: string) => pinned.push(address))
    return httpRequest({ hostname: '127.0.0.1', port, path: `${url.pathname}${url.search}`, method: 'GET' }, callback)
  }) as typeof httpRequest
  const deps = { resolver, request, timeoutMs: 2000 }
  try {
    for (const suffix of ['localhost', 'file']) await assert.rejects(readMarkdownImageChunk({ src: `http://public.test/${suffix}` }, null, [], deps), /Unsafe image URL/)
    await assert.rejects(readMarkdownImageChunk({ src: 'http://public.test/redirect0' }, null, [], deps), /Too many redirects/)
    assert.equal(hits.get('/redirect3'), 1)
    assert.equal(hits.has('/redirect4'), false)
    await assert.rejects(readMarkdownImageChunk({ src: 'http://public.test/large-header' }, null, [], deps), /Invalid image response/)
    await assert.rejects(readMarkdownImageChunk({ src: 'http://public.test/large-stream' }, null, [], deps), /Image too large/)
    await assert.rejects(readMarkdownImageChunk({ src: 'http://public.test/timeout' }, null, [], { ...deps, timeoutMs: 80 }), /timed out/)
    const inputs = Array.from({ length: 8 }, (_, i) => `http://public.test/image${i}`)
    await Promise.all(inputs.flatMap(src => [0, 524288, 0].map(offset => readMarkdownImageChunk({ src, offset }, null, [], deps))))
    await Promise.all(inputs.map(src => readMarkdownImageChunk({ src, offset: 524288 }, null, [], deps)))
    for (let i = 0; i < 8; i++) assert.equal(hits.get(`/image${i}`), 1)
    assert.ok(pinned.length > 0 && pinned.every(ip => ip === '8.8.8.8'))
    await readMarkdownImageChunk({ src: 'http://public.test/fake-ip' }, null, [], { ...deps, resolver: async () => [{ address: '198.18.1.173', family: 4 }] })
    assert.equal(pinned.at(-1), '198.18.1.173')
  } finally { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())) }
})
