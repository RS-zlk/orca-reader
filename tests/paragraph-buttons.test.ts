import { test } from 'node:test'
import assert from 'node:assert/strict'
import { paragraphPositions } from '../shared/paragraph-buttons.ts'
import { extractSingleColumnChinesePage } from '../editor/pdf/pdf-text.ts'

test('dense controls remain separate and overflow into a scrollable track', () => {
  const { positions, trackHeight } = paragraphPositions([1, 2, 3, 4, 5], 80)
  assert.equal(trackHeight, 130)
  assert.deepEqual(positions, [0, 26, 52, 78, 104])
})

test('page-local paragraph metadata follows filtering and a nonzero crop origin', () => {
  const item = (str: string, y: number) => ({ str, transform: [1, 0, 0, 10, 40, y], width: 50, height: 10 })
  const items = [item('页眉', 195), item('第一段。第二句。', 170), item('另一段。', 125), item('3', 102)]
  const options = { pageNumber: 2, pageHeight: 100, pageBottom: 100 }
  const filtered = extractSingleColumnChinesePage(items, options)
  assert.equal(filtered.filteredCount, 2)
  assert.equal(filtered.paragraphs.length, 2)
  assert.deepEqual(filtered.paragraphs.map(p => [p.pageNumber, p.firstSentenceIndex, p.lastSentenceIndex, p.anchorX, p.anchorY, p.anchorHeight, p.minX]), [[2, 0, 1, 40, 170, 10, 40], [2, 2, 2, 40, 125, 10, 40]])
  assert.deepEqual(filtered.sentences.map(s => s.paragraphIndex), [0, 0, 1])
  const unfiltered = extractSingleColumnChinesePage(items, { ...options, filterHeaderFooter: false })
  assert.equal(unfiltered.filteredCount, 0)
  assert.ok(unfiltered.sentences.some(s => s.text.includes('页眉')))
})
