import { staticMessages } from './static-i18n.ts'
import { dynamicMessages } from './dynamic-i18n.ts'
/** UI language selection, shared by the isolated frames and worker. */
export type Locale = 'zh-CN' | 'en'
export type LanguageSetting = 'auto' | Locale

export const messages = {
  'zh-CN': {
    ...staticMessages['zh-CN'],
    ...dynamicMessages['zh-CN'],
    play: '播放', pause: '暂停', resume: '继续', loading: '加载中…', stop: '停止',
    previous: '上一句', next: '下一句', options: '选项', speed: '语速',
    clipboardEmpty: '剪贴板为空，请先复制需要朗读的文字。',
    clipboardFailed: '读取剪贴板失败：{error}', clipboardTitle: '剪贴板内容',
    agentEmpty: '未找到可朗读的大模型回复。', agentFailed: '读取大模型回复失败：{error}',
    agentTitle: '大模型回复', statusHint: '点击播放/暂停', statusLoading: '加载', statusPaused: '暂停',
    emptySpeech: '待朗读文本不能为空', tooLong: '单句长度 {length} 超过上限 {max} 字符，请先分句',
    fishKeyMissing: '请先在设置中填写 Fish Audio API Key，或选择无需密钥的 Edge TTS 或 macOS 语音。',
    paragraphPause: '暂停朗读', paragraphResume: '继续朗读', paragraphPlay: '从本段朗读',
    pdfCanvasError: '无法创建 PDF 画布', pdfLoading: '正在读取 PDF…', pdfEmpty: '没有可朗读的文本', pdfRestored: '已恢复上次阅读位置', pdfFailed: 'PDF 加载失败：{error}',
    markdownTitle: 'Markdown 文档', jump: '点击跳转', codeOmitted: '（此处省略一段代码）', codeOmittedLang: '（此处省略一段 {language} 代码）',
    readingWidth: '阅读宽度', widthCompact: '紧凑 (72ch)', widthMedium: '适中 (96ch)', widthWide: '宽屏 (120ch)', widthFull: '满宽 (100%)',
    language: '语言', languageAuto: '跟随系统', chinese: '简体中文', english: 'English', playbackFailed: '播放失败：{error}', synthesisFailed: 'TTS 合成失败：{error}',
    statusIdle: '未播放', statusPlaying: '播放中', statusLoadingLabel: '加载中', statusPausedLabel: '已暂停', progressLabel: '朗读进度', progressValue: '{current} / {total} 句，{status}', freeVoices: 'Edge TTS 和 macOS 系统语音免费使用，无需 API Key。',
    fishTimeout: 'Fish Audio 请求超时', fishFailed: 'Fish Audio 请求失败', fishHttp: 'Fish Audio 请求失败 (HTTP {status})', fishHttpDetails: 'Fish Audio 请求失败 (HTTP {status}): {details}',
    invalidFile: '仅允许读取 .pdf / .md / .txt 文档', outsideWorkspace: '文件路径不在当前 Orca 工作区范围内', notFile: '目标不是普通文件', fileTooLarge: '文档超过 64 MB 大小上限',
    openaiHttp: 'OpenAI 兼容 TTS 请求失败 (HTTP {status}): {details}', edgeNoAudio: 'Edge TTS 未返回音频', edgeInvalidFrame: 'Edge TTS 音频数据帧无效', edgeInvalidHeader: 'Edge TTS 音频数据帧头无效', macOnly: 'macOS 系统语音仅在 macOS 上可用'
  },
  en: {
    ...staticMessages.en,
    ...dynamicMessages.en,
    play: 'Play', pause: 'Pause', resume: 'Resume', loading: 'Loading…', stop: 'Stop',
    previous: 'Previous sentence', next: 'Next sentence', options: 'Options', speed: 'Speed',
    clipboardEmpty: 'The clipboard is empty. Copy some text to read aloud.',
    clipboardFailed: 'Could not read the clipboard: {error}', clipboardTitle: 'Clipboard',
    agentEmpty: 'No agent reply is available to read aloud.', agentFailed: 'Could not read the agent reply: {error}',
    agentTitle: 'Agent reply', statusHint: 'Click to play or pause', statusLoading: 'Loading', statusPaused: 'Paused',
    emptySpeech: 'Text to read aloud cannot be empty', tooLong: 'The sentence has {length} characters; split it into sentences of at most {max} characters.',
    fishKeyMissing: 'Add a Fish Audio API key in Settings, or choose Edge TTS or macOS voice without a key.',
    paragraphPause: 'Pause reading', paragraphResume: 'Resume reading', paragraphPlay: 'Read from this paragraph',
    pdfCanvasError: 'Could not create the PDF canvas', pdfLoading: 'Loading PDF…', pdfEmpty: 'No text is available to read', pdfRestored: 'Restored your reading position', pdfFailed: 'Could not load PDF: {error}',
    markdownTitle: 'Markdown Document', jump: 'Jump to section', codeOmitted: '(Code block omitted)', codeOmittedLang: '({language} code block omitted)',
    readingWidth: 'Reading width', widthCompact: 'Compact (72ch)', widthMedium: 'Medium (96ch)', widthWide: 'Wide (120ch)', widthFull: 'Full width (100%)',
    language: 'Language', languageAuto: 'System Default', chinese: '简体中文', english: 'English', playbackFailed: 'Playback failed: {error}', synthesisFailed: 'Speech synthesis failed: {error}',
    statusIdle: 'Idle', statusPlaying: 'Playing', statusLoadingLabel: 'Loading', statusPausedLabel: 'Paused', progressLabel: 'Reading progress', progressValue: '{current} / {total} sentences, {status}', freeVoices: 'Edge TTS and macOS voices are free and do not require an API key.',
    fishTimeout: 'Fish Audio request timed out', fishFailed: 'Fish Audio request failed', fishHttp: 'Fish Audio request failed (HTTP {status})', fishHttpDetails: 'Fish Audio request failed (HTTP {status}): {details}',
    invalidFile: 'Only .pdf, .md, and .txt files can be read', outsideWorkspace: 'The file is outside the current Orca workspace', notFile: 'The selected path is not a regular file', fileTooLarge: 'The document exceeds the 64 MB size limit',
    openaiHttp: 'OpenAI-compatible TTS failed (HTTP {status}): {details}', edgeNoAudio: 'Edge TTS returned no audio', edgeInvalidFrame: 'Invalid Edge TTS audio frame', edgeInvalidHeader: 'Invalid Edge TTS audio frame header', macOnly: 'macOS say TTS is only available on macOS'
  }
} as const satisfies Record<Locale, Record<string, string>>

export type MessageKey = keyof typeof messages.en
type SameKeys<A, B> = Exclude<keyof A, keyof B> extends never ? Exclude<keyof B, keyof A> extends never ? true : false : false
const dictionariesHaveSameKeys: SameKeys<typeof messages.en, typeof messages['zh-CN']> = true
void dictionariesHaveSameKeys

/** A supplied host locale wins over navigator; absent worker globals are safe. */
export function resolveLocale(setting: LanguageSetting | undefined, hostLocale?: string, browserLocale?: string): Locale {
  if (setting === 'zh-CN' || setting === 'en') return setting
  const locale = hostLocale?.trim() || browserLocale?.trim() ||
    (typeof navigator !== 'undefined' ? navigator.language : '')
  return /^zh/i.test(locale) ? 'zh-CN' : 'en'
}

export function t(locale: Locale, key: MessageKey, params: Record<string, string | number> = {}): string {
  return messages[locale][key].replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match)
}

/** Re-express an already displayed plugin message while keeping its parameters as text. */
export function translateExistingMessage(text: string, from: Locale, to: Locale, depth = 0): string {
  if (from === to || !text || depth > 1) return text
  for (const key of Object.keys(messages.en) as MessageKey[]) {
    const template: string = messages[from][key]
    const names: string[] = []
    let pattern = '^', position = 0
    for (const match of template.matchAll(/\{(\w+)\}/g)) {
      pattern += template.slice(position, match.index).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([\\s\\S]*?)'
      names.push(match[1]!); position = match.index! + match[0].length
    }
    pattern += template.slice(position).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'
    const matched = new RegExp(pattern).exec(text)
    if (!matched) continue
    const params: Record<string, string> = {}
    names.forEach((name, index) => { const value = matched[index + 1]!; params[name] = name === 'error' ? translateExistingMessage(value, from, to, depth + 1) : value })
    return t(to, key, params)
  }
  return text
}

/** Translate only explicitly marked nodes and attributes, never interpret markup. */
export function applyI18nToDom(locale: Locale, root: ParentNode = document): void {
  if (typeof root.querySelectorAll !== 'function') return
  const isDocumentContent = (node: HTMLElement): boolean =>
    typeof node.closest === 'function' && Boolean(node.closest('.or-md-article, .or-pdf-pages, #workspace-docs-list, #sentence-list, #doc-sentence-list, #agent-list'))
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach(node => {
    if (isDocumentContent(node)) return
    const key = node.dataset.i18n as MessageKey | undefined
    if (key && key in messages.en) node.textContent = t(locale, key)
  })
  for (const attr of ['title', 'placeholder', 'aria-label'] as const) {
    root.querySelectorAll<HTMLElement>(`[data-i18n-${attr}]`).forEach(node => {
      if (isDocumentContent(node)) return
      const key = node.getAttribute(`data-i18n-${attr}`) as MessageKey | null
      if (key && key in messages.en) node.setAttribute(attr, t(locale, key))
    })
  }
}
