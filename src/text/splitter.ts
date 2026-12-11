/**
 * Text normalization and sentence segmentation for Orca Reader.
 *
 * Zero third-party dependencies so the module can run inside the Orca worker
 * (Node 24) as well as in the sandboxed editor frames.
 */

export interface SentenceChunk {
  /** Monotonic id within the produced list */
  id: number
  /** Text that should be sent to the TTS engine */
  text: string
  /** Slice of the processed text (trimmed) that produced this chunk */
  rawText: string
  /** Inclusive start offset of rawText inside the processed text */
  startOffset: number
  /** Exclusive end offset of rawText inside the processed text */
  endOffset: number
  /** Nearest preceding Markdown heading, when the input contained one */
  heading?: string
  /** True when the chunk only announces a skipped code block */
  isCodePlaceholder?: boolean
  /** Provenance of generated code notices; ordinary document text is always a string part. */
  generatedCodeParts?: Array<string | { language: string }>
}

export interface SplitOptions {
  /** Language for generated spoken notices, not for the document's own text. */
  locale?: 'zh-CN' | 'en'
  /** Maximum number of characters per spoken sentence. Defaults to 260. */
  maxChars?: number
  /** Replace fenced code blocks with a spoken placeholder. Defaults to true. */
  skipCodeBlocks?: boolean
  /**
   * Run cleanMarkdownForSpeech() over the input before splitting.
   * Defaults to false. Offsets are always reported against the processed text.
   */
  stripMarkdown?: boolean
}

/** Kept below the 280 character Orca IPC limit for a single TTS request. */
export const DEFAULT_MAX_CHARS = 260

const FENCED_CODE_PATTERN = /^```([^\n`]*)\n([\s\S]*?)^```[ \t]*$/gm

const INLINE_TOKEN = '\u0000'

const ABBREVIATIONS = new Set([
  'al.',
  'cf.',
  'dr.',
  'eq.',
  'etc.',
  'fig.',
  'i.e.',
  'jr.',
  'mr.',
  'mrs.',
  'ms.',
  'no.',
  'prof.',
  'sr.',
  'st.',
  'vs.'
])

const CJK_CHAR_CLASS =
  '\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff\\u3000-\\u303f\\uff01-\\uff65'

const CJK_JOIN_PATTERN = new RegExp(
  `([${CJK_CHAR_CLASS}])[ \\t]*\\n[ \\t]*(?=[${CJK_CHAR_CLASS}])`,
  'g'
)

const HYPHEN_JOIN_PATTERN = /([A-Za-z])-[ \t]*\n[ \t]*(?=[A-Za-z])/g

// ---------------------------------------------------------------------------
// Character helpers
// ---------------------------------------------------------------------------

function isWhitespace(ch: string): boolean {
  return ch !== '' && /\s/.test(ch)
}

function isPrimaryBoundary(ch: string): boolean {
  return (
    ch === '。' || ch === '！' || ch === '？' || ch === '；' || ch === '!' || ch === '?' || ch === ';'
  )
}

function isSecondaryBoundary(ch: string): boolean {
  return ch === '，' || ch === '、' || ch === '：' || ch === ',' || ch === ':'
}

function isCloser(ch: string): boolean {
  return ch !== '' && '”’」』》）》】〕〗〙〛"\')]}'.includes(ch)
}

function isAsciiLetter(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')
}

function isAsciiDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9'
}

function normalizeSpokenWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function isPunctuationOnly(value: string): boolean {
  return /^[\p{P}\p{S}\s]+$/u.test(value)
}

function normalizeMaxChars(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_MAX_CHARS
  return Math.max(1, Math.floor(value))
}

// ---------------------------------------------------------------------------
// Markdown cleaning
// ---------------------------------------------------------------------------

function stripFrontmatter(text: string): string {
  if (!/^---[ \t]*\n/.test(text)) return text
  const match = /^---[ \t]*\n[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(text)
  return match ? text.slice(match[0].length) : text
}

function isHorizontalRuleLine(line: string): boolean {
  return /^ {0,3}(?:(?:-{3,})|(?:\*{3,})|(?:_ {0,2}){3,}|={3,})[ \t]*$/.test(line)
}

function codeBlockPlaceholder(langRaw: string, locale: 'zh-CN' | 'en' = 'zh-CN'): string {
  const lang = langRaw.trim().split(/\s+/)[0] ?? ''
  if (locale === 'en') return lang === '' ? '(Code block omitted)' : `(${lang} code block omitted)`
  return lang === '' ? '（此处省略一段代码）' : `（此处省略一段 ${lang} 代码）`
}

/**
 * Turn Markdown into plain, readable text suitable for speech synthesis.
 *
 * YAML frontmatter is removed, fenced code blocks become a short placeholder
 * (unless `skipCodeBlocks` is false) and inline syntax is stripped while the
 * readable text and paragraph breaks are preserved.
 */
export function cleanMarkdownForSpeech(
  markdown: string,
  options: { skipCodeBlocks?: boolean; locale?: 'zh-CN' | 'en' } = {}
): string {
  const skipCodeBlocks = options.skipCodeBlocks !== false
  const codeBlocks: string[] = []

  let text = markdown.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  text = stripFrontmatter(text)

  text = text.replace(
    FENCED_CODE_PATTERN,
    (_match: string, langRaw: string, code: string): string => {
      if (!skipCodeBlocks) {
        codeBlocks.push(code.replace(/\n+$/, ''))
        return `${INLINE_TOKEN}B${codeBlocks.length - 1}${INLINE_TOKEN}`
      }
      return codeBlockPlaceholder(langRaw, options.locale)
    }
  )

  // Inline code is protected so its content is never treated as emphasis.
  const inlineCode: string[] = []
  text = text.replace(/`([^`\n]+)`/g, (_match: string, code: string): string => {
    inlineCode.push(code)
    return `${INLINE_TOKEN}C${inlineCode.length - 1}${INLINE_TOKEN}`
  })

  text = text.replace(/<!--[\s\S]*?-->/g, '')
  text = text.replace(/^\s*\[[^\]]+\]:\s*\S+[^\n]*$/gm, '')
  text = text.replace(/<\/?[a-zA-Z][a-zA-Z0-9-]*(?:[ \t]+[a-zA-Z_:][\w:.-]*[ \t]*=[ \t]*(?:"[^"<>\n]*"|'[^'<>\n]*'|[^\s<>`=]+))*[ \t]*\/?>/g, '')

  const lines = text.split('\n')
  const cleanedLines: string[] = []
  let inTable = false
  const isSeparator = (line: string): boolean => {
    const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|')
    return line.includes('|') && cells.every(cell => /^\s*:?-+:?\s*$/.test(cell))
  }
  const cellCount = (line: string): number => {
    let value = line.trim().replace(/^\|/, '')
    if (value.endsWith('|') && !value.endsWith('\\|')) value = value.slice(0, -1)
    let count = 1, ticks = 0
    for (let i = 0; i < value.length; i++) {
      if (value[i] === '\\' && value[i + 1] === '|') { i++; continue }
      if (value[i] === '`') { let end = i + 1; while (value[end] === '`') end++; const length = end - i; if (!ticks) ticks = length; else if (ticks === length) ticks = 0; i = end - 1; continue }
      if (value[i] === '|' && !ticks) count++
    }
    return count
  }
  const speechTableLine = (line: string): string => {
    let output = '', code = 0
    for (let i = 0; i < line.length; i++) {
      const char = line[i]!
      if (char === '\\' && line[i + 1] === '|') { output += '|'; i++; continue }
      if (char === '`') { let end = i + 1; while (line[end] === '`') end++; const length = end - i; if (!code) code = length; else if (code === length) code = 0; output += line.slice(i, end); i = end - 1; continue }
      output += char === '|' && !code ? ' ' : char
    }
    return output.trim()
  }
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex]!
    if (isSeparator(line) && lineIndex > 0 && lines[lineIndex - 1]!.includes('|') && cellCount(line) === cellCount(lines[lineIndex - 1]!)) { inTable = true; cleanedLines.push(''); continue }
    const next = lines[lineIndex + 1] ?? ''
    const header = line.includes('|') && isSeparator(next) && cellCount(line) === cellCount(next)
    if (inTable && !line.includes('|')) inTable = false
    if (isHorizontalRuleLine(line)) {
      cleanedLines.push('')
      continue
    }
    let current = header || inTable ? speechTableLine(line) : line
    // Blockquotes: remove the leading ">" markers.
    while (/^ {0,3}>[ \t]?/.test(current)) {
      current = current.replace(/^ {0,3}>[ \t]?/, '')
    }
    // Headings: drop the leading marker and an optional trailing marker run.
    current = current
      .replace(/^ {0,3}#{1,6}[ \t]+/, '')
      .replace(/[ \t]+#+[ \t]*$/, '')
    // List items: drop bullets and ordered-list numbers.
    current = current.replace(/^[ \t]*(?:[-*+]|\d{1,3}[.)])[ \t]+/, '')
    cleanedLines.push(current)
  }
  text = cleanedLines.join('\n')

  // Images disappear completely, links keep their label.
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  text = text.replace(/!\[[^\]]*\]\[[^\]]*\]/g, '')
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  text = text.replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')

  text = text.replace(/\*\*\*(?=\S)([^*\n]*?\S)\*\*\*/g, '$1')
  text = text.replace(/___(?=\S)([^_\n]*?\S)___/g, '$1')
  text = text.replace(/\*\*(?=\S)([^*\n]*?\S)\*\*/g, '$1')
  text = text.replace(/__(?=\S)([^_\n]*?\S)__/g, '$1')
  text = text.replace(/(?<![A-Za-z0-9_])_(?=\S)([^_\n]*?\S)_(?![A-Za-z0-9_])/g, '$1')
  text = text.replace(/(?<![A-Za-z0-9*])\*(?=\S)([^*\n]*?\S)\*(?![A-Za-z0-9*])/g, '$1')
  text = text.replace(/~~(?=\S)([^\n]*?\S)~~/g, '$1')

  // Whitespace hygiene: keep paragraph breaks, drop trailing spaces.
  text = text.replace(/[ \t]+\n/g, '\n')
  text = text.replace(/\n{3,}/g, '\n\n')
  text = text.replace(/[ \t]{2,}/g, ' ')

  const restore = (value: string): string =>
    value
      .replace(
        new RegExp(`${INLINE_TOKEN}C(\\d+)${INLINE_TOKEN}`, 'g'),
        (_match: string, index: string): string => inlineCode[Number(index)] ?? ''
      )
      .replace(
        new RegExp(`${INLINE_TOKEN}B(\\d+)${INLINE_TOKEN}`, 'g'),
        (_match: string, index: string): string => codeBlocks[Number(index)] ?? ''
      )

  return restore(text).trim()
}

// ---------------------------------------------------------------------------
// Line wrap merging (single-column Chinese PDFs and wrapped text)
// ---------------------------------------------------------------------------

/**
 * Join soft line wraps: CJK↔CJK without a space, hyphenated Latin words
 * without the hyphen, other Latin wraps with one space. Blank lines
 * (paragraph breaks) are preserved.
 */
export function mergeChineseLineWraps(text: string): string {
  let result = text.replace(/\r\n?/g, '\n')
  result = result.replace(/[ \t]+\n/g, '\n')
  result = result.replace(/\n{3,}/g, '\n\n')

  result = result.replace(CJK_JOIN_PATTERN, '$1')
  result = result.replace(HYPHEN_JOIN_PATTERN, '$1')
  result = result.replace(/(?<!\n)\n(?!\n)/g, ' ')
  result = result.replace(/[ \t]{2,}/g, ' ')

  return result
}

// ---------------------------------------------------------------------------
// Sentence splitting
// ---------------------------------------------------------------------------

function isSentenceDot(text: string, index: number): boolean {
  const prev = text.charAt(index - 1)
  const next = text.charAt(index + 1)

  // Decimal numbers such as 3.14.
  if (isAsciiDigit(prev) && isAsciiDigit(next)) return false
  // Ellipsis such as "..." or "..".
  if (prev === '.') return false
  // A dot must be followed by whitespace, a closing character or the end.
  if (next !== '' && !isWhitespace(next) && !isCloser(next)) return false

  const before = text.slice(Math.max(0, index - 8), index).toLowerCase()
  // Dotted abbreviations such as "e.g." and "i.e.".
  if (/(?:^|[^a-z])(?:[a-z]\.)+[a-z]$/.test(before)) return false

  let wordStart = index
  while (wordStart > 0 && isAsciiLetter(text.charAt(wordStart - 1))) wordStart -= 1
  const word = text.slice(wordStart, index)

  if (word.length === 0) return true
  if (ABBREVIATIONS.has(`${word.toLowerCase()}.`)) return false
  // Single capital initials such as "J. Smith".
  if (word.length === 1 && word === word.toUpperCase()) return false

  return true
}

function consumeClosers(text: string, index: number): number {
  let end = index
  while (end < text.length && isCloser(text.charAt(end))) end += 1
  return end
}

function consumeClosersBounded(text: string, index: number, limit: number): number {
  let end = index
  while (end < limit && isCloser(text.charAt(end))) end += 1
  return end
}

function findBoundary(text: string, start: number): number {
  let index = start
  while (index < text.length) {
    const ch = text.charAt(index)

    if (ch === '\n') {
      let probe = index + 1
      while (probe < text.length && (text.charAt(probe) === ' ' || text.charAt(probe) === '\t')) {
        probe += 1
      }
      const next = text.charAt(probe)
      if (next === '' || next === '\n') return index
      index += 1
      continue
    }

    if (isPrimaryBoundary(ch)) {
      let end = index + 1
      while (end < text.length && isPrimaryBoundary(text.charAt(end))) end += 1
      return consumeClosers(text, end)
    }

    if (ch === '.' && isSentenceDot(text, index)) {
      return consumeClosers(text, index + 1)
    }

    index += 1
  }
  return -1
}

/**
 * Split [start, end) into ranges of at most maxChars characters, preferring
 * secondary punctuation then whitespace, and hard-cutting as a last resort.
 */
function splitLongRange(
  text: string,
  start: number,
  end: number,
  maxChars: number
): Array<{ start: number; end: number }> {
  const pieces: Array<{ start: number; end: number }> = []
  let cursor = start
  const minSecondary = Math.floor(maxChars / 2)

  while (end - cursor > maxChars) {
    let limit = cursor + maxChars
    // Never cut a surrogate pair in half.
    const tail = text.charCodeAt(limit)
    if (tail >= 0xdc00 && tail <= 0xdfff) limit -= 1

    let cut = -1
    for (let probe = limit - 1; probe >= cursor + minSecondary; probe -= 1) {
      if (isSecondaryBoundary(text.charAt(probe))) {
        cut = probe + 1
        break
      }
    }

    if (cut > cursor) {
      cut = consumeClosersBounded(text, cut, limit)
    } else {
      let space = -1
      for (let probe = limit - 1; probe > cursor; probe -= 1) {
        if (isWhitespace(text.charAt(probe))) {
          space = probe
          break
        }
      }
      cut = space > cursor ? space + 1 : limit
    }

    if (cut <= cursor) cut = Math.min(end, cursor + maxChars)
    pieces.push({ start: cursor, end: cut })
    cursor = cut
    while (cursor < end && isWhitespace(text.charAt(cursor))) cursor += 1
  }

  if (cursor < end) pieces.push({ start: cursor, end })
  return pieces
}

function extractHeadingTexts(markdown: string): string[] {
  const headings: string[] = []
  const lines = stripFrontmatter(markdown.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')).split(
    '\n'
  )
  let inFence = false
  for (const line of lines) {
    if (/^ {0,3}```/.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    const match = /^ {0,3}#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(line)
    const heading = match?.[1]
    if (heading !== undefined) headings.push(heading.trim())
  }
  return headings
}

/**
 * Split text into speech-friendly sentence chunks.
 *
 * Sentences end on Chinese/English terminal punctuation or paragraph breaks,
 * closing quotes stay attached, decimals and common abbreviations are not
 * broken, and anything longer than `maxChars` is split further so that no
 * chunk exceeds the configured limit.
 */
export function splitIntoSentences(text: string, options: SplitOptions = {}): SentenceChunk[] {
  const maxChars = normalizeMaxChars(options.maxChars)
  const skipCodeBlocks = options.skipCodeBlocks !== false

  // Replace fenced blocks with unique source markers before cleaning. The markers
  // cannot collide with document text, so identical user-written phrases remain text.
  let prefix = 'ORCAREADERCODETOKEN'
  while (text.includes(prefix)) prefix += 'X'
  const languages: string[] = []
  const marked = skipCodeBlocks ? text.replace(FENCED_CODE_PATTERN, (_match, langRaw: string) => {
    const index = languages.push(langRaw.trim().split(/\s+/)[0] ?? '') - 1
    return `${prefix}${index}END`
  }) : text
  const prepared = options.stripMarkdown === true
    ? cleanMarkdownForSpeech(marked, { skipCodeBlocks: false, locale: options.locale })
    : marked.replace(/\r\n?/g, '\n')
  const generated: Array<{ start: number; end: number; language: string }> = []
  const tokenPattern = new RegExp(`${prefix}(\\d+)END`, 'g')
  let working = '', cursor = 0
  for (const match of prepared.matchAll(tokenPattern)) {
    working += prepared.slice(cursor, match.index)
    const language = languages[Number(match[1])]!
    const start = working.length
    working += codeBlockPlaceholder(language, options.locale)
    generated.push({ start, end: working.length, language })
    cursor = match.index! + match[0].length
  }
  working += prepared.slice(cursor)

  const pendingHeadings = extractHeadingTexts(text)
  let headingIndex = 0
  let currentHeading: string | undefined

  const chunks: SentenceChunk[] = []
  let nextId = 0
  const length = working.length

  const emitRange = (rangeStart: number, rangeEnd: number): void => {
    const raw = working.slice(rangeStart, rangeEnd)
    const content = raw.trim()
    if (content.length === 0) return

    const display = normalizeSpokenWhitespace(content)
    if (display.length === 0 || isPunctuationOnly(display)) return

    const leading = raw.length - raw.trimStart().length
    const chunk: SentenceChunk = {
      id: nextId,
      text: display,
      rawText: content,
      startOffset: rangeStart + leading,
      endOffset: rangeStart + leading + content.length
    }
    nextId += 1
    if (currentHeading !== undefined) chunk.heading = currentHeading
    const occurrences = generated.filter(item => item.start >= chunk.startOffset && item.end <= chunk.endOffset)
    if (occurrences.length) {
      let offset = chunk.startOffset
      chunk.generatedCodeParts = []
      for (const item of occurrences) {
        chunk.generatedCodeParts.push(working.slice(offset, item.start), { language: item.language })
        offset = item.end
      }
      chunk.generatedCodeParts.push(working.slice(offset, chunk.endOffset))
      chunk.isCodePlaceholder = occurrences.length === 1 && chunk.startOffset === occurrences[0]!.start && chunk.endOffset === occurrences[0]!.end
    }
    chunks.push(chunk)
  }

  let index = 0
  while (index < length) {
    while (index < length && isWhitespace(working.charAt(index))) index += 1
    if (index >= length) break

    const start = index
    const boundary = findBoundary(working, start)
    const end = boundary >= 0 ? boundary : length

    const content = working.slice(start, end).trim()
    if (content.length > 0) {
      const display = normalizeSpokenWhitespace(content)

      // The heading title may arrive with or without its "#" markers.
      const nextHeading = pendingHeadings[headingIndex]
      const withoutMarkers = display.replace(/^#{1,6}[ \t]+/, '')
      if (nextHeading !== undefined && (nextHeading === display || nextHeading === withoutMarkers)) {
        currentHeading = nextHeading
        headingIndex += 1
      }

      if (display.length <= maxChars) {
        emitRange(start, end)
      } else {
        for (const piece of splitLongRange(working, start, end, maxChars)) {
          emitRange(piece.start, piece.end)
        }
      }
    }

    index = end > start ? end : start + 1
  }

  return chunks
}

export function generatedSentenceText(parts: NonNullable<SentenceChunk['generatedCodeParts']>, locale: 'zh-CN' | 'en'): string {
  return normalizeSpokenWhitespace(parts.map(part => typeof part === 'string' ? part : codeBlockPlaceholder(part.language, locale)).join(''))
}
