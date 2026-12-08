import test from 'node:test'
import assert from 'node:assert/strict'
import { docKeyForPdfBytes, docKeyForText } from '../shared/doc-key.ts'

// Reference copied from the original PDF editor; overlapping windows are intentional.
function originalPdfKey(bytes: Uint8Array): string {
  let hash = 2166136261
  const feed = (v: number) => { hash = Math.imul(hash ^ v, 16777619) }
  for (let i = 0; i < Math.min(1024, bytes.length); i++) feed(bytes[i]!)
  for (let i = Math.max(0, Math.floor(bytes.length / 2) - 512); i < Math.min(bytes.length, Math.floor(bytes.length / 2) + 512); i++) feed(bytes[i]!)
  for (let i = Math.max(1024, bytes.length - 1024); i < bytes.length; i++) feed(bytes[i]!)
  return `pdf-${bytes.length}-${(hash >>> 0).toString(16)}`
}

test('PDF keys preserve original sampling at short and overlapping window boundaries', () => {
  for (const length of [0, 1, 511, 512, 1023, 1024, 1025, 1536, 2048, 3072, 8192]) {
    const bytes = Uint8Array.from({ length }, (_, i) => (i * 29 + 7) % 256)
    assert.equal(docKeyForPdfBytes(bytes), originalPdfKey(bytes), `length ${length}`)
  }
})

test('PDF key reflects length and changes in each sampled window', () => {
  const bytes = new Uint8Array(8192)
  const key = docKeyForPdfBytes(bytes)
  assert.notEqual(docKeyForPdfBytes(new Uint8Array(8193)), key)
  for (const index of [0, 4096, 8191]) {
    const changed = bytes.slice()
    changed[index] = 1
    assert.notEqual(docKeyForPdfBytes(changed), key, `offset ${index}`)
  }
})

test('text key normalizes BOM and line endings across UTF-8 and editor inputs', () => {
  const editorText = '\uFEFF标题\r\n正文\r末尾'
  const panelText = new TextDecoder('utf-8').decode(new TextEncoder().encode(editorText))
  assert.equal(docKeyForText(editorText), docKeyForText(panelText))
  assert.equal(docKeyForText(editorText), docKeyForText('标题\n正文\n末尾'))
  assert.notEqual(docKeyForText(editorText), docKeyForText('标题\n其他\n末尾'))
})
