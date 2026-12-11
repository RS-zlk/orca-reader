import { applyI18nToDom, resolveLocale, t, translateExistingMessage, type Locale } from "../../shared/i18n.ts"
import '../../src/protocol.ts'
import { HEADPHONES, setParagraphButton } from '../../shared/paragraph-buttons.ts'
import { setupOptionsPopover } from '../../shared/options-popover.ts'
import { docKeyForText } from '../../shared/doc-key.ts'
import type {
  PlaybackStateReport,
  PlaybackStatus
} from '../../src/protocol.ts'
import {
  DEFAULT_SETTINGS,
  type ReaderSettings,
  type SynthesizeRequest,
  type TtsProviderId
} from '../../src/tts/types.ts'
import { generatedSentenceText, splitIntoSentences, type SentenceChunk } from '../../src/text/splitter.ts'
import {
  OrcaAudioPlayer,
  type PlayableSentence,
  type SynthesizeFn
} from '../../shared/audio-player.ts'

type DisposableLike = { dispose(): void }

setupOptionsPopover(document.getElementById('or-options-toggle') as HTMLButtonElement, document.getElementById('or-options') as HTMLElement)

// ---------------------------------------------------------------------------
// DOM handles
// ---------------------------------------------------------------------------

function requireElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id)
  if (!element) throw new Error(`Missing element #${id}`)
  return element as T
}

const tocToggle = requireElement<HTMLButtonElement>('or-toc-toggle')
const statusDot = requireElement<HTMLElement>('or-status-dot')
const docTitle = requireElement<HTMLElement>('or-doc-title')
const progressText = requireElement<HTMLElement>('or-progress')
const prevBtn = requireElement<HTMLButtonElement>('or-prev')
const toggleBtn = requireElement<HTMLButtonElement>('or-toggle')
const nextBtn = requireElement<HTMLButtonElement>('or-next')
const stopBtn = requireElement<HTMLButtonElement>('or-stop')
const speedSelect = requireElement<HTMLSelectElement>('or-speed')
const providerSelect = requireElement<HTMLSelectElement>('or-provider')
const widthSelect = requireElement<HTMLSelectElement>('or-width')
const skipCodeToggle = requireElement<HTMLInputElement>('or-skip-code')
const autoScrollToggle = requireElement<HTMLInputElement>('or-auto-scroll')
const tocSidebar = requireElement<HTMLElement>('or-toc-sidebar')
const tocList = requireElement<HTMLUListElement>('or-toc-list')
const readerScroll = requireElement<HTMLElement>('or-reader-scroll')
const article = requireElement<HTMLElement>('or-article')
const selectionPopover = requireElement<HTMLElement>('or-selection-popover')
const speakSelectionBtn = requireElement<HTMLButtonElement>('or-speak-selection')
const readFromHereBtn = requireElement<HTMLButtonElement>('or-read-from-here')

// ---------------------------------------------------------------------------
// Markdown parsing
// ---------------------------------------------------------------------------

interface BlockBase {
  /** Nearest preceding heading, already stripped of Markdown marks. */
  heading: string
  centered?: boolean
}
interface HeadingBlock extends BlockBase {
  type: 'heading'
  level: number
  text: string
}
interface ParagraphBlock extends BlockBase {
  type: 'paragraph'
  text: string
}
interface QuoteBlock extends BlockBase {
  type: 'quote'
  text: string
}
interface ListBlock extends BlockBase {
  type: 'list'
  ordered: boolean
  items: string[]
}
interface CodeBlock extends BlockBase {
  type: 'code'
  lang: string
  code: string
}
interface TableBlock extends BlockBase {
  type: 'table'
  rows: string[][]
  alignments: string[]
}
type Block = HeadingBlock | ParagraphBlock | QuoteBlock | ListBlock | CodeBlock | TableBlock

function tableCells(line: string): string[] | null {
  let value = line.trim()
  if (!value.includes('|')) return null
  if (value.startsWith('|')) value = value.slice(1)
  if (value.endsWith('|') && !value.endsWith('\\|')) value = value.slice(0, -1)
  const cells: string[] = []
  let current = ''
  let code = 0
  for (let i = 0; i < value.length; i++) {
    const char = value[i]!
    if (char === '\\' && value[i + 1] === '|') { current += '\\|'; i++; continue }
    if (char === '`') {
      let end = i + 1
      while (value[end] === '`') end++
      const length = end - i
      if (!code) code = length
      else if (code === length) code = 0
      current += value.slice(i, end)
      i = end - 1
      continue
    }
    if (char === '|' && !code) { cells.push(current.trim()); current = ''; continue }
    current += char
  }
  cells.push(current.trim())
  return cells
}

function stripFrontmatter(text: string): string {
  if (!/^---[ \t]*\n/.test(text)) return text
  const match = /^---[ \t]*\n[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(text)
  return match ? text.slice(match[0].length) : text
}

function plainHeading(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/!\[[^\]]*\]\[[^\]]*\]/g, '')
    .replace(/`[^`\n]*`|<\/?(?:p|a|span|strong|em|b|i|br)(?:[ \t]+[a-zA-Z_:][\w:.-]*[ \t]*=[ \t]*(?:"[^"<>\n]*"|'[^'<>\n]*'|[^\s<>`=]+))*[ \t]*\/?>/gi, match => match.startsWith('`') ? match : '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_~`]/g, '')
    .trim()
}

/** Parse the subset of Markdown that matters for read-aloud rendering. */
function parseMarkdown(input: string): Block[] {
  const normalized = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const lines = stripFrontmatter(normalized).split('\n')
  const blocks: Block[] = []

  let heading = ''
  let paragraph: string[] = []
  let quote: string[] = []
  let listItems: string[] = []
  let listOrdered = false
  let inFence = false
  let fenceChar = ''
  let fenceLength = 0
  let codeLang = ''
  let codeLines: string[] = []
  let inComment = false
  let centered = false

  const flushParagraph = (): void => {
    if (paragraph.length === 0) return
    blocks.push({ type: 'paragraph', text: paragraph.join('\n'), heading, centered })
    paragraph = []
  }
  const flushQuote = (): void => {
    if (quote.length === 0) return
    blocks.push({ type: 'quote', text: quote.join('\n'), heading })
    quote = []
  }
  const flushList = (): void => {
    if (listItems.length === 0) return
    blocks.push({ type: 'list', ordered: listOrdered, items: listItems.slice(), heading })
    listItems = []
  }
  const flushAll = (): void => {
    flushParagraph()
    flushQuote()
    flushList()
  }
  const pushCode = (): void => {
    blocks.push({
      type: 'code',
      lang: codeLang.trim().split(/\s+/)[0] ?? '',
      code: codeLines.join('\n'),
      heading
    })
    codeLines = []
    codeLang = ''
  }

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    let line = lines[lineIndex]!
    if (centered && (/^(?: {0,3}(?:#{1,6}\s|>|[-*+]\s|\d+[.)]\s|`{3,}|~{3,}|(?:-{3,}|\*{3,}|_{3,})\s*$)|\s*\||\s*<h[1-6]\b)/i.test(line))) { flushAll(); centered = false }
    const fence = /^ {0,3}(`{3,}|~{3,})[ \t]*([^\n]*)$/.exec(line)

    if (inFence) {
      const fenceRun = fence?.[1]
      if (fenceRun && fenceRun.charAt(0) === fenceChar && fenceRun.length >= fenceLength) {
        pushCode()
        inFence = false
      } else {
        codeLines.push(line)
      }
      continue
    }

    if (fence) {
      flushAll()
      inFence = true
      fenceChar = fence[1]?.charAt(0) ?? '`'
      fenceLength = fence[1]?.length ?? 3
      codeLang = fence[2] ?? ''
      continue
    }

    if (inComment) {
      const end = line.indexOf('-->')
      if (end < 0) continue
      line = line.slice(end + 3)
      inComment = false
    }
    line = line.replace(/<!--[\s\S]*?-->/g, '')
    const commentStart = line.indexOf('<!--')
    if (commentStart >= 0) { line = line.slice(0, commentStart); inComment = true }
    if (/^\s*\[[^\]]+\]:\s*\S+/.test(line)) continue
    const htmlHeading = /^\s*<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>\s*$/i.exec(line)
    if (htmlHeading) {
      flushAll()
      const raw = htmlHeading[2]!
      heading = plainHeading(raw)
      blocks.push({ type: 'heading', level: Number(htmlHeading[1]), text: raw, heading, centered: /\balign\s*=\s*["']?center/i.test(line) })
      continue
    }
    const originalBlank = !line.trim()
    const opensCenteredParagraph = /<p\b[^>]*\balign\s*=\s*["']?center/i.test(line)
    if (opensCenteredParagraph) { flushAll(); centered = true }
    const closesCenteredParagraph = /<\/p\s*>/i.test(line) && centered
    line = line.replace(/`[^`\n]*`|<\/?(?:p|a|span|strong|em|b|i)(?:[ \t]+[a-zA-Z_:][\w:.-]*[ \t]*=[ \t]*(?:"[^"<>\n]*"|'[^'<>\n]*'|[^\s<>`=]+))*[ \t]*\/?>/gi, match => match.startsWith('`') ? match : '')

    if (!line.trim()) {
      flushAll()
      if (originalBlank || closesCenteredParagraph) centered = false
      continue
    }

    const header = tableCells(line)
    const separator = tableCells(lines[lineIndex + 1] ?? '')
    if (!/^[ \t]*(?:>|[-*+]\s|\d+[.)]\s)/.test(line) && header && separator && header.length === separator.length && separator.every(cell => /^:?-+:?$/.test(cell))) {
      flushAll()
      const alignments = separator.map(cell => cell.startsWith(':') && cell.endsWith(':') ? 'center' : cell.endsWith(':') ? 'right' : 'left')
      const rows = [header]
      lineIndex++
      while (lineIndex + 1 < lines.length) {
        const next = lines[lineIndex + 1]!
        if (/^[ \t]*(?:>|[-*+]\s|\d+[.)]\s)/.test(next)) break
        const row = tableCells(next)
        if (!row) break
        rows.push(header.map((_, i) => row[i] ?? ''))
        lineIndex++
      }
      blocks.push({ type: 'table', rows, alignments, heading })
      continue
    }

    const headingMatch = /^ {0,3}(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(line)
    if (headingMatch) {
      flushAll()
      const level = Math.min(4, headingMatch[1]?.length ?? 1)
      const raw = headingMatch[2] ?? ''
      heading = plainHeading(raw)
      blocks.push({ type: 'heading', level, text: raw, heading })
      continue
    }

    const quoteMatch = /^ {0,3}>[ \t]?(.*)$/.exec(line)
    if (quoteMatch) {
      flushParagraph()
      flushList()
      quote.push(quoteMatch[1] ?? '')
      continue
    }

    const listMatch = /^[ \t]*(?:([-*+])|(\d{1,3}[.)]))[ \t]+(.*)$/.exec(line)
    if (listMatch) {
      flushParagraph()
      flushQuote()
      const ordered = listMatch[2] !== undefined
      if (listItems.length > 0 && ordered !== listOrdered) flushList()
      listOrdered = ordered
      listItems.push(listMatch[3] ?? '')
      continue
    }

    if (/^ {0,3}(?:-{3,}|\*{3,}|_{3,})[ \t]*$/.test(line)) {
      flushAll()
      continue
    }

    flushQuote()
    flushList()
    paragraph.push(line.trim())
    if (closesCenteredParagraph) { flushParagraph(); centered = false }
  }

  if (inFence) pushCode()
  flushAll()
  return blocks
}

// ---------------------------------------------------------------------------
// Sentence registry & rendering
// ---------------------------------------------------------------------------

interface SentenceMeta {
  blockIndex: number
  heading: string
}

let paragraphButtons: Array<{ button: HTMLButtonElement; start: number; end: number }> = []
let sentences: PlayableSentence[] = []
let sentenceElements: HTMLElement[] = []
let codePlaceholders: Array<{ span: HTMLElement; language: string; index: number }> = []
let headingStarts = new Map<number, number>()
let tocEntries: Array<{ blockIndex: number; link: HTMLAnchorElement }> = []
let activeIndex = -1
let lastText: string | null = null
let lastDocKey = ''
let renderGeneration = 0
let imageUrls: string[] = []
let activeImageLoads = 0
const imageQueue: Array<() => void> = []
async function withImageSlot(work: () => Promise<void>): Promise<void> {
  if (activeImageLoads >= 5) await new Promise<void>(resolve => imageQueue.push(resolve))
  activeImageLoads++
  try { await work() } finally { activeImageLoads--; imageQueue.shift()?.() }
}
let imageReferences = new Map<string, { src: string; title?: string }>()
let locale: Locale = resolveLocale('auto', orca.locale)
let sourceTitle = t(locale, 'markdownTitle')
let defaultSourceTitle = true
let autoScroll = true
let currentSettings: ReaderSettings = { ...DEFAULT_SETTINGS }
let selectionMode = false
let selectionSentences: SentenceChunk[] = []
let preSelectionIndex = 0
let selectionRaf: number | null = null
const disposables: DisposableLike[] = []

function normalizeSpeedOption(speed: number): string {
  const options = [0.75, 1, 1.25, 1.5, 1.75, 2, 2.5]
  let closest = options[1]!
  let bestDiff = Infinity
  for (const opt of options) {
    const diff = Math.abs(opt - speed)
    if (diff < bestDiff) {
      bestDiff = diff
      closest = opt
    }
  }
  return String(closest)
}

function resolveProviderOverrides(
  settings: ReaderSettings,
  provider: TtsProviderId = settings.provider
): { provider: TtsProviderId; voice?: string; model?: string; baseUrl?: string } {
  switch (provider) {
    case 'fish-audio':
      return {
        provider,
        voice: settings.fishReferenceId,
        model: settings.fishModel,
        baseUrl: settings.fishBaseUrl
      }
    case 'edge-tts':
      return {
        provider,
        voice: settings.edgeVoice
      }
    case 'openai-compat':
      return {
        provider,
        voice: settings.openaiVoice,
        model: settings.openaiModel,
        baseUrl: settings.openaiBaseUrl
      }
    case 'macos-say':
      return {
        provider,
        voice: settings.macosVoice
      }
  }
}

function needsSpace(previous: string, next: string): boolean {
  return /[A-Za-z0-9.,;:!?)\]"']$/.test(previous) && /^[A-Za-z0-9("'\[]/.test(next)
}

function registerSentence(span: HTMLElement, text: string, meta: SentenceMeta): void {
  const index = sentences.length
  span.className = 'or-sentence'
  span.dataset.sentenceIndex = String(index)
  span.textContent = text
  sentences.push({ id: index, text, meta })
  sentenceElements.push(span)
}

function appendTextSentences(
  container: HTMLElement,
  text: string,
  blockIndex: number,
  heading: string,
  stripMarkdown = true
): void {
  const chunks = splitIntoSentences(text, { stripMarkdown, skipCodeBlocks: true, locale })
  let previous = ''
  for (const chunk of chunks) {
    if (previous && needsSpace(previous, chunk.text)) {
      container.appendChild(document.createTextNode(' '))
    }
    const span = document.createElement('span')
    registerSentence(span, chunk.text, { blockIndex, heading })
    container.appendChild(span)
    previous = chunk.text
  }
}

function revokeImages(): void {
  renderGeneration++
  for (const url of imageUrls) URL.revokeObjectURL(url)
  imageUrls = []
}

function imageAttribute(tag: string, name: string): string {
  const match = new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(?:"([^"]*)"|\x27([^\x27]*)\x27|([^\\s>]+))', 'i').exec(tag)
  const value = match?.[1] ?? match?.[2] ?? match?.[3] ?? ''
  return match?.[3] && /\/>$/.test(tag) && value.endsWith('/') ? value.slice(0, -1) : value
}

function appendImage(container: HTMLElement, src: string, alt: string, title: string, width: string, height: string): void {
  const holder = document.createElement('span')
  holder.className = 'or-md-image'
  const fallback = (): void => {
    if (generation !== renderGeneration) return
    const element = document.createElement('span')
    element.className = 'or-md-img-fallback'
    element.textContent = alt || src.split('/').pop() || 'Image'
    holder.replaceChildren(element)
  }
  const image = document.createElement('img')
  image.alt = alt
  image.hidden = true
  if (title) image.title = title
  if (/^\d{1,4}$/.test(width)) image.width = Number(width)
  if (/^\d{1,4}$/.test(height)) image.height = Number(height)
  image.onerror = fallback
  const showImage = (resolvedSrc: string): void => {
    image.src = resolvedSrc
    image.hidden = false
  }
  holder.appendChild(image)
  container.appendChild(holder)
  const generation = renderGeneration
  if (/^data:image\/(?:png|jpe?g|gif|webp|bmp|avif);base64,[a-z0-9+/=]+$/i.test(src)) { showImage(src); return }
  if (/^(?:data:|blob:|file:|javascript:|\/\/)/i.test(src)) { fallback(); return }
  void withImageSlot(async () => {
    if (generation !== renderGeneration) return
    const chunks: Uint8Array<ArrayBuffer>[] = []
    let offset = 0
    for (;;) {
      const part = await orca.plugin.request('markdown.readImageChunk', { src, docKey: lastDocKey, offset })
      if (generation !== renderGeneration) return
      if (part.nextOffset < offset || (!part.done && part.nextOffset === offset) || part.totalBytes > 16 * 1024 * 1024) throw new Error('Invalid image chunk')
      if (offset === 0 && part.done) { showImage(`data:${part.mime};base64,${part.base64}`); return }
      const binary = atob(part.base64)
      chunks.push(Uint8Array.from(binary, char => char.charCodeAt(0)))
      offset = part.nextOffset
      if (part.done) {
        const blob = new Blob(chunks, { type: part.mime })
        if (typeof URL.createObjectURL === 'function') { const url = URL.createObjectURL(blob); imageUrls.push(url); showImage(url) }
        else { let data = ''; for (const chunk of chunks) for (const byte of chunk) data += String.fromCharCode(byte); showImage(`data:${part.mime};base64,${btoa(data)}`) }
        return
      }
    }
  }).catch(fallback)
}

function appendSentences(container: HTMLElement, text: string, blockIndex: number, heading: string, stripMarkdown = true): void {
  if (!stripMarkdown) { appendTextSentences(container, text, blockIndex, heading, false); return }
  const pattern = /!\[([^\]]*)\]\((<[^>\n]+>|\S+?)(?:\s+["']([^"']*)["'])?\)|!\[([^\]]*)\]\[([^\]]*)\]|<img\b[^>]*>/gi
  let position = 0
  for (const match of text.matchAll(pattern)) {
    appendTextSentences(container, text.slice(position, match.index).replace(/`[^`\n]*`|<\/?(?:p|a|span|strong|em|b|i|br)(?:[ \t]+[a-zA-Z_:][\w:.-]*[ \t]*=[ \t]*(?:"[^"<>\n]*"|'[^'<>\n]*'|[^\s<>`=]+))*[ \t]*\/?>/gi, match => match.startsWith('`') ? match : ''), blockIndex, heading)
    let src = (match[2] ?? '').replace(/^<([^>]+)>$/, '$1'), alt = match[1] ?? '', title = match[3] ?? '', width = '', height = ''
    if (match[4] !== undefined) { alt = match[4]; const ref = imageReferences.get((match[5] || alt).trim().toLowerCase()); src = ref?.src ?? ''; title = ref?.title ?? '' }
    if (match[0].startsWith('<')) { src = imageAttribute(match[0], 'src'); alt = imageAttribute(match[0], 'alt'); title = imageAttribute(match[0], 'title'); width = imageAttribute(match[0], 'width'); height = imageAttribute(match[0], 'height') }
    appendImage(container, src, alt, title, width, height)
    position = match.index! + match[0].length
  }
  appendTextSentences(container, text.slice(position).replace(/`[^`\n]*`|<\/?(?:p|a|span|strong|em|b|i|br)(?:[ \t]+[a-zA-Z_:][\w:.-]*[ \t]*=[ \t]*(?:"[^"<>\n]*"|'[^'<>\n]*'|[^\s<>`=]+))*[ \t]*\/?>/gi, match => match.startsWith('`') ? match : ''), blockIndex, heading)
}

function appendCodePlaceholder(
  container: HTMLElement,
  text: string,
  blockIndex: number,
  heading: string,
  language: string
): void {
  const span = document.createElement('span')
  const index = sentences.length
  registerSentence(span, text, { blockIndex, heading })
  codePlaceholders.push({ span, language, index })
  container.appendChild(span)
}

function setActiveToc(link: HTMLAnchorElement | null): void {
  for (const entry of tocEntries) entry.link.classList.toggle('is-active', entry.link === link)
}

function addTocEntry(blockIndex: number, label: string, targetId: string): void {
  const item = document.createElement('li')
  const link = document.createElement('a')
  link.className = 'or-toc-link'
  link.href = `#${targetId}`
  link.textContent = label
  link.title = t(locale, 'jump')
  link.addEventListener('click', (event) => {
    event.preventDefault()
    document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setActiveToc(link)
  })
  link.addEventListener('dblclick', (event) => {
    event.preventDefault()
    document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setActiveToc(link)
  })
  item.appendChild(link)
  tocList.appendChild(item)
  tocEntries.push({ blockIndex, link })
}

function renderDocument(rawText: string): void {
  revokeImages()
  imageReferences = new Map()
  let referenceFence = ''
  let referenceComment = false
  for (const line of rawText.split(/\r?\n/)) {
    const fence = /^\s*(`{3,}|~{3,})/.exec(line)
    if (fence) { if (!referenceFence) referenceFence = fence[1]![0]!; else if (referenceFence === fence[1]![0]) referenceFence = ''; continue }
    if (referenceFence) continue
    let current = line
    if (referenceComment) { const end = current.indexOf('-->'); if (end < 0) continue; current = current.slice(end + 3); referenceComment = false }
    current = current.replace(/<!--[\s\S]*?-->/g, '')
    if (current.includes('<!--')) { current = current.slice(0, current.indexOf('<!--')); referenceComment = true }
    const match = /^\s*\[([^\]]+)\]:\s*(\S+)(?:\s+["']([^"']*)["'])?\s*$/.exec(current)
    if (match && !imageReferences.has(match[1]!.trim().toLowerCase())) imageReferences.set(match[1]!.trim().toLowerCase(), { src: match[2]!, title: match[3] })
  }
  lastText = rawText
  const blocks = parseMarkdown(rawText)
  const firstHeading = blocks.find((block): block is HeadingBlock => block.type === 'heading')
  defaultSourceTitle = !firstHeading?.heading
  sourceTitle = firstHeading?.heading || t(locale, 'markdownTitle')
  docTitle.textContent = sourceTitle
  docTitle.title = sourceTitle
  const docKey = docKeyForText(rawText)
  lastDocKey = docKey

  selectionMode = false
  preSelectionIndex = 0
  player.stop()
  activeIndex = -1
  sentences = []
  sentenceElements = []
  codePlaceholders = []
  paragraphButtons = []
  headingStarts = new Map()
  tocEntries = []
  article.replaceChildren()
  tocList.replaceChildren()

  const addButton = (element: HTMLElement, start: number): void => {
    const end = sentences.length - 1
    if (end < start) return
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'or-paragraph-button'
    button.innerHTML = HEADPHONES
    setParagraphButton(button, 'idle', false, locale)
    element.classList.add('or-paragraph-block')
    const gutter = document.createElement('span')
    gutter.className = 'or-md-gutter'
    gutter.appendChild(button)
    element.appendChild(gutter)
    paragraphButtons.push({ button, start, end })
    button.addEventListener('click', event => {
      event.stopPropagation()
      const state = player.getState()
      if (!selectionMode && state.currentIndex >= start && state.currentIndex <= end && state.status !== 'idle') void player.toggle()
      else { exitSelectionMode(start); void player.jumpTo(start, true) }
    })
  }
  blocks.forEach((block, blockIndex) => {
    if (block.type === 'table') {
      const wrapper = document.createElement('div')
      wrapper.className = 'or-md-table-wrap'
      const table = document.createElement('table')
      const start = sentences.length
      const head = document.createElement('thead')
      const body = document.createElement('tbody')
      block.rows.forEach((row, rowIndex) => {
        const tr = document.createElement('tr')
        row.forEach((value, index) => {
          const cell = document.createElement(rowIndex === 0 ? 'th' : 'td')
          cell.style.textAlign = block.alignments[index] ?? 'left'
          appendSentences(cell, value.replace(/\\\|/g, '|'), blockIndex, block.heading)
          tr.appendChild(cell)
        })
        ;(rowIndex === 0 ? head : body).appendChild(tr)
      })
      table.appendChild(head)
      if (block.rows.length > 1) table.appendChild(body)
      wrapper.appendChild(table)
      addButton(wrapper, start)
      article.appendChild(wrapper)
      return
    }
    if (block.type === 'heading') {
      const start = sentences.length
      const headingEl = document.createElement(`h${block.level}`)
      if (block.centered) headingEl.style.textAlign = 'center'
      headingEl.id = `or-block-${blockIndex}`
      appendSentences(headingEl, block.text, blockIndex, block.heading)
      addButton(headingEl, start)
      headingStarts.set(blockIndex, start)
      addTocEntry(blockIndex, block.heading || plainHeading(block.text), headingEl.id)
      article.appendChild(headingEl)
      return
    }

    if (block.type === 'code') {
      if (currentSettings.skipCodeBlocks) {
        const pre = document.createElement('pre')
        pre.className = 'or-code-skipped'
        const code = document.createElement('code')
        code.textContent = block.code
        pre.appendChild(code)
        article.appendChild(pre)

        const note = document.createElement('div')
        note.className = 'or-meta-text'
        const phrase = block.lang
          ? t(locale, 'codeOmittedLang', { language: block.lang })
          : t(locale, 'codeOmitted')
        const start = sentences.length
        appendCodePlaceholder(note, phrase, blockIndex, block.heading, block.lang)
        addButton(note, start)
        article.appendChild(note)
      } else {
        const pre = document.createElement('pre')
        const code = document.createElement('code')
        const start = sentences.length
        appendSentences(code, block.code, blockIndex, block.heading, false)
        pre.appendChild(code)
        const wrapper = document.createElement('div')
        wrapper.appendChild(pre)
        addButton(wrapper, start)
        article.appendChild(wrapper)
      }
      return
    }

    if (block.type === 'list') {
      const list = document.createElement(block.ordered ? 'ol' : 'ul')
      for (const item of block.items) {
        const listItem = document.createElement('li')
        const start = sentences.length
        appendSentences(listItem, item, blockIndex, block.heading)
        addButton(listItem, start)
        list.appendChild(listItem)
      }
      article.appendChild(list)
      return
    }

    const element = document.createElement(block.type === 'quote' ? 'blockquote' : 'p')
    if (block.centered) element.style.textAlign = 'center'
    if (block.type === 'paragraph' && (block.text.match(/!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])|<img\b[^>]*>/gi)?.length ?? 0) > 1) element.classList.add('or-md-img-row')
    const start = sentences.length
    appendSentences(element, block.text, blockIndex, block.heading)
    addButton(element, start)
    article.appendChild(element)
  })

  progressText.textContent = `0 / ${sentences.length}`
  const currentSentences = sentences.slice()
  player.load(currentSentences, 0)

  if (currentSentences.length === 0) return

  const interactionVersion = player.getInteractionVersion()
  void orca.plugin
    .request('progress.get', { docKey })
    .then(({ progress }) => {
      if (docKey !== lastDocKey || selectionMode || player.getState().status !== 'idle' || interactionVersion !== player.getInteractionVersion()) return
      const restored =
        progress && progress.sentenceIndex > 0 && progress.sentenceIndex < currentSentences.length
          ? progress.sentenceIndex
          : 0
      if (restored > 0) {
        void player.jumpTo(restored, false)
        activateSentence(restored, true, false)
      }
    })
    .catch(() => {})
}

// ---------------------------------------------------------------------------
// Playback
// ---------------------------------------------------------------------------

const synth: SynthesizeFn = async (text, overrides, signal) => {
  const input: SynthesizeRequest = { text }
  if (overrides?.provider) input.provider = overrides.provider
  if (overrides?.voice) input.voice = overrides.voice
  if (overrides?.model) input.model = overrides.model
  if (typeof overrides?.speed === 'number') input.speed = overrides.speed
  else if (typeof currentSettings.speed === 'number') input.speed = currentSettings.speed
  return orca.plugin.request('tts.synthesize', input, signal ? { signal } : undefined)
}


function report(status: PlaybackStatus, currentIndex: number, total: number): void {
  const payload: PlaybackStateReport = {
    status,
    sourceTitle,
    currentIndex,
    totalSentences: total,
    surface: 'md-reader'
  }
  void orca.plugin.request('playback.report', payload).catch(() => {})
}

function clearActive(): void {
  if (activeIndex >= 0) sentenceElements[activeIndex]?.classList.remove('or-sentence-active')
  activeIndex = -1
}

function activateSentence(index: number, instant = false, save = true): void {
  if (index < 0 || index >= sentenceElements.length || index === activeIndex) return
  sentenceElements[activeIndex]?.classList.remove('or-sentence-active')
  activeIndex = index
  const span = sentenceElements[index]!
  span.classList.add('or-sentence-active')
  if (autoScroll) span.scrollIntoView({ behavior: instant ? 'auto' : 'smooth', block: 'center' })

  const meta = sentences[index]?.meta as SentenceMeta | undefined
  if (meta) {
    for (let i = tocEntries.length - 1; i >= 0; i--) {
      if (tocEntries[i]!.blockIndex <= meta.blockIndex) {
        setActiveToc(tocEntries[i]!.link)
        break
      }
    }
  }

  if (save) {
    void orca.plugin.request('progress.save', { docKey: lastDocKey, sentenceIndex: index }).catch(() => {})
  }
}

// 15×15 inline icons; currentColor keeps them in sync with the button theme.
const ICON_PLAY = `<svg width="15" height="15" viewBox="0 0 15 15" fill="currentColor" aria-hidden="true"><path d="M4 2.9 a .7 .7 0 0 1 1.06 -.6 l 7.1 4.4 a .7 .7 0 0 1 0 1.2 l -7.1 4.4 A .7 .7 0 0 1 4 12.1 V2.9 Z"/></svg>`
const ICON_PAUSE = `<svg width="15" height="15" viewBox="0 0 15 15" fill="currentColor" aria-hidden="true"><rect x="3" y="2.5" width="3.4" height="10" rx="0.7"/><rect x="8.6" y="2.5" width="3.4" height="10" rx="0.7"/></svg>`
const ICON_LOADING = `<svg width="15" height="15" viewBox="0 0 15 15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="7.5" cy="7.5" r="5.1" stroke-dasharray="24 32"><animateTransform attributeName="transform" type="rotate" from="0 7.5 7.5" to="360 7.5 7.5" dur="0.8s" repeatCount="indefinite"/></circle></svg>`

function setToggleIcon(button: HTMLButtonElement, status: PlaybackStatus): void {
  let icon = ICON_PLAY
  let label = t(locale, 'play')
  if (status === 'loading') {
    icon = ICON_LOADING
    label = t(locale, 'loading')
  } else if (status === 'playing') {
    icon = ICON_PAUSE
    label = t(locale, 'pause')
  } else if (status === 'paused') {
    label = t(locale, 'resume')
  }
  if (button.dataset.iconState !== status) {
    button.dataset.iconState = status
    button.innerHTML = icon
  }
  button.title = label
  button.setAttribute('aria-label', label)
}

function updateTransport(state: {
  status: PlaybackStatus
  currentIndex: number
  total: number
  error?: string
}): void {
  for (const item of paragraphButtons) setParagraphButton(item.button, state.status, !selectionMode && state.currentIndex >= item.start && state.currentIndex <= item.end, locale)
  statusDot.dataset.status = state.status
  setToggleIcon(toggleBtn, state.status)
  progressText.textContent = `${state.total > 0 ? state.currentIndex + 1 : 0} / ${state.total}`
  progressText.title = state.error ?? ''
  report(state.status, state.currentIndex, state.total)
  if (state.status === 'idle') clearActive()
}

function exitSelectionMode(resumeIndex = preSelectionIndex): void {
  if (!selectionMode) return
  selectionMode = false
  const clamped =
    sentences.length > 0 ? Math.max(0, Math.min(sentences.length - 1, resumeIndex)) : 0
  player.load(sentences, clamped)
}

function handleTransportAction(action: 'stop' | 'next' | 'prev'): void {
  exitSelectionMode(preSelectionIndex)
  if (action === 'stop') player.stop()
  else if (action === 'next') void player.next()
  else void player.prev()
}

const player = new OrcaAudioPlayer(synth, {
  onStateChange: updateTransport,
  onSentenceStart: (index) => {
    if (selectionMode) return
    activateSentence(index)
  },
  onFinish: () => {
    if (selectionMode) {
      exitSelectionMode(preSelectionIndex)
    }
  }
})

// ---------------------------------------------------------------------------
// Settings & theme
// ---------------------------------------------------------------------------

function applySettings(settings: ReaderSettings): void {
  const skipChanged = settings.skipCodeBlocks !== currentSettings.skipCodeBlocks
  const speedChanged = settings.speed !== currentSettings.speed
  const previousLocale = locale
  locale = resolveLocale(settings.language, orca.locale)
  progressText.title = translateExistingMessage(progressText.title, previousLocale, locale)
  document.documentElement.lang = locale
  applyI18nToDom(locale)
  if (defaultSourceTitle) { sourceTitle = t(locale, 'markdownTitle'); docTitle.textContent = sourceTitle; docTitle.title = sourceTitle }
  for (const entry of tocEntries) entry.link.title = t(locale, 'jump')
  for (const item of codePlaceholders) {
    const text = item.language ? t(locale, 'codeOmittedLang', { language: item.language }) : t(locale, 'codeOmitted')
    if (!selectionMode) player.updateSentenceText(item.index, text)
    const sentence = sentences[item.index]
    if (sentence) sentence.text = text
    item.span.textContent = text
  }
  if (selectionMode) selectionSentences.forEach((sentence, index) => {
    if (!sentence.generatedCodeParts) return
    const text = generatedSentenceText(sentence.generatedCodeParts, locale)
    player.updateSentenceText(index, text)
    sentence.text = text
  })
  const playback = player.getState()
  setToggleIcon(toggleBtn, playback.status)
  if (playback.status !== 'idle') report(playback.status, playback.currentIndex, playback.total)
  for (const item of paragraphButtons) setParagraphButton(item.button, playback.status, !selectionMode && playback.currentIndex >= item.start && playback.currentIndex <= item.end, locale)
  currentSettings = settings
  speedSelect.value = normalizeSpeedOption(settings.speed)
  providerSelect.value = settings.provider
  skipCodeToggle.checked = settings.skipCodeBlocks
  if (speedChanged) player.setSpeed(settings.speed)
  player.setProviderOverrides({ ...resolveProviderOverrides(settings), speed: settings.speed })
  if (skipChanged && lastText !== null) renderDocument(lastText)
}

function applyTheme(colorScheme: 'light' | 'dark'): void {
  document.documentElement.classList.toggle('light', colorScheme === 'light')
  document.documentElement.classList.toggle('dark', colorScheme === 'dark')
}

// ---------------------------------------------------------------------------
// Selection popover
// ---------------------------------------------------------------------------

let selectedText = ''
let selectionAnchor: Node | null = null

function hidePopover(): void {
  if (selectionRaf !== null) {
    window.cancelAnimationFrame(selectionRaf)
    selectionRaf = null
  }
  selectionPopover.hidden = true
}

function scheduleSelectionPopover(): void {
  if (selectionRaf !== null) return
  selectionRaf = window.requestAnimationFrame(() => {
    selectionRaf = null
    showPopoverForSelection()
  })
}

function showPopoverForSelection(): void {
  const selection = window.getSelection()
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    hidePopover()
    return
  }
  const range = selection.getRangeAt(0)
  if (!article.contains(range.commonAncestorContainer)) {
    hidePopover()
    return
  }
  const text = selection.toString().trim()
  if (!text) {
    hidePopover()
    return
  }
  selectedText = text
  selectionAnchor = range.startContainer

  const rect = range.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) {
    hidePopover()
    return
  }
  selectionPopover.hidden = false
  const width = selectionPopover.offsetWidth
  const height = selectionPopover.offsetHeight
  const desiredLeft = rect.left + rect.width / 2 - width / 2
  selectionPopover.style.left = `${Math.max(8, Math.min(window.innerWidth - width - 8, desiredLeft))}px`
  selectionPopover.style.top = `${rect.top - height - 8 > 8 ? rect.top - height - 8 : rect.bottom + 8}px`
}

function findSentenceIndex(node: Node | null): number {
  if (!node) return -1
  const element = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement
  const span = element?.closest('.or-sentence')
  if (span) {
    const value = Number((span as HTMLElement).dataset.sentenceIndex)
    if (Number.isInteger(value) && value >= 0 && value < sentences.length) return value
  }
  const rect = element?.getBoundingClientRect()
  if (!rect) return -1
  for (let i = 0; i < sentenceElements.length; i++) {
    if (sentenceElements[i]!.getBoundingClientRect().bottom >= rect.top) return i
  }
  return sentences.length - 1
}

// ---------------------------------------------------------------------------
// UI wiring
// ---------------------------------------------------------------------------

tocToggle.addEventListener('click', () => {
  const collapsed = tocSidebar.classList.toggle('or-hidden')
  tocToggle.setAttribute('aria-expanded', String(!collapsed))
})

prevBtn.addEventListener('click', () => handleTransportAction('prev'))
toggleBtn.addEventListener('click', () => void player.toggle())
nextBtn.addEventListener('click', () => handleTransportAction('next'))
stopBtn.addEventListener('click', () => handleTransportAction('stop'))

speedSelect.addEventListener('change', () => {
  const speed = Number(speedSelect.value)
  currentSettings = { ...currentSettings, speed }
  player.setSpeed(speed)
  player.setProviderOverrides({
    ...resolveProviderOverrides(currentSettings, providerSelect.value as TtsProviderId),
    speed
  })
  void orca.plugin.request('settings.update', { patch: { speed } }).catch(() => {})
})

providerSelect.addEventListener('change', () => {
  const provider = providerSelect.value as TtsProviderId
  currentSettings = { ...currentSettings, provider }
  player.setProviderOverrides({
    ...resolveProviderOverrides(currentSettings, provider),
    speed: Number(speedSelect.value)
  })
  void orca.plugin.request('settings.update', { patch: { provider } }).catch(() => {})
})

widthSelect.addEventListener('change', () => {
  widthSeq++
  const preset = parseReadingWidth(widthSelect.value)
  applyReadingWidth(preset)
  if (typeof orca.storage?.set === 'function') {
    void orca.storage.set(READING_WIDTH_KEY, preset).catch(() => {})
  }
})

type ReadingWidthPreset = 'compact' | 'medium' | 'wide' | 'full'
const READING_WIDTH_KEY = 'md:readingWidth'
const READING_WIDTH_VALUES: Record<ReadingWidthPreset, string> = {
  compact: '72ch',
  medium: '96ch',
  wide: '120ch',
  full: '100%'
}
let widthSeq = 0

function parseReadingWidth(value: unknown): ReadingWidthPreset {
  return value === 'compact' || value === 'medium' || value === 'wide' || value === 'full' ? value : 'medium'
}

function applyReadingWidth(preset: ReadingWidthPreset): void {
  article.dataset.width = preset
  article.style.maxWidth = READING_WIDTH_VALUES[preset]
  widthSelect.value = preset
}

async function loadReadingWidth(): Promise<void> {
  if (typeof orca.storage?.get !== 'function') return
  const seq = ++widthSeq
  try {
    const saved = await orca.storage.get(READING_WIDTH_KEY)
    if (seq !== widthSeq) return
    if (saved !== null && saved !== undefined) applyReadingWidth(parseReadingWidth(saved))
  } catch {
    // Keep current width preset if storage read fails.
  }
}

skipCodeToggle.addEventListener('change', () => {
  const skipCodeBlocks = skipCodeToggle.checked
  currentSettings = { ...currentSettings, skipCodeBlocks }
  if (lastText !== null) renderDocument(lastText)
  void orca.plugin.request('settings.update', { patch: { skipCodeBlocks } }).catch(() => {})
})

autoScrollToggle.addEventListener('change', () => {
  autoScroll = autoScrollToggle.checked
})

document.addEventListener('keydown', (event) => {
  const el = event.target as HTMLElement | null
  const tag = el?.tagName
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || el?.isContentEditable || el?.closest?.('button, a')) return
  if (event.metaKey || event.ctrlKey || event.altKey) return
  if (event.code === 'Space' || event.key === ' ') {
    event.preventDefault()
    void player.toggle()
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    handleTransportAction('prev')
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    handleTransportAction('next')
  } else if (event.key === 'Escape') {
    if (!selectionPopover.hidden) hidePopover()
    else {
      exitSelectionMode()
      player.stop()
    }
  }
})

article.addEventListener('mouseup', showPopoverForSelection)
article.addEventListener('keyup', showPopoverForSelection)
document.addEventListener('selectionchange', scheduleSelectionPopover)
readerScroll.addEventListener('scroll', hidePopover)
document.addEventListener('pointerdown', (event) => {
  if (selectionPopover.hidden) return
  const target = event.target
  if (target instanceof Node && selectionPopover.contains(target)) return
  hidePopover()
})
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') hidePopover()
})

speakSelectionBtn.addEventListener('click', () => {
  const text = selectedText
  hidePopover()
  window.getSelection()?.removeAllRanges()
  if (!text) return
  const chunks = splitIntoSentences(text, {
    maxChars: 260,
    skipCodeBlocks: currentSettings.skipCodeBlocks, locale
  })
  if (chunks.length === 0) return
  selectionSentences = chunks
  if (!selectionMode) {
    preSelectionIndex = activeIndex >= 0 ? activeIndex : player.getState().currentIndex
  }
  clearActive()
  selectionMode = true
  player.load(selectionSentences, 0)
  void player.play(0)
})

readFromHereBtn.addEventListener('click', () => {
  const index = findSentenceIndex(selectionAnchor)
  hidePopover()
  window.getSelection()?.removeAllRanges()
  if (index >= 0) {
    exitSelectionMode(index)
    void player.jumpTo(index, true)
  }
})

window.addEventListener('beforeunload', () => {
  revokeImages()
  if (selectionRaf !== null) {
    window.cancelAnimationFrame(selectionRaf)
    selectionRaf = null
  }
  for (const disposable of disposables) {
    disposable?.dispose()
  }
  player.dispose()
})

// ---------------------------------------------------------------------------
// Document & plugin lifecycle
// ---------------------------------------------------------------------------

async function init(): Promise<void> {
  applyReadingWidth('medium')
  void loadReadingWidth()
  if (typeof orca.storage?.onDidChange === 'function') {
    disposables.push(
      orca.storage.onDidChange(({ key }) => {
        if (key === READING_WIDTH_KEY) void loadReadingWidth()
      })
    )
  }
  void orca.plugin.request('locale.report', { locale: orca.locale || (typeof navigator !== 'undefined' ? navigator.language : '') }).catch(() => {})
  disposables.push(orca.on('theme', ({ colorScheme }) => applyTheme(colorScheme)))

  disposables.push(
    orca.plugin.on('transport.command', (command) => {
      switch (command.action) {
        case 'toggle':
          void player.toggle()
          break
        case 'stop':
          handleTransportAction('stop')
          break
        case 'next':
          handleTransportAction('next')
          break
        case 'prev':
          handleTransportAction('prev')
          break
      }
    })
  )

  disposables.push(
    orca.plugin.on('settings.changed', ({ settings }) => applySettings(settings))
  )

  try {
    const { settings } = await orca.plugin.request('settings.read', {})
    applySettings(settings)
  } catch {
    applySettings(DEFAULT_SETTINGS)
  }

  const documentDisposable = orca.document?.onDidChange((doc) => {
    if (doc.content.kind !== 'text' || doc.content.text === lastText) return
    renderDocument(doc.content.text)
  })
  if (documentDisposable) disposables.push(documentDisposable)
}

void init()
