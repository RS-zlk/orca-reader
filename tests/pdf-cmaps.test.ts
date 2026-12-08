import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { TextCMapReaderFactory } from '../shared/pdf-cmaps.ts'

const source = resolve('node_modules/pdfjs-dist/cmaps')
const vendor = resolve('editor/pdf/vendor/cmaps')

test('all packed CMaps are distributed as identical ASCII base64 without binary files', async () => {
  const inputs = (await readdir(source)).filter(name => name.endsWith('.bcmap')).sort()
  const outputs = await readdir(vendor)
  assert.ok(inputs.length > 0)
  assert.deepEqual(outputs.filter(name => name.endsWith('.txt')).sort(), inputs.map(name => name.replace(/\.bcmap$/, '.txt')).sort())
  assert.equal(outputs.some(name => name.endsWith('.bcmap')), false)
  for (const name of outputs) {
    const bytes = await readFile(resolve(vendor, name))
    assert.equal(bytes.includes(0), false, `${name} has NUL`)
    if (name.endsWith('.txt')) {
      const encoded = bytes.toString('ascii')
      assert.match(encoded, /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/)
      assert.ok(bytes.every(byte => byte < 128))
      assert.deepEqual(Buffer.from(encoded, 'base64'), await readFile(resolve(source, name.replace(/\.txt$/, '.bcmap'))))
    }
  }
  assert.deepEqual(await readFile(resolve(vendor, 'LICENSE')), await readFile(resolve(source, 'LICENSE')))
  for (const name of await readdir(resolve('editor/pdf/vendor'))) {
    if (name !== 'cmaps') assert.equal((await readFile(resolve('editor/pdf/vendor', name))).includes(0), false, `${name} has NUL`)
  }
})

test('factory resolves relative URL, decodes bytes, and rejects errors', async () => {
  const originalFetch = globalThis.fetch
  const requested: string[] = []
  try {
    globalThis.fetch = (async (input: string | URL | Request) => {
      requested.push(String(input))
      return String(input).includes('missing') ? new Response('not found', { status: 404 }) : new Response('AAH+/w==')
    }) as typeof fetch
    const factory = new TextCMapReaderFactory({ baseUrl: '../editor/pdf/vendor/cmaps/', isCompressed: true })
    assert.deepEqual(await factory.fetch({ name: 'Test-H' }), { cMapData: new Uint8Array([0, 1, 254, 255]), isCompressed: true })
    assert.deepEqual(requested, ['../editor/pdf/vendor/cmaps/Test-H.txt'])
    await assert.rejects(factory.fetch({ name: 'missing' }), /404/)
    await assert.rejects(factory.fetch({ name: '../escape' }), /Invalid/)
    await assert.rejects(new TextCMapReaderFactory({ baseUrl: 'https://example.org/' }).fetch({ name: 'Test' }), /local relative/)
    await assert.rejects(new TextCMapReaderFactory().fetch({ name: 'Test' }), /local relative/)
  } finally { globalThis.fetch = originalFetch }
})

test('editor and panel resource URLs resolve to the same packaged CMaps', () => {
  assert.equal(new URL('./vendor/cmaps/', 'https://local.test/editor/pdf/index.html').pathname, '/editor/pdf/vendor/cmaps/')
  assert.equal(new URL('../editor/pdf/vendor/cmaps/', 'https://local.test/panel/index.html').pathname, '/editor/pdf/vendor/cmaps/')
})

// This self-contained PDF deliberately uses a predefined Chinese encoding CMap.
function chinesePdf(): Uint8Array {
  const content = 'BT /F1 16 Tf 20 80 Td <4F60597D> Tj ET'
  const unicodeMap = '/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /Test def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange 2 beginbfchar <4F60> <4F60> <597D> <597D> endbfchar endcmap CMapName currentdict /CMap defineresource pop end end'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 120] /Resources << /Font << /F1 4 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type0 /BaseFont /STSong-Light /Encoding /UniGB-UCS2-H /DescendantFonts [5 0 R] /ToUnicode 7 0 R >>',
    '<< /Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 4 >> /DW 1000 /FontDescriptor 8 0 R >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    `<< /Length ${unicodeMap.length} >>\nstream\n${unicodeMap}\nendstream`,
    '<< /Type /FontDescriptor /FontName /STSong-Light /Flags 6 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 700 /StemV 80 >>'
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf, 'ascii'))
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`
  }
  const xref = Buffer.byteLength(pdf, 'ascii')
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return new Uint8Array(Buffer.from(pdf, 'ascii'))
}

test('PDF.js requests packaged CMaps through the real factory for Chinese extraction offline', async () => {
  const originalFetch = globalThis.fetch
  const requests: string[] = []
  try {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input)
      requests.push(url)
      assert.match(url, /^\.\/vendor\/cmaps\/[A-Za-z0-9_-]+\.txt$/)
      try { return new Response(await readFile(resolve(vendor, url.split('/').at(-1)!))) }
      catch { return new Response('not found', { status: 404 }) }
    }) as typeof fetch
    const pdf = await getDocument({ data: chinesePdf(), cMapUrl: './vendor/cmaps/', cMapPacked: true, CMapReaderFactory: TextCMapReaderFactory, useWorkerFetch: false, isEvalSupported: false }).promise
    try {
      const page = await pdf.getPage(1)
      const content = await page.getTextContent()
      const text = content.items.map(item => 'str' in item ? item.str : '').join('')
      assert.ok(requests.includes('./vendor/cmaps/UniGB-UCS2-H.txt'), `actual requests: ${requests.join(', ')}`)
      assert.ok(requests.every(url => /^\.\/vendor\/cmaps\/[A-Za-z0-9_-]+\.txt$/.test(url)))
      assert.match(text, /你好/)
    } finally { await pdf.destroy() }
  } finally { globalThis.fetch = originalFetch }
})
