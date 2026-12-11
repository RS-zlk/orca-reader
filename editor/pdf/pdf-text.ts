import { splitIntoSentences } from '../../src/text/splitter.ts'

export interface PdfTextItemLike { str: string; transform: number[]; width: number; height: number; hasEOL?: boolean }
export interface PdfCharSpanRef { pageNumber: number; itemIndex: number; startInItem: number; endInItem: number; sentenceStart: number; sentenceEnd: number }
export interface PdfSentence { id: number; pageNumber: number; paragraphIndex: number; text: string; spans: PdfCharSpanRef[] }
export interface PdfParagraph { paragraphIndex: number; pageNumber: number; firstSentenceIndex: number; lastSentenceIndex: number; anchorX: number; anchorY: number; anchorHeight: number; minX: number }
export interface ExtractPageOptions { pageNumber: number; pageHeight: number; pageBottom?: number; filterHeaderFooter?: boolean; headerRatio?: number; footerRatio?: number; maxChars?: number }
type Entry = { item: PdfTextItemLike; index: number; x: number; y: number; height: number }
type Line = { entries: Entry[]; y: number; height: number; x: number }
type Ref = { itemIndex: number; charInItem: number } | null

const RADICAL_FALLBACK: Record<string, string> = { '\u2ec5': '见', '\u2ec6': '角', '\u2eda': '页', '\u2fa0': '页', '\u2fb4': '页', '\u2f42': '文', '\u2ed6': '车', '\u2ecf': '长', '\u2ed8': '青', '\u2ee2': '马', '\u2ee6': '鱼', '\u2ee8': '麦', '\u2eed': '齿', '\u2ef3': '龟' }
function normalizePdfChar(ch: string): string {
  const mapped = RADICAL_FALLBACK[ch]
  if (mapped) return mapped
  const code = ch.charCodeAt(0)
  // Normalize only Kangxi / CJK Radicals (U+2E80–U+2FDF), preserving fullwidth Chinese punctuation (，：！？) for TTS prosody.
  if (code >= 0x2e80 && code <= 0x2fdf) return ch.normalize('NFKC')
  return ch
}
export function normalizePdfStr(str: string): string {
  let out = ''
  for (let i = 0; i < str.length; i++) out += normalizePdfChar(str[i]!)
  return out
}

export function extractSingleColumnChinesePage(items: PdfTextItemLike[], options: ExtractPageOptions): { sentences: Omit<PdfSentence, 'id'>[]; paragraphs: PdfParagraph[]; filteredCount: number } {
  const entries: Entry[] = []
  items.forEach((item, index) => {
    if (typeof item.str !== 'string' || !item.str) return
    entries.push({ item, index, x: item.transform[4] ?? 0, y: item.transform[5] ?? 0, height: Math.abs(item.transform[3] ?? 0) || item.height || 12 })
  })
  // Group first: a header split into several PDF items is still one line.
  const lines: Line[] = []
  for (const e of entries.sort ( (a,b) => b.y - a.y || a.x - b.x)) {
    let line = lines.find(l => Math.abs(l.y - e.y) <= Math.max(l.height, e.height) * 0.45)
    if (!line) { line = { entries: [], y: e.y, height: e.height, x: e.x }; lines.push(line) }
    line.entries.push(e); line.height = Math.max(line.height, e.height); line.x = Math.min(line.x, e.x)
  }
  lines.sort((a,b) => b.y-a.y)
  for (const line of lines) {
    line.entries.sort((a,b) => a.x-b.x)
    // A large symbol or Latin fragment must not make the whole line a heading.
    // Use the character-weighted median font size after grouping the line.
    const sizes = line.entries.filter(e => e.item.str.trim()).map(e => ({ height: e.height, weight: e.item.str.trim().length })).sort((a, b) => a.height - b.height)
    const halfway = sizes.reduce((sum, size) => sum + size.weight, 0) / 2
    let weight = 0
    for (const size of sizes) { weight += size.weight; if (weight >= halfway) { line.height = size.height; break } }
  }
  let filteredCount = 0
  const kept = lines.filter((line, lineIdx) => {
    const text = normalizePdfStr(line.entries.map(e => e.item.str).join('')).trim()
    const headerRatio = options.headerRatio ?? 0.065
    const footerRatio = options.footerRatio ?? 0.065
    const relativeY = (line.y - (options.pageBottom ?? 0)) / options.pageHeight
    const zone = relativeY > 1 - headerRatio || relativeY < footerRatio
    const outerZone = relativeY > 0.86 || relativeY < 0.14
    const isEdgeLine = lineIdx === 0 || lineIdx === lines.length - 1
    const number = /^(?:[-–—·]\s*)?(?:第\s*)?\d+\s*(?:页(?:\s*共\s*\d+\s*页)?|\/\s*\d+)?\s*(?:[-–—·])?$/.test(text)
    const year = /^\d{4}$/.test(text)
    const terminal = /[。！？!?][”’」』》）)]*\s*$/.test(text)
    const remove = options.filterHeaderFooter !== false && ((zone && text.length <= 40 && !terminal && (!year || outerZone)) || (number && (outerZone || (!year && isEdgeLine))))
    if (remove) filteredCount += line.entries.length
    return !remove
  })
  const heights = kept.map(l => l.height).sort((a,b)=>a-b)
  const median = heights.length ? (heights[Math.floor((heights.length-1)/2)]! + heights[Math.floor(heights.length/2)]!) / 2 : 12
  // Measure typical visual line spacing on this page so Chinese 1.6x–2.0x line-height does not split mid-sentence.
  const steps: number[] = []
  for (let i = 1; i < kept.length; i++) {
    const dy = kept[i - 1]!.y - kept[i]!.y
    if (dy > median * 0.6 && dy < median * 3.0) steps.push(dy)
  }
  steps.sort((a, b) => a - b)
  const medianStep = steps.length
    ? (steps[Math.floor((steps.length - 1) / 2)]! + steps[Math.floor(steps.length / 2)]!) / 2
    : median * 1.5
  // PDF text metrics can report a line's font size as its height, while the
  // actual baseline spacing varies by font and layout. Leave more room above
  // the typical line step so loose leading is not mistaken for a paragraph.
  const paraGapThreshold = Math.max(median * 1.7, medianStep * 1.55)
  const paragraphs: Array<{ text: string; map: Ref[]; first?: Line; minX: number }> = []
  let current: { text: string; map: Ref[]; first?: Line; minX: number } = { text: '', map: [], minX: Infinity }
  const append = (s: string, refs: Ref[]) => { current.text += s; current.map.push(...refs) }
  const flush = () => { if (current.text.trim()) paragraphs.push(current); current = { text: '', map: [], minX: Infinity } }
  let previous: Line | undefined
  const cjkOrPunct = /[\u2e80-\u2fdf\u3000-\u303f\u3400-\u9fff\uf900-\ufaff\uff01-\uff65]/
  for (const line of kept) {
    const lineText = normalizePdfStr(line.entries.map(e => e.item.str).join(''))
    const dy = previous ? previous.y - line.y : 0
    const endsSentence = /[。！？!?；;.]\s*[”’」』》）)]*\s*$/.test(current.text)
    const previousText = previous?.entries.map(e => e.item.str).join('').trim() ?? ''
    const headingJump = previous && (
      (previous.height > median * 1.2 && previous.height > line.height * 1.2 && previousText.length < 80) ||
      (line.height > median * 1.2 && line.height > previous.height * 1.2 && lineText.trim().length < 80)
    )
    const indent = previous && endsSentence && line.x - previous.x > line.height * 1.4
    // Numbered and bulleted items often use hanging indents, so comparing only
    // adjacent line starts misses each new item. Do not treat decimals as lists.
    const listItem = /^\s*(?:\d{1,3}[.、)）](?!\d)|[（(]\d{1,3}[）)]|[•●▪◦])\s*\S/.test(lineText)
    // A modest extra gap after a complete sentence is useful evidence even
    // when it is smaller than the unconditional paragraph-gap threshold.
    const sentenceGap = endsSentence && dy > medianStep * 1.3 && dy > median * 1.4
    if (previous && (dy > paraGapThreshold || headingJump || indent || listItem || sentenceGap)) flush()
    current.first ??= line
    current.minX = Math.min(current.minX, line.x)
    if (current.text) {
      const last = current.text.at(-1) ?? ''; const first = lineText.charAt(0)
      if (/[A-Za-z]-$/.test(current.text) && /[A-Za-z]/.test(first)) { current.text = current.text.slice(0,-1); current.map.pop() }
      else if (!(cjkOrPunct.test(last) && cjkOrPunct.test(first)) && !/\s/.test(last) && !/\s/.test(first)) append(' ', [null])
    }
    let prevEntry: Entry | undefined
    for (const e of line.entries) {
      if (prevEntry) {
        const last = current.text.at(-1) ?? ''
        const first = normalizePdfChar(e.item.str[0] ?? '')
        if (e.x - (prevEntry.x + prevEntry.item.width) > prevEntry.height * 0.22 && !(cjkOrPunct.test(last) && cjkOrPunct.test(first)) && !/\s/.test(last) && !/\s/.test(first)) append(' ', [null])
      }
      for (let i = 0; i < e.item.str.length; i++) {
        // Normalize Kangxi/CJK radicals (e.g. macOS PingFang PDFs) per char while preserving Chinese punctuation & exact item offset.
        const norm = normalizePdfChar(e.item.str[i]!)
        const refs: Ref[] = Array.from({ length: norm.length }, () => ({ itemIndex: e.index, charInItem: i }))
        append(norm, refs)
      }
      prevEntry = e
    }
    previous = line
  }
  flush()
  const sentences: Omit<PdfSentence, 'id'>[] = []
  const resultParagraphs: PdfParagraph[] = []
  for (const paragraph of paragraphs) {
    const firstSentenceIndex = sentences.length
    const paragraphIndex = resultParagraphs.length
    // Normalize whitespace before splitting, retaining one exact source reference per UTF-16 code unit.
    let text = ''; const map: Ref[] = []
    for (let i=0;i<paragraph.text.length;i++) {
      const ch = paragraph.text[i]!
      if (/\s/.test(ch)) { if (!text || text.endsWith(' ')) continue; text += ' '; map.push(paragraph.map[i] ?? null) }
      else { text += ch; map.push(paragraph.map[i] ?? null) }
    }
    const chunks = splitIntoSentences(text, { maxChars: options.maxChars ?? 260 })
    // A numbered list marker is not a sentence to synthesize on its own.
    if (chunks.length > 1 && /^\d{1,3}\.$/.test(chunks[0]!.text) && chunks[1]!.endOffset - chunks[0]!.startOffset <= (options.maxChars ?? 260)) {
      const first = chunks.shift()!
      const next = chunks[0]!
      next.startOffset = first.startOffset
      next.text = text.slice(next.startOffset, next.endOffset).trim()
    }
    for (const chunk of chunks) {
      const spans: PdfCharSpanRef[] = []
      for (let i=chunk.startOffset;i<chunk.endOffset;i++) {
        const ref=map[i]; if (!ref) continue
        const offset=i-chunk.startOffset; const last=spans.at(-1)
        if (last && last.itemIndex===ref.itemIndex && last.endInItem===ref.charInItem && last.sentenceEnd===offset) { last.endInItem++; last.sentenceEnd++ }
        else spans.push({ pageNumber:options.pageNumber,itemIndex:ref.itemIndex,startInItem:ref.charInItem,endInItem:ref.charInItem+1,sentenceStart:offset,sentenceEnd:offset+1 })
      }
      sentences.push({pageNumber:options.pageNumber,paragraphIndex,text:chunk.text,spans})
    }
    if (sentences.length > firstSentenceIndex && paragraph.first) resultParagraphs.push({ paragraphIndex, pageNumber: options.pageNumber, firstSentenceIndex, lastSentenceIndex: sentences.length - 1, anchorX: paragraph.first.x, anchorY: paragraph.first.y, anchorHeight: paragraph.first.height, minX: paragraph.minX })
  }
  return {sentences,paragraphs:resultParagraphs,filteredCount}
}
