import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { PDFPageProxy } from 'pdfjs-dist/types/src/display/api.js'
import { buildPdfSentencesFromPages, readRawPdfPage } from '../panel/pdf-pages.ts'

test('panel carries a nonzero CropBox origin from a PDF page through extraction', async () => {
  const page = {
    view: [0, 500, 600, 1500],
    getTextContent: async () => ({ items: [
      { str: '页眉', transform: [10, 0, 0, 10, 10, 1480], width: 20, height: 10 },
      { str: '正文内容。', transform: [10, 0, 0, 10, 10, 1300], width: 50, height: 10 },
      { str: '第 12 页', transform: [10, 0, 0, 10, 10, 520], width: 60, height: 10 }
    ] })
  } as unknown as Pick<PDFPageProxy, 'view' | 'getTextContent'>
  const raw = await readRawPdfPage(page, 3)
  assert.equal(raw.pageBottom, 500)
  assert.equal(raw.pageHeight, 1000)
  const result = buildPdfSentencesFromPages([raw], true)
  assert.deepEqual(result.sentences.map((sentence) => sentence.text), ['正文内容。'])
  assert.equal(result.sentences[0]?.page, 3)
  assert.equal(result.pageStartIndices.get(3), 0)
})
