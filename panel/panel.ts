import { TextCMapReaderFactory } from '../shared/pdf-cmaps.ts'
import { docKeyForPdfBytes, docKeyForText } from '../shared/doc-key.ts'
import '../src/protocol.ts'
import type {
  AgentReplySummary,
  CacheStats,
  PlaybackStatus,
  WorkspaceDocItem
} from '../src/protocol.ts'
import * as pdfjsLib from 'pdfjs-dist'
import { buildPdfSentencesFromPages, readRawPdfPage, type RawPdfPage } from './pdf-pages.ts'
import {
  DEFAULT_SETTINGS,
  type FishAudioModel,
  type ReaderSettings,
  type TtsProviderId,
  type VoiceOption
} from '../src/tts/types.ts'
import {
  cleanMarkdownForSpeech,
  splitIntoSentences,
  type SentenceChunk
} from '../src/text/splitter.ts'
import { OrcaAudioPlayer, type PlayableSentence } from '../shared/audio-player.ts'

pdfjsLib.GlobalWorkerOptions.workerSrc = '../editor/pdf/vendor/pdf.worker.min.mjs'

type TabId = 'docs' | 'text' | 'agent' | 'settings'
type QueueOwner = 'text' | 'docs'
type DocExt = WorkspaceDocItem['ext']
type ToastTone = 'info' | 'success' | 'error'

interface DocSentence extends PlayableSentence {
  page?: number
}

interface LoadedDocument {
  docKey: string
  name: string
  ext: DocExt
  kind: 'pdf' | 'md' | 'txt'
  numPages: number
  sentences: DocSentence[]
  pageStartIndices: Map<number, number>
  currentIndex: number
  rawPdfPages?: RawPdfPage[]
  rawText?: string
}

const ICON_PLAY =
  '<svg class="or-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="7 4 19 12 7 20 7 4" fill="currentColor" /></svg>'
const ICON_PAUSE =
  '<svg class="or-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" /><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" /></svg>'
const ICON_LOADING =
  '<svg class="or-icon or-spin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" opacity="0.25" /><path d="M21 12a9 9 0 0 0-9-9" /></svg>'

const SUPPORTED_DOC_EXTS = new Set<DocExt>(['.pdf', '.md', '.markdown', '.mdx', '.txt'])

const BUILTIN_EDGE_VOICES: VoiceOption[] = [
  { id: 'zh-CN-XiaoxiaoNeural', name: '晓晓 (女声 · 中文普通话)', locale: 'zh-CN', provider: 'edge-tts' },
  { id: 'zh-CN-YunxiNeural', name: '云希 (男声 · 中文普通话)', locale: 'zh-CN', provider: 'edge-tts' },
  { id: 'zh-CN-XiaoyiNeural', name: '晓伊 (女声 · 中文普通话)', locale: 'zh-CN', provider: 'edge-tts' },
  { id: 'zh-CN-YunjianNeural', name: '云健 (男声 · 中文普通话)', locale: 'zh-CN', provider: 'edge-tts' },
  { id: 'zh-HK-HiuGaaiNeural', name: '曉佳 (女聲 · 粵語)', locale: 'zh-HK', provider: 'edge-tts' },
  { id: 'zh-TW-HsiaoChenNeural', name: '曉臻 (女聲 · 國語)', locale: 'zh-TW', provider: 'edge-tts' },
  { id: 'en-US-AriaNeural', name: 'Aria (Female · en-US)', locale: 'en-US', provider: 'edge-tts' },
  { id: 'en-US-GuyNeural', name: 'Guy (Male · en-US)', locale: 'en-US', provider: 'edge-tts' }
]

const CUSTOM_VOICE_OPTION = '__custom__'

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id)
  if (!el) {
    throw new Error(`Missing required element #${id}`)
  }
  return el as T
}

function formatError(err: unknown): string {
  if (err instanceof Error && err.message.trim()) return err.message
  if (typeof err === 'string' && err.trim()) return err
  return '操作失败，请稍后重试'
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatRelativeTime(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return ''
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (diffSec < 60) return '刚刚'
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`
  const d = new Date(ts)
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hour = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${month}-${day} ${hour}:${min}`
}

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

function applyTheme(colorScheme: 'light' | 'dark'): void {
  document.documentElement.classList.toggle('dark', colorScheme === 'dark')
  document.documentElement.classList.toggle('light', colorScheme === 'light')
}

// ---------------------------------------------------------------------------
// DOM references
// ---------------------------------------------------------------------------

const statusDot = byId<HTMLSpanElement>('status-dot')
const sourceTitleEl = byId<HTMLSpanElement>('source-title')
const sentenceProgressEl = byId<HTMLSpanElement>('sentence-progress')

const btnPrev = byId<HTMLButtonElement>('btn-prev')
const btnToggle = byId<HTMLButtonElement>('btn-toggle')
const btnNext = byId<HTMLButtonElement>('btn-next')
const btnStop = byId<HTMLButtonElement>('btn-stop')
const speedSelect = byId<HTMLSelectElement>('speed-select')
const providerSelect = byId<HTMLSelectElement>('provider-select')

const tabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.or-tab[data-tab]'))
const tabPanels: Record<TabId, HTMLElement> = {
  docs: byId<HTMLElement>('tabpanel-docs'),
  text: byId<HTMLElement>('tabpanel-text'),
  agent: byId<HTMLElement>('tabpanel-agent'),
  settings: byId<HTMLElement>('tabpanel-settings')
}

// Tab 1: Document companion
const docPickerCard = byId<HTMLDivElement>('doc-picker-card')
const btnChooseDoc = byId<HTMLButtonElement>('btn-choose-doc')
const docFileInput = byId<HTMLInputElement>('doc-file-input')
const docsWorkspaceNameEl = byId<HTMLSpanElement>('docs-workspace-name')
const btnRefreshDocs = byId<HTMLButtonElement>('btn-refresh-docs')
const workspaceDocsListEl = byId<HTMLDivElement>('workspace-docs-list')
const docReaderCard = byId<HTMLDivElement>('doc-reader-card')
const docActiveBadgeEl = byId<HTMLSpanElement>('doc-active-badge')
const docActiveNameEl = byId<HTMLSpanElement>('doc-active-name')
const btnToggleDocPicker = byId<HTMLButtonElement>('btn-toggle-doc-picker')
const docPageJumpEl = byId<HTMLDivElement>('doc-page-jump')
const docPageSelect = byId<HTMLSelectElement>('doc-page-select')
const docPageTotalEl = byId<HTMLSpanElement>('doc-page-total')
const docProgressMetaEl = byId<HTMLSpanElement>('doc-progress-meta')
const docLoadingStatusEl = byId<HTMLDivElement>('doc-loading-status')
const docSentenceListEl = byId<HTMLDivElement>('doc-sentence-list')

// Tab 2: Custom text
const textInput = byId<HTMLTextAreaElement>('custom-text-input')
const btnReadText = byId<HTMLButtonElement>('btn-read-text')
const btnReadClipboard = byId<HTMLButtonElement>('btn-read-clipboard')
const btnClearText = byId<HTMLButtonElement>('btn-clear-text')
const chkSkipCode = byId<HTMLInputElement>('chk-skip-code')
const queueLabelEl = byId<HTMLSpanElement>('queue-label')
const queueCountEl = byId<HTMLSpanElement>('queue-count')
const sentenceListEl = byId<HTMLDivElement>('sentence-list')

// Tab 2: Agent replies
const btnRefreshAgent = byId<HTMLButtonElement>('btn-refresh-agent')
const chkAutoReadAgent = byId<HTMLInputElement>('chk-auto-read-agent')
const agentListEl = byId<HTMLDivElement>('agent-list')

// Tab 3: Settings
const settingsForm = byId<HTMLFormElement>('settings-form')
const settingProvider = byId<HTMLSelectElement>('setting-provider')
const settingSkipCode = byId<HTMLInputElement>('setting-skip-code')
const settingFilterPdf = byId<HTMLInputElement>('setting-filter-pdf')
const settingFishKey = byId<HTMLInputElement>('setting-fish-key')
const settingFishModel = byId<HTMLSelectElement>('setting-fish-model')
const settingFishRef = byId<HTMLInputElement>('setting-fish-ref')
const settingFishUrl = byId<HTMLInputElement>('setting-fish-url')
const settingEdgeVoiceSelect = byId<HTMLSelectElement>('setting-edge-voice-select')
const settingEdgeVoice = byId<HTMLInputElement>('setting-edge-voice')
const btnRefreshEdgeVoices = byId<HTMLButtonElement>('btn-refresh-edge-voices')
const settingOpenaiUrl = byId<HTMLInputElement>('setting-openai-url')
const settingOpenaiKey = byId<HTMLInputElement>('setting-openai-key')
const settingOpenaiModel = byId<HTMLInputElement>('setting-openai-model')
const settingOpenaiVoice = byId<HTMLInputElement>('setting-openai-voice')
const settingMacosVoice = byId<HTMLInputElement>('setting-macos-voice')
const macosVoiceOptions = byId<HTMLDataListElement>('macos-voice-options')
const cacheStatsEl = byId<HTMLSpanElement>('cache-stats')
const btnClearCache = byId<HTMLButtonElement>('btn-clear-cache')
const settingsStatusEl = byId<HTMLSpanElement>('settings-status')

// Toast
const toastBanner = byId<HTMLDivElement>('toast-banner')
const toastMessage = byId<HTMLSpanElement>('toast-message')
const toastClose = byId<HTMLButtonElement>('toast-close')

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const state: {
  activeTab: TabId
  activeOwner: QueueOwner
  settings: ReaderSettings
  textSentences: SentenceChunk[]
  textSourceTitle: string
  textCurrentIndex: number
  textRawSource: string | null
  textCleanMarkdown: boolean
  doc: LoadedDocument | null
  docPickerCollapsed: boolean
  workspaceName: string | null
  workspaceDocs: WorkspaceDocItem[]
  docsLoadedOnce: boolean
  selectedWorkspacePath: string | null
  status: PlaybackStatus
  agentReplies: AgentReplySummary[]
  edgeVoices: VoiceOption[]
  lastReportKey: string
  toastTimer: number | null
} = {
  activeTab: 'text',
  activeOwner: 'text',
  settings: { ...DEFAULT_SETTINGS },
  textSentences: [],
  textSourceTitle: '未加载内容',
  textCurrentIndex: 0,
  textRawSource: null,
  textCleanMarkdown: false,
  doc: null,
  docPickerCollapsed: false,
  workspaceName: null,
  workspaceDocs: [],
  docsLoadedOnce: false,
  selectedWorkspacePath: null,
  status: 'idle',
  agentReplies: [],
  edgeVoices: [...BUILTIN_EDGE_VOICES],
  lastReportKey: '',
  toastTimer: null
}

let docLoadGeneration = 0
let settingsFormDirty = false
let activePdfLoadingTask: ReturnType<typeof pdfjsLib.getDocument> | null = null

function cancelPendingPdfLoad(): void {
  if (!activePdfLoadingTask) return
  const task = activePdfLoadingTask
  activePdfLoadingTask = null
  void task.destroy().catch(() => {})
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

const textSentenceRowNodes = new Map<number, HTMLDivElement>()
const docSentenceRowNodes = new Map<number, HTMLDivElement>()

function getActiveSentences(): PlayableSentence[] {
  return state.activeOwner === 'docs' ? (state.doc?.sentences ?? []) : state.textSentences
}

function getActiveTitle(): string {
  return state.activeOwner === 'docs' ? (state.doc?.name ?? '文档伴读') : state.textSourceTitle
}

function getActiveIndex(): number {
  return state.activeOwner === 'docs' ? (state.doc?.currentIndex ?? 0) : state.textCurrentIndex
}

function setActiveIndex(index: number): void {
  if (state.activeOwner === 'docs') {
    if (state.doc) state.doc.currentIndex = index
  } else {
    state.textCurrentIndex = index
  }
}

// ---------------------------------------------------------------------------
// Toast
// ---------------------------------------------------------------------------

function hideToast(): void {
  if (state.toastTimer !== null) {
    window.clearTimeout(state.toastTimer)
    state.toastTimer = null
  }
  toastBanner.hidden = true
}

function showToast(message: string, tone: ToastTone = 'info', durationMs?: number): void {
  if (state.toastTimer !== null) {
    window.clearTimeout(state.toastTimer)
    state.toastTimer = null
  }
  toastBanner.dataset.tone = tone
  toastMessage.textContent = message
  toastBanner.hidden = false
  const timeout = durationMs ?? (tone === 'error' ? 6500 : 2800)
  if (timeout > 0) {
    state.toastTimer = window.setTimeout(() => {
      hideToast()
    }, timeout)
  }
}

toastClose.addEventListener('click', hideToast)

// ---------------------------------------------------------------------------
// Audio player wiring
// ---------------------------------------------------------------------------

async function reportPlaybackState(
  status: PlaybackStatus,
  currentIndex: number,
  totalSentences: number
): Promise<void> {
  const sourceTitle = getActiveTitle()
  const key = `${status}|${sourceTitle}|${currentIndex}|${totalSentences}`
  if (key === state.lastReportKey) return
  state.lastReportKey = key
  try {
    await orca.plugin.request('playback.report', {
      status,
      sourceTitle,
      currentIndex,
      totalSentences,
      surface: 'panel'
    })
  } catch {
    // Worker may be restarting or unavailable; avoid noisy UI errors for telemetry.
  }
}

function updateActiveSentenceVisual(activeIndex: number, scrollIntoView: boolean): void {
  const textActive = state.activeOwner === 'text' && state.textSentences.length > 0
  for (const [index, row] of textSentenceRowNodes) {
    const isActive = textActive && index === activeIndex
    row.classList.toggle('or-sentence-active', isActive)
    if (isActive && scrollIntoView && state.activeTab === 'text') {
      row.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }

  const docActive = state.activeOwner === 'docs' && (state.doc?.sentences.length ?? 0) > 0
  for (const [index, row] of docSentenceRowNodes) {
    const isActive = docActive && index === activeIndex
    row.classList.toggle('or-sentence-active', isActive)
    if (isActive && scrollIntoView && state.activeTab === 'docs') {
      row.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }
}

function renderTransport(): void {
  const total = getActiveSentences().length
  const current = total > 0 ? Math.min(total - 1, Math.max(0, getActiveIndex())) : 0
  const sourceTitle = getActiveTitle()

  statusDot.dataset.status = state.status
  sourceTitleEl.textContent = sourceTitle
  sourceTitleEl.title = sourceTitle
  sentenceProgressEl.textContent = total > 0 ? `${current + 1}/${total}` : '0/0'

  let iconKey: 'play' | 'pause' | 'loading' = 'play'
  let toggleLabel = '播放'
  let toggleTitle = '播放 (Space)'

  if (state.status === 'loading') {
    iconKey = 'loading'
    toggleLabel = '加载中…'
    toggleTitle = '加载中…'
  } else if (state.status === 'playing') {
    iconKey = 'pause'
    toggleLabel = '暂停'
    toggleTitle = '暂停 (Space)'
  } else if (state.status === 'paused') {
    iconKey = 'play'
    toggleLabel = '继续'
    toggleTitle = '继续 (Space)'
  }

  if (btnToggle.dataset.iconState !== iconKey) {
    btnToggle.dataset.iconState = iconKey
    btnToggle.innerHTML =
      iconKey === 'loading' ? ICON_LOADING : iconKey === 'pause' ? ICON_PAUSE : ICON_PLAY
  }
  btnToggle.title = toggleTitle
  btnToggle.setAttribute('aria-label', toggleLabel)

  btnPrev.disabled = total === 0 || current <= 0
  btnNext.disabled = total === 0 || current >= total - 1
  btnStop.disabled = total === 0 || state.status === 'idle'
  btnToggle.disabled = total === 0 && textInput.value.trim().length === 0
}

const player = new OrcaAudioPlayer(
  (text, overrides, signal) =>
    orca.plugin.request('tts.synthesize', {
      text,
      provider: overrides?.provider ?? state.settings.provider,
      ...(overrides?.voice ? { voice: overrides.voice } : {}),
      ...(overrides?.model ? { model: overrides.model } : {}),
      ...(overrides?.speed !== undefined ? { speed: overrides.speed } : {})
    }, signal ? { signal } : undefined),
  {
    onStateChange(info) {
      state.status = info.status
      setActiveIndex(info.currentIndex)


      updateActiveSentenceVisual(info.currentIndex, false)
      renderTransport()
      void reportPlaybackState(info.status, info.currentIndex, info.total)

      if (info.error) {
        const isPlaybackError =
          /NotAllowedError|NotSupportedError|Unable to load audio|autoplay|\bplay\b/i.test(
            info.error
          )
        showToast(`${isPlaybackError ? '播放失败：' : 'TTS 合成失败：'}${info.error}`, 'error', 7000)
      }
    },
    onSentenceStart(index) {
      setActiveIndex(index)
      updateActiveSentenceVisual(index, true)
      renderTransport()

      if (state.activeOwner === 'docs' && state.doc) {
        const sentence = state.doc.sentences[index]
        syncDocPageSelect(sentence?.page)
        updateDocProgressMeta()
        saveDocProgress(state.doc.docKey, sentence?.page, index)
      }
    },
    onFinish() {
      renderTransport()
    }
  }
)

// ---------------------------------------------------------------------------
// Sentence list rendering & loading (Custom text)
// ---------------------------------------------------------------------------

function renderSentenceList(): void {

  textSentenceRowNodes.clear()
  sentenceListEl.innerHTML = ''

  const count = state.textSentences.length
  queueCountEl.textContent = `${count} 句`
  queueLabelEl.textContent =
    count > 0 ? `${state.textSourceTitle}（点击任意句跳转）` : '朗读队列（点击任意句跳转）'

  if (count === 0) {
    const empty = document.createElement('div')
    empty.className = 'or-empty'
    empty.textContent = '暂无朗读内容。粘贴文本、读取剪贴板，或在 Agent 回复中点击「朗读」。'
    sentenceListEl.appendChild(empty)
    return
  }

  const fragment = document.createDocumentFragment()
  state.textSentences.forEach((chunk, index) => {
    const row = document.createElement('div')
    row.className = 'or-sentence-item or-sentence'
    row.dataset.index = String(index)
    row.setAttribute('role', 'button')
    row.tabIndex = 0
    if (state.activeOwner === 'text' && index === state.textCurrentIndex) {
      row.classList.add('or-sentence-active')
    }

    const num = document.createElement('span')
    num.className = 'or-sentence-num'
    num.textContent = String(index + 1)

    const textSpan = document.createElement('span')
    textSpan.className = 'or-sentence-text'
    textSpan.textContent = chunk.text

    row.appendChild(num)
    row.appendChild(textSpan)

    const jump = (): void => {
      if (state.activeOwner !== 'text') {
        state.activeOwner = 'text'
        state.textCurrentIndex = index
        player.load(state.textSentences, index)
        updateActiveSentenceVisual(index, false)
        renderTransport()
        void player.play(index)
      } else {
        const st = player.getState()
        if (index === st.currentIndex && st.status !== 'idle') {
          void player.toggle()
        } else {
          void player.jumpTo(index, true)
        }
      }
    }
    row.addEventListener('click', jump)
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        jump()
      }
    })

    textSentenceRowNodes.set(index, row)
    fragment.appendChild(row)
  })

  sentenceListEl.appendChild(fragment)
}

function loadTextIntoPlayer(
  rawText: string,
  options: {
    title: string
    cleanMarkdown?: boolean
    autoPlay?: boolean
    updateTextarea?: boolean
    switchToTextTab?: boolean
  }
): boolean {
  if (options.updateTextarea) {
    textInput.value = rawText
  }

  const trimmed = rawText.trim()
  if (!trimmed) {
    showToast('请输入或粘贴要朗读的文本', 'info')
    renderTransport()
    return false
  }

  const skipCodeBlocks = state.settings.skipCodeBlocks
  const processed = options.cleanMarkdown
    ? cleanMarkdownForSpeech(rawText, { skipCodeBlocks })
    : rawText

  const chunks = splitIntoSentences(processed, {
    maxChars: 260,
    skipCodeBlocks
  })

  if (chunks.length === 0) {
    showToast('当前内容清洗后没有可朗读的文本', 'info')
    renderTransport()
    return false
  }

  state.activeOwner = 'text'
  state.textSentences = chunks
  state.textSourceTitle = options.title || '自选文本'
  state.textCurrentIndex = 0
  state.textRawSource = rawText
  state.textCleanMarkdown = Boolean(options.cleanMarkdown)

  player.load(chunks, 0)
  renderSentenceList()
  updateActiveSentenceVisual(0, false)
  renderTransport()

  if (options.switchToTextTab) {
    switchTab('text')
  }
  if (options.autoPlay) {
    void player.play(0)
  }
  return true
}

// ---------------------------------------------------------------------------
// Document companion tab (PDF / MD / TXT)
// ---------------------------------------------------------------------------

function parseDocExt(name: string): DocExt | null {
  const dot = name.lastIndexOf('.')
  if (dot < 0) return null
  const ext = name.slice(dot).toLowerCase() as DocExt
  return SUPPORTED_DOC_EXTS.has(ext) ? ext : null
}

function docKindForExt(ext: DocExt): 'pdf' | 'md' | 'txt' {
  if (ext === '.pdf') return 'pdf'
  if (ext === '.txt') return 'txt'
  return 'md'
}

function docBadgeLabel(ext: DocExt): string {
  if (ext === '.pdf') return 'PDF'
  if (ext === '.txt') return 'TXT'
  return 'MD'
}

function saveDocProgress(docKey: string, page: number | undefined, sentenceIndex: number): void {
  void orca.plugin
    .request('progress.save', {
      docKey,
      ...(page !== undefined ? { page } : {}),
      sentenceIndex
    })
    .catch(() => {})
}

function setDocLoadingStatus(message: string | null): void {
  if (!message) {
    docLoadingStatusEl.hidden = true
    docLoadingStatusEl.textContent = ''
    return
  }
  docLoadingStatusEl.hidden = false
  docLoadingStatusEl.textContent = message
}

function syncDocPickerVisibility(): void {
  const hasDoc = state.doc !== null
  const collapsed = hasDoc && state.docPickerCollapsed
  docPickerCard.hidden = collapsed
  btnToggleDocPicker.textContent = collapsed ? '切换文档' : '收起列表'
}

function syncDocPageSelect(page?: number): void {
  if (!state.doc || state.doc.kind !== 'pdf' || !page) return
  const value = String(page)
  if (docPageSelect.value !== value) {
    docPageSelect.value = value
  }
}

function updateDocProgressMeta(restoredHint = false): void {
  if (!state.doc) {
    docProgressMetaEl.textContent = '0 句'
    return
  }
  const total = state.doc.sentences.length
  if (total === 0) {
    docProgressMetaEl.textContent = '0 句'
    return
  }
  const pos = Math.min(total - 1, Math.max(0, state.doc.currentIndex))
  const suffix = restoredHint ? '（已恢复上次位置）' : ''
  docProgressMetaEl.textContent = `${pos + 1} / ${total} 句${suffix}`
}

function buildTextDocSentences(
  rawText: string,
  isMarkdown: boolean,
  skipCodeBlocks: boolean
): DocSentence[] {
  const processed = isMarkdown
    ? cleanMarkdownForSpeech(rawText, { skipCodeBlocks })
    : rawText
  return splitIntoSentences(processed, {
    maxChars: 260,
    skipCodeBlocks
  }).map((chunk, id) => ({
    id,
    text: chunk.text
  }))
}

function activateDocQueue(index: number, autoPlay: boolean): void {
  if (!state.doc || state.doc.sentences.length === 0) return
  const clamped = Math.max(0, Math.min(state.doc.sentences.length - 1, index))
  state.doc.currentIndex = clamped

  if (state.activeOwner !== 'docs') {
    state.activeOwner = 'docs'
    player.load(state.doc.sentences, clamped)
    if (autoPlay) {
      void player.jumpTo(clamped, true)
    }
  } else {
    const st = player.getState()
    if (autoPlay && clamped === st.currentIndex && st.status !== 'idle') {
      void player.toggle()
    } else {
      void player.jumpTo(clamped, autoPlay)
    }
  }

  const sentence = state.doc.sentences[clamped]
  syncDocPageSelect(sentence?.page)
  updateDocProgressMeta()
  updateActiveSentenceVisual(clamped, true)
  renderTransport()
  saveDocProgress(state.doc.docKey, sentence?.page, clamped)
}

function renderDocReader(restoredHint = false): void {

  docSentenceRowNodes.clear()
  docSentenceListEl.innerHTML = ''

  if (!state.doc) {
    docReaderCard.hidden = true
    syncDocPickerVisibility()
    return
  }

  const doc = state.doc
  docReaderCard.hidden = false
  docActiveBadgeEl.textContent = docBadgeLabel(doc.ext)
  docActiveNameEl.textContent = doc.name
  docActiveNameEl.title = doc.name
  syncDocPickerVisibility()

  if (doc.kind === 'pdf' && doc.numPages > 0) {
    docPageJumpEl.hidden = false
    docPageSelect.innerHTML = ''
    for (let p = 1; p <= doc.numPages; p++) {
      const opt = document.createElement('option')
      opt.value = String(p)
      opt.textContent = doc.pageStartIndices.has(p) ? String(p) : `${p} (无文本)`
      docPageSelect.appendChild(opt)
    }
    docPageTotalEl.textContent = `/ ${doc.numPages} 页`
    const currentPage = doc.sentences[doc.currentIndex]?.page ?? 1
    syncDocPageSelect(currentPage)
  } else {
    docPageJumpEl.hidden = true
  }

  updateDocProgressMeta(restoredHint)

  if (doc.sentences.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'or-empty'
    empty.textContent =
      doc.kind === 'pdf'
        ? '未能从该 PDF 提取到可朗读文本（可能是扫描版图片 PDF）。'
        : '该文档清洗后没有可朗读的文本。'
    docSentenceListEl.appendChild(empty)
    return
  }

  const fragment = document.createDocumentFragment()
  let lastPage: number | undefined

  doc.sentences.forEach((sentence, index) => {
    const row = document.createElement('div')
    row.className = 'or-sentence-item or-sentence'
    row.dataset.index = String(index)
    row.setAttribute('role', 'button')
    row.tabIndex = 0
    if (state.activeOwner === 'docs' && index === doc.currentIndex) {
      row.classList.add('or-sentence-active')
    }

    if (sentence.page !== undefined && sentence.page !== lastPage) {
      lastPage = sentence.page
      const pageBadge = document.createElement('span')
      pageBadge.className = 'or-page-badge'
      pageBadge.textContent = `P${sentence.page}`
      row.appendChild(pageBadge)
    } else {
      const num = document.createElement('span')
      num.className = 'or-sentence-num'
      num.textContent = String(index + 1)
      row.appendChild(num)
    }

    const textSpan = document.createElement('span')
    textSpan.className = 'or-sentence-text'
    textSpan.textContent = sentence.text
    row.appendChild(textSpan)

    const jump = (): void => {
      activateDocQueue(index, true)
    }
    row.addEventListener('click', jump)
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        jump()
      }
    })

    docSentenceRowNodes.set(index, row)
    fragment.appendChild(row)
  })

  docSentenceListEl.appendChild(fragment)
}

function renderWorkspaceDocs(): void {
  workspaceDocsListEl.innerHTML = ''
  if (state.workspaceName) {
    docsWorkspaceNameEl.textContent = state.workspaceName
    docsWorkspaceNameEl.hidden = false
  } else {
    docsWorkspaceNameEl.hidden = true
  }

  if (state.workspaceDocs.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'or-empty'
    empty.textContent = state.workspaceName
      ? `工作区「${state.workspaceName}」暂无 .pdf / .md / .txt 文档，可直接点击上方选择本地文件或拖拽打开。`
      : '未检测到本地工作区，请点击上方按钮选择本地 PDF / MD 文件或直接拖拽到此处。'
    workspaceDocsListEl.appendChild(empty)
    return
  }

  const fragment = document.createDocumentFragment()
  for (const item of state.workspaceDocs) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'or-doc-item'
    if (state.selectedWorkspacePath === item.fullPath) {
      btn.classList.add('is-selected')
    }
    btn.title = item.relativePath

    const top = document.createElement('div')
    top.className = 'or-doc-item-top'

    const nameEl = document.createElement('span')
    nameEl.className = 'or-doc-item-name'
    nameEl.textContent = item.name

    const badge = document.createElement('span')
    badge.className = 'or-badge or-doc-badge'
    badge.textContent = docBadgeLabel(item.ext)

    top.appendChild(nameEl)
    top.appendChild(badge)

    const meta = document.createElement('div')
    meta.className = 'or-doc-item-meta'

    const pathEl = document.createElement('span')
    pathEl.className = 'or-doc-item-path'
    pathEl.textContent = item.relativePath

    const sizeEl = document.createElement('span')
    sizeEl.textContent = formatBytes(item.size)

    meta.appendChild(pathEl)
    meta.appendChild(sizeEl)

    btn.appendChild(top)
    btn.appendChild(meta)
    btn.addEventListener('click', () => {
      void openWorkspaceDoc(item)
    })

    fragment.appendChild(btn)
  }

  workspaceDocsListEl.appendChild(fragment)
}

async function refreshWorkspaceDocs(): Promise<void> {
  btnRefreshDocs.disabled = true
  try {
    const res = await orca.plugin.request('files.listDocs', { limit: 40 })
    state.workspaceName = res.workspaceName
    state.workspaceDocs = res.files
    state.docsLoadedOnce = true
    renderWorkspaceDocs()
  } catch (err) {
    state.docsLoadedOnce = true
    workspaceDocsListEl.innerHTML = ''
    const empty = document.createElement('div')
    empty.className = 'or-empty'
    empty.textContent = `扫描工作区文档失败：${formatError(err)}`
    workspaceDocsListEl.appendChild(empty)
  } finally {
    btnRefreshDocs.disabled = false
  }
}

async function readWorkspaceFileBytes(
  fullPath: string,
  onProgress: (loaded: number, total: number) => void
): Promise<Uint8Array> {
  const chunks: Uint8Array[] = []
  let offset = 0
  while (true) {
    const res = await orca.plugin.request('files.readChunk', { fullPath, offset })
    if (res.base64) {
      const binary = atob(res.base64)
      const part = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) {
        part[i] = binary.charCodeAt(i)
      }
      chunks.push(part)
    }
    onProgress(res.nextOffset, res.totalBytes)
    if (res.done || res.nextOffset <= offset) break
    offset = res.nextOffset
  }
  const totalLen = chunks.reduce((sum, part) => sum + part.length, 0)
  const combined = new Uint8Array(totalLen)
  let pos = 0
  for (const part of chunks) {
    combined.set(part, pos)
    pos += part.length
  }
  return combined
}

async function loadDocumentFromBytes(
  name: string,
  ext: DocExt,
  bytes: Uint8Array,
  workspacePath: string | null = null,
  expectedGen?: number
): Promise<void> {
  const rev = expectedGen ?? ++docLoadGeneration
  if (rev !== docLoadGeneration) return
  cancelPendingPdfLoad()

  const kind = docKindForExt(ext)
  const decodedText = kind === 'pdf' ? undefined : new TextDecoder('utf-8').decode(bytes)
  const docKey = kind === 'pdf' ? docKeyForPdfBytes(bytes) : docKeyForText(decodedText!)

  state.selectedWorkspacePath = workspacePath
  if (state.workspaceDocs.length > 0) {
    renderWorkspaceDocs()
  }

  docReaderCard.hidden = false
  docActiveBadgeEl.textContent = docBadgeLabel(ext)
  docActiveNameEl.textContent = name
  docActiveNameEl.title = name
  docPageJumpEl.hidden = true
  docSentenceListEl.innerHTML = ''
  setDocLoadingStatus(kind === 'pdf' ? '正在打开 PDF…' : '正在解析文档…')

  let numPages = 0
  let sentences: DocSentence[] = []
  let pageStartIndices = new Map<number, number>()
  let rawPdfPages: RawPdfPage[] | undefined
  let rawText: string | undefined

  try {
    if (kind === 'pdf') {
      const loadingTask = pdfjsLib.getDocument({
        data: bytes.slice(),
        isEvalSupported: false,
        cMapUrl: '../editor/pdf/vendor/cmaps/',
        cMapPacked: true,
        CMapReaderFactory: TextCMapReaderFactory,
        useWorkerFetch: false
      })
      activePdfLoadingTask = loadingTask
      try {
        const pdf = await loadingTask.promise
        if (activePdfLoadingTask === loadingTask) {
          activePdfLoadingTask = null
        }
        try {
          if (rev !== docLoadGeneration) return
          numPages = pdf.numPages
          rawPdfPages = []
          for (let n = 1; n <= pdf.numPages; n++) {
            if (rev !== docLoadGeneration) return
            setDocLoadingStatus(`正在解析 PDF 第 ${n} / ${pdf.numPages} 页…`)
            const page = await pdf.getPage(n)
            rawPdfPages.push(await readRawPdfPage(page, n))
          }
          const extracted = buildPdfSentencesFromPages(
            rawPdfPages,
            state.settings.filterPdfHeaderFooter
          )
          sentences = extracted.sentences
          pageStartIndices = extracted.pageStartIndices
        } finally {
          void pdf.destroy()
        }
      } finally {
        if (activePdfLoadingTask === loadingTask) {
          activePdfLoadingTask = null
        }
      }
    } else {
      rawText = decodedText!
      sentences = buildTextDocSentences(
        rawText,
        kind === 'md',
        state.settings.skipCodeBlocks
      )
    }

    if (rev !== docLoadGeneration) return

    if (sentences.length === 0) {
      state.doc = {
        docKey,
        name,
        ext,
        kind,
        numPages,
        sentences: [],
        pageStartIndices,
        currentIndex: 0,
        ...(rawPdfPages ? { rawPdfPages } : {}),
        ...(rawText !== undefined ? { rawText } : {})
      }
      state.docPickerCollapsed = false
      setDocLoadingStatus(null)
      if (state.activeOwner === 'docs') {
        player.stop()
        player.load([], 0)
      }
      renderDocReader(false)
      renderTransport()
      showToast('未能从该文档提取到可朗读文本', 'info')
      return
    }

    const progressRes = await orca.plugin.request('progress.get', { docKey }).catch(() => null)
    if (rev !== docLoadGeneration) return

    const savedIndex = progressRes?.progress?.sentenceIndex ?? 0
    const restoredIndex = Math.max(0, Math.min(sentences.length - 1, savedIndex))
    const hasRestored = Boolean(progressRes?.progress && restoredIndex > 0)

    state.doc = {
      docKey,
      name,
      ext,
      kind,
      numPages,
      sentences,
      pageStartIndices,
      currentIndex: restoredIndex,
      ...(rawPdfPages ? { rawPdfPages } : {}),
      ...(rawText !== undefined ? { rawText } : {})
    }
    state.activeOwner = 'docs'
    state.docPickerCollapsed = true

    setDocLoadingStatus(null)
    player.load(sentences, restoredIndex)
    renderDocReader(hasRestored)
    updateActiveSentenceVisual(restoredIndex, hasRestored)
    renderTransport()

    if (hasRestored) {
      docSentenceRowNodes.get(restoredIndex)?.scrollIntoView({ block: 'center' })
      showToast(`已恢复上次阅读位置（第 ${restoredIndex + 1} 句）`, 'info')
    }
  } catch (err) {
    if (rev !== docLoadGeneration) return
    setDocLoadingStatus(null)
    docReaderCard.hidden = state.doc === null
    showToast(`文档解析失败：${formatError(err)}`, 'error', 7000)
  }
}

async function openWorkspaceDoc(item: WorkspaceDocItem): Promise<void> {
  const readRev = ++docLoadGeneration
  cancelPendingPdfLoad()
  docReaderCard.hidden = false
  docActiveBadgeEl.textContent = docBadgeLabel(item.ext)
  docActiveNameEl.textContent = item.name
  docActiveNameEl.title = item.name
  docPageJumpEl.hidden = true
  docSentenceListEl.innerHTML = ''
  setDocLoadingStatus(`正在读取 ${item.name}…`)

  try {
    const bytes = await readWorkspaceFileBytes(item.fullPath, (loaded, total) => {
      if (readRev !== docLoadGeneration) return
      if (total > 0) {
        const pct = Math.min(100, Math.round((loaded / total) * 100))
        setDocLoadingStatus(`正在读取 ${item.name} (${pct}%)…`)
      }
    })
    if (readRev !== docLoadGeneration) return
    await loadDocumentFromBytes(item.name, item.ext, bytes, item.fullPath, readRev)
  } catch (err) {
    if (readRev !== docLoadGeneration) return
    setDocLoadingStatus(null)
    docReaderCard.hidden = state.doc === null
    showToast(`读取工作区文档失败：${formatError(err)}`, 'error', 7000)
  }
}

async function openLocalFile(file: File): Promise<void> {
  const ext = parseDocExt(file.name)
  if (!ext) {
    showToast('仅支持 .pdf、.md、.markdown、.mdx、.txt 文档', 'info')
    return
  }
  const readRev = ++docLoadGeneration
  cancelPendingPdfLoad()
  try {
    const buffer = await file.arrayBuffer()
    if (readRev !== docLoadGeneration) return
    await loadDocumentFromBytes(file.name, ext, new Uint8Array(buffer), null, readRev)
  } catch (err) {
    if (readRev !== docLoadGeneration) return
    setDocLoadingStatus(null)
    docReaderCard.hidden = state.doc === null
    showToast(`读取本地文件失败：${formatError(err)}`, 'error', 7000)
  }
}

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------

function switchTab(tabId: TabId): void {
  state.activeTab = tabId
  for (const btn of tabButtons) {
    const selected = btn.dataset.tab === tabId
    btn.classList.toggle('is-active', selected)
    btn.setAttribute('aria-selected', selected ? 'true' : 'false')
  }
  (Object.keys(tabPanels) as TabId[]).forEach((key) => {
    tabPanels[key].hidden = key !== tabId
  })

  if (tabId === 'docs' && !state.docsLoadedOnce) {
    void refreshWorkspaceDocs()
  }
  if (tabId === 'agent' && state.agentReplies.length === 0) {
    void refreshAgentReplies()
  }
  if (tabId === 'settings') {
    void refreshCacheStats()
  }
}

tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab as TabId | undefined
    if (tab) switchTab(tab)
  })
})

btnChooseDoc.addEventListener('click', () => {
  docFileInput.click()
})

docFileInput.addEventListener('change', () => {
  const file = docFileInput.files?.[0]
  docFileInput.value = ''
  if (file) {
    void openLocalFile(file)
  }
})

btnRefreshDocs.addEventListener('click', () => {
  void refreshWorkspaceDocs()
})

btnToggleDocPicker.addEventListener('click', () => {
  state.docPickerCollapsed = !state.docPickerCollapsed
  syncDocPickerVisibility()
})

docPageSelect.addEventListener('change', () => {
  if (!state.doc || state.doc.kind !== 'pdf') return
  const page = Number(docPageSelect.value)
  if (!Number.isFinite(page)) return

  let targetIndex = state.doc.pageStartIndices.get(page)
  if (targetIndex === undefined) {
    targetIndex = state.doc.sentences.findIndex((s) => (s.page ?? 0) >= page)
  }
  if (targetIndex < 0) {
    for (let i = state.doc.sentences.length - 1; i >= 0; i--) {
      if ((state.doc.sentences[i]?.page ?? 0) <= page) {
        targetIndex = i
        break
      }
    }
  }
  if (targetIndex === undefined || targetIndex < 0) {
    showToast(`第 ${page} 页没有可朗读的文本`, 'info')
    return
  }

  const shouldAutoPlay = state.activeOwner === 'docs' && state.status === 'playing'
  activateDocQueue(targetIndex, shouldAutoPlay)
  docSentenceRowNodes.get(targetIndex)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
})

let docDragDepth = 0
tabPanels.docs.addEventListener('dragenter', (e) => {
  if (!e.dataTransfer?.types.includes('Files')) return
  e.preventDefault()
  docDragDepth++
  tabPanels.docs.classList.add('is-dragover')
})
tabPanels.docs.addEventListener('dragover', (e) => {
  if (!e.dataTransfer?.types.includes('Files')) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
})
tabPanels.docs.addEventListener('dragleave', () => {
  docDragDepth = Math.max(0, docDragDepth - 1)
  if (docDragDepth === 0) {
    tabPanels.docs.classList.remove('is-dragover')
  }
})
tabPanels.docs.addEventListener('drop', (e) => {
  e.preventDefault()
  docDragDepth = 0
  tabPanels.docs.classList.remove('is-dragover')
  const file = e.dataTransfer?.files?.[0]
  if (file) {
    void openLocalFile(file)
  }
})

// ---------------------------------------------------------------------------
// Custom text & transport interactions
// ---------------------------------------------------------------------------

function readTextareaText(autoPlay = true): void {
  const value = textInput.value
  loadTextIntoPlayer(value, {
    title: '自选文本',
    cleanMarkdown: false,
    autoPlay
  })
}

async function readClipboard(): Promise<void> {
  btnReadClipboard.disabled = true
  try {
    const { text } = await orca.plugin.request('clipboard.read', {})
    if (!text.trim()) {
      showToast('剪贴板为空或不含可朗读文本', 'info')
      return
    }
    loadTextIntoPlayer(text, {
      title: '剪贴板内容',
      cleanMarkdown: false,
      autoPlay: true,
      updateTextarea: true,
      switchToTextTab: true
    })
  } catch (err) {
    showToast(`读取剪贴板失败：${formatError(err)}`, 'error')
  } finally {
    btnReadClipboard.disabled = false
  }
}

btnPrev.addEventListener('click', () => {
  void player.prev()
})

btnNext.addEventListener('click', () => {
  void player.next()
})

btnStop.addEventListener('click', () => {
  player.stop()
})

btnToggle.addEventListener('click', () => {
  if (getActiveSentences().length === 0 && textInput.value.trim()) {
    readTextareaText(true)
    return
  }
  void player.toggle()
})

speedSelect.addEventListener('change', () => {
  const rate = Number(speedSelect.value)
  if (!Number.isFinite(rate)) return
  player.setSpeed(rate)
  void patchSettings({ speed: rate }, { silent: true })
})

providerSelect.addEventListener('change', () => {
  const provider = providerSelect.value as TtsProviderId
  applyProviderOverride(provider)
  void patchSettings({ provider }, { silent: true })
})

textInput.addEventListener('input', () => {
  renderTransport()
})

textInput.addEventListener('paste', () => {
  window.setTimeout(() => {
    if (textInput.value.trim()) {
      readTextareaText(true)
    }
  }, 0)
})

textInput.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    e.preventDefault()
    readTextareaText(true)
  }
})

btnReadText.addEventListener('click', () => {
  readTextareaText(true)
})

btnReadClipboard.addEventListener('click', () => {
  void readClipboard()
})

btnClearText.addEventListener('click', () => {
  textInput.value = ''
  state.textSentences = []
  state.textSourceTitle = '未加载内容'
  state.textCurrentIndex = 0
  state.textRawSource = null
  state.textCleanMarkdown = false
  if (state.activeOwner === 'text') {
    player.stop()
    player.load([], 0)
  }
  renderSentenceList()
  renderTransport()
})

function resplitForSkipCodeBlocks(skipCodeBlocks: boolean): void {
  if (state.doc && state.doc.rawText !== undefined && (state.doc.kind === 'md' || state.doc.kind === 'txt')) {
    const rebuilt = buildTextDocSentences(
      state.doc.rawText,
      state.doc.kind === 'md',
      skipCodeBlocks
    )
    const nextIndex =
      rebuilt.length > 0 ? Math.max(0, Math.min(rebuilt.length - 1, state.doc.currentIndex)) : 0
    state.doc = {
      ...state.doc,
      sentences: rebuilt,
      currentIndex: nextIndex
    }
    if (state.activeOwner === 'docs') {
      if (rebuilt.length === 0) {
        player.stop()
        player.load([], 0)
      } else {
        player.load(rebuilt, nextIndex)
      }
    }
    renderDocReader(false)
    updateActiveSentenceVisual(nextIndex, false)
    renderTransport()
  }

  if (state.textRawSource !== null) {
    const processed = state.textCleanMarkdown
      ? cleanMarkdownForSpeech(state.textRawSource, { skipCodeBlocks })
      : state.textRawSource
    const chunks = splitIntoSentences(processed, {
      maxChars: 260,
      skipCodeBlocks
    })
    const nextIndex =
      chunks.length > 0 ? Math.max(0, Math.min(chunks.length - 1, state.textCurrentIndex)) : 0
    state.textSentences = chunks
    state.textCurrentIndex = nextIndex
    if (state.activeOwner === 'text') {
      if (chunks.length === 0) {
        player.stop()
        player.load([], 0)
      } else {
        player.load(chunks, nextIndex)
      }
    }
    renderSentenceList()
    updateActiveSentenceVisual(nextIndex, false)
    renderTransport()
  }
}

chkSkipCode.addEventListener('change', () => {
  const skipCodeBlocks = chkSkipCode.checked
  const prevSkip = state.settings.skipCodeBlocks
  state.settings = { ...state.settings, skipCodeBlocks }
  if (!settingsFormDirty) {
    settingSkipCode.checked = skipCodeBlocks
  }
  if (prevSkip !== skipCodeBlocks) {
    resplitForSkipCodeBlocks(skipCodeBlocks)
  }
  void patchSettings({ skipCodeBlocks }, { silent: true })
})

// ---------------------------------------------------------------------------
// Agent replies
// ---------------------------------------------------------------------------

function upsertAgentReply(reply: AgentReplySummary): void {
  const filtered = state.agentReplies.filter((item) => item.sessionId !== reply.sessionId)
  state.agentReplies = [reply, ...filtered].slice(0, 30)
  renderAgentReplies()
}

async function playAgentReply(summary: AgentReplySummary): Promise<void> {
  let fullReply = summary
  try {
    const res = await orca.plugin.request('agent.readReply', { sessionId: summary.sessionId })
    if (res.reply) fullReply = res.reply
  } catch {
    // Fall back to summary text already fetched by listReplies.
  }

  const rawText = fullReply.text || fullReply.preview
  if (!rawText.trim()) {
    showToast('该会话暂无可朗读的回复内容', 'info')
    return
  }

  loadTextIntoPlayer(rawText, {
    title: fullReply.title || `${fullReply.agent} 回复`,
    cleanMarkdown: true,
    autoPlay: true,
    switchToTextTab: true
  })
}

function renderAgentReplies(): void {
  agentListEl.innerHTML = ''

  if (state.agentReplies.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'or-empty'
    empty.textContent = '暂未检测到 Agent 回复，点击上方「刷新回复」获取最新会话。'
    agentListEl.appendChild(empty)
    return
  }

  const fragment = document.createDocumentFragment()
  for (const reply of state.agentReplies) {
    const card = document.createElement('article')
    card.className = 'or-agent-item'

    const top = document.createElement('div')
    top.className = 'or-agent-top'

    const title = document.createElement('div')
    title.className = 'or-agent-title'
    title.textContent = reply.title || '未命名会话'

    const readBtn = document.createElement('button')
    readBtn.type = 'button'
    readBtn.className = 'or-btn or-btn-primary'
    readBtn.style.height = '24px'
    readBtn.style.padding = '0 9px'
    readBtn.textContent = '朗读'
    readBtn.addEventListener('click', (e) => {
      e.stopPropagation()
      void playAgentReply(reply)
    })

    top.appendChild(title)
    top.appendChild(readBtn)

    const meta = document.createElement('div')
    meta.className = 'or-agent-meta'

    if (reply.workspaceName) {
      const wsBadge = document.createElement('span')
      wsBadge.className = 'or-badge'
      wsBadge.textContent = reply.workspaceName
      meta.appendChild(wsBadge)
    }

    if (reply.agent) {
      const agentBadge = document.createElement('span')
      agentBadge.className = 'or-badge'
      agentBadge.textContent = reply.agent
      meta.appendChild(agentBadge)
    }

    const timeText = formatRelativeTime(reply.updatedAt)
    if (timeText || reply.state) {
      const timeLabel = document.createElement('span')
      timeLabel.className = 'or-meta-text'
      timeLabel.textContent = [reply.state, timeText].filter(Boolean).join(' · ')
      meta.appendChild(timeLabel)
    }

    const preview = document.createElement('div')
    preview.className = 'or-agent-preview'
    preview.textContent = reply.preview || reply.text

    card.appendChild(top)
    card.appendChild(meta)
    card.appendChild(preview)
    card.addEventListener('click', () => {
      void playAgentReply(reply)
    })

    fragment.appendChild(card)
  }

  agentListEl.appendChild(fragment)
}

async function refreshAgentReplies(): Promise<void> {
  btnRefreshAgent.disabled = true
  try {
    const { replies } = await orca.plugin.request('agent.listReplies', { limit: 25 })
    state.agentReplies = replies
    renderAgentReplies()
  } catch (err) {
    agentListEl.innerHTML = ''
    const empty = document.createElement('div')
    empty.className = 'or-empty'
    empty.textContent = `加载 Agent 回复失败：${formatError(err)}`
    agentListEl.appendChild(empty)
  } finally {
    btnRefreshAgent.disabled = false
  }
}

btnRefreshAgent.addEventListener('click', () => {
  void refreshAgentReplies()
})

chkAutoReadAgent.addEventListener('change', () => {
  const autoReadAgent = chkAutoReadAgent.checked
  state.settings = { ...state.settings, autoReadAgent }
  void patchSettings({ autoReadAgent }, { silent: true })
})

// ---------------------------------------------------------------------------
// Settings, voices & cache
// ---------------------------------------------------------------------------

function applyProviderOverride(provider: TtsProviderId): void {
  state.settings = { ...state.settings, provider }
  providerSelect.value = provider
  if (!settingsFormDirty) {
    settingProvider.value = provider
  }
  player.setProviderOverrides(resolveProviderOverrides(state.settings, provider))
  updateActiveProviderBadges(provider)
}

function updateActiveProviderBadges(activeProvider: TtsProviderId): void {
  const badges = document.querySelectorAll<HTMLElement>('[data-active-badge]')
  badges.forEach((badge) => {
    badge.hidden = badge.dataset.activeBadge !== activeProvider
  })
}

function syncEdgeVoiceDropdownWithInput(voiceId: string): void {
  const options = Array.from(settingEdgeVoiceSelect.options).map((o) => o.value)
  settingEdgeVoiceSelect.value = options.includes(voiceId) ? voiceId : CUSTOM_VOICE_OPTION
}

function renderEdgeVoiceOptions(voices: VoiceOption[]): void {
  const merged = new Map<string, VoiceOption>()
  for (const v of BUILTIN_EDGE_VOICES) merged.set(v.id, v)
  for (const v of voices) merged.set(v.id, v)
  state.edgeVoices = Array.from(merged.values())

  settingEdgeVoiceSelect.innerHTML = ''
  for (const voice of state.edgeVoices) {
    const opt = document.createElement('option')
    opt.value = voice.id
    opt.textContent = voice.name && voice.name !== voice.id ? `${voice.id} — ${voice.name}` : voice.id
    settingEdgeVoiceSelect.appendChild(opt)
  }
  const customOpt = document.createElement('option')
  customOpt.value = CUSTOM_VOICE_OPTION
  customOpt.textContent = '自定义音色 ID…'
  settingEdgeVoiceSelect.appendChild(customOpt)

  syncEdgeVoiceDropdownWithInput(settingEdgeVoice.value.trim() || state.settings.edgeVoice)
}

function applySettingsToUi(
  settings: ReaderSettings,
  options: { forceFormSync?: boolean } = {}
): void {
  const prevFilterPdf = state.settings.filterPdfHeaderFooter
  const prevSkipCode = state.settings.skipCodeBlocks
  state.settings = { ...settings }

  if (
    prevFilterPdf !== settings.filterPdfHeaderFooter &&
    state.doc?.kind === 'pdf' &&
    state.doc.rawPdfPages
  ) {
    const rebuilt = buildPdfSentencesFromPages(
      state.doc.rawPdfPages,
      settings.filterPdfHeaderFooter
    )
    const nextIndex =
      rebuilt.sentences.length > 0
        ? Math.max(0, Math.min(rebuilt.sentences.length - 1, state.doc.currentIndex))
        : 0
    state.doc = {
      ...state.doc,
      sentences: rebuilt.sentences,
      pageStartIndices: rebuilt.pageStartIndices,
      currentIndex: nextIndex
    }
    if (state.activeOwner === 'docs') {
      if (rebuilt.sentences.length === 0) {
        player.stop()
        player.load([], 0)
      } else {
        player.load(rebuilt.sentences, nextIndex)
      }
    }
    renderDocReader(false)
    renderTransport()
  }

  if (prevSkipCode !== settings.skipCodeBlocks) {
    resplitForSkipCodeBlocks(settings.skipCodeBlocks)
  }

  // Transport bar
  providerSelect.value = settings.provider
  speedSelect.value = normalizeSpeedOption(settings.speed)
  player.setSpeed(settings.speed)
  player.setProviderOverrides(resolveProviderOverrides(settings))

  // Tab 1 & Tab 2 quick toggles
  chkSkipCode.checked = settings.skipCodeBlocks
  chkAutoReadAgent.checked = settings.autoReadAgent

  updateActiveProviderBadges(settings.provider)

  // Tab 4 settings form (preserve unsaved user edits unless explicitly syncing)
  if (!settingsFormDirty || options.forceFormSync) {
    settingProvider.value = settings.provider
    settingSkipCode.checked = settings.skipCodeBlocks
    settingFilterPdf.checked = settings.filterPdfHeaderFooter
    settingFishKey.value = settings.fishApiKey
    settingFishModel.value = settings.fishModel
    settingFishRef.value = settings.fishReferenceId
    settingFishUrl.value = settings.fishBaseUrl
    settingEdgeVoice.value = settings.edgeVoice
    syncEdgeVoiceDropdownWithInput(settings.edgeVoice)
    settingOpenaiUrl.value = settings.openaiBaseUrl
    settingOpenaiKey.value = settings.openaiApiKey
    settingOpenaiModel.value = settings.openaiModel
    settingOpenaiVoice.value = settings.openaiVoice
    settingMacosVoice.value = settings.macosVoice
    settingsStatusEl.textContent = '已与当前配置同步'
  }
}

async function patchSettings(
  patch: Partial<ReaderSettings>,
  options: { silent?: boolean; fromForm?: boolean } = {}
): Promise<void> {
  try {
    const { settings } = await orca.plugin.request('settings.update', { patch })
    if (options.fromForm) {
      settingsFormDirty = false
    }
    applySettingsToUi(settings, { forceFormSync: options.fromForm })
    if (!options.silent) {
      settingsStatusEl.textContent = '设置已保存'
      showToast('设置已保存', 'success')
    }
  } catch (err) {
    const msg = formatError(err)
    settingsStatusEl.textContent = `保存失败：${msg}`
    showToast(`保存设置失败：${msg}`, 'error')
  }
}

async function loadVoices(provider: 'edge-tts' | 'macos-say'): Promise<void> {
  try {
    const { voices } = await orca.plugin.request('tts.voices', { provider })
    if (provider === 'edge-tts') {
      renderEdgeVoiceOptions(voices)
    } else if (voices.length > 0) {
      macosVoiceOptions.innerHTML = ''
      for (const v of voices) {
        const opt = document.createElement('option')
        opt.value = v.id
        if (v.name && v.name !== v.id) opt.label = v.name
        macosVoiceOptions.appendChild(opt)
      }
    }
  } catch {
    if (provider === 'edge-tts') {
      renderEdgeVoiceOptions([])
    }
  }
}

async function refreshCacheStats(): Promise<void> {
  try {
    const stats: CacheStats = await orca.plugin.request('cache.stats', {})
    cacheStatsEl.textContent = `已缓存 ${stats.entries} 条 · ${formatBytes(stats.totalBytes)} / ${formatBytes(stats.maxBytes)}`
  } catch {
    cacheStatsEl.textContent = '缓存统计暂不可用'
  }
}

settingEdgeVoiceSelect.addEventListener('change', () => {
  if (settingEdgeVoiceSelect.value !== CUSTOM_VOICE_OPTION) {
    settingEdgeVoice.value = settingEdgeVoiceSelect.value
  } else {
    settingEdgeVoice.focus()
  }
})

settingEdgeVoice.addEventListener('input', () => {
  syncEdgeVoiceDropdownWithInput(settingEdgeVoice.value.trim())
})

btnRefreshEdgeVoices.addEventListener('click', () => {
  btnRefreshEdgeVoices.disabled = true
  void loadVoices('edge-tts').finally(() => {
    btnRefreshEdgeVoices.disabled = false
  })
})

document.querySelectorAll<HTMLButtonElement>('[data-toggle-secret]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const targetId = btn.dataset.toggleSecret
    if (!targetId) return
    const input = document.getElementById(targetId) as HTMLInputElement | null
    if (!input) return
    const reveal = input.type === 'password'
    input.type = reveal ? 'text' : 'password'
    btn.textContent = reveal ? '隐藏' : '显示'
  })
})

const markSettingsDirty = (): void => {
  settingsFormDirty = true
  settingsStatusEl.textContent = '有未保存的修改'
}

settingsForm.addEventListener('input', markSettingsDirty)
settingsForm.addEventListener('change', markSettingsDirty)

settingsForm.addEventListener('submit', (e) => {
  e.preventDefault()
  const patch: Partial<ReaderSettings> = {
    provider: settingProvider.value as TtsProviderId,
    skipCodeBlocks: settingSkipCode.checked,
    filterPdfHeaderFooter: settingFilterPdf.checked,
    fishApiKey: settingFishKey.value.trim(),
    fishModel: settingFishModel.value as FishAudioModel,
    fishReferenceId: settingFishRef.value.trim(),
    fishBaseUrl: settingFishUrl.value.trim() || DEFAULT_SETTINGS.fishBaseUrl,
    edgeVoice: settingEdgeVoice.value.trim() || DEFAULT_SETTINGS.edgeVoice,
    openaiBaseUrl: settingOpenaiUrl.value.trim() || DEFAULT_SETTINGS.openaiBaseUrl,
    openaiApiKey: settingOpenaiKey.value.trim(),
    openaiModel: settingOpenaiModel.value.trim() || DEFAULT_SETTINGS.openaiModel,
    openaiVoice: settingOpenaiVoice.value.trim() || DEFAULT_SETTINGS.openaiVoice,
    macosVoice: settingMacosVoice.value.trim()
  }
  settingsStatusEl.textContent = '保存中…'
  void patchSettings(patch, { fromForm: true })
})

btnClearCache.addEventListener('click', () => {
  btnClearCache.disabled = true
  void orca.plugin
    .request('cache.clear', {})
    .then(({ cleared }) => {
      showToast(`已清空 ${cleared} 条本地缓存音频`, 'success')
      return refreshCacheStats()
    })
    .catch((err) => {
      showToast(`清空缓存失败：${formatError(err)}`, 'error')
    })
    .finally(() => {
      btnClearCache.disabled = false
    })
})

// ---------------------------------------------------------------------------
// Keyboard shortcuts
// ---------------------------------------------------------------------------

document.addEventListener('keydown', (e) => {
  const target = e.target as HTMLElement | null
  const tagName = target?.tagName ?? ''
  const isEditing =
    tagName === 'INPUT' ||
    tagName === 'TEXTAREA' ||
    tagName === 'SELECT' ||
    Boolean(target?.isContentEditable)

  if (e.key === 'Escape') {
    if (state.status !== 'idle') {
      e.preventDefault()
      player.stop()
    }
    return
  }

  if (isEditing) return

  const isTabFocused = Boolean(target?.closest('[role="tab"]'))

  if (e.code === 'Space' || e.key === ' ') {
    e.preventDefault()
    if (getActiveSentences().length === 0 && textInput.value.trim()) {
      readTextareaText(true)
    } else {
      void player.toggle()
    }
  } else if (e.key === 'ArrowLeft' && !isTabFocused) {
    e.preventDefault()
    void player.prev()
  } else if (e.key === 'ArrowRight' && !isTabFocused) {
    e.preventDefault()
    void player.next()
  }
})

// ---------------------------------------------------------------------------
// Host & worker subscriptions + initial load
// ---------------------------------------------------------------------------

const disposables: Array<{ dispose(): void } | null | undefined> = [
  orca.on('theme', ({ colorScheme }) => {
    applyTheme(colorScheme)
  }),
  orca.plugin.on('transport.command', (cmd) => {
    switch (cmd.action) {
      case 'toggle':
        if (getActiveSentences().length === 0 && textInput.value.trim()) {
          readTextareaText(true)
        } else {
          void player.toggle()
        }
        break
      case 'stop':
        player.stop()
        break
      case 'next':
        void player.next()
        break
      case 'prev':
        void player.prev()
        break
    }
  }),
  orca.plugin.on('reader.speakText', (payload) => {
    loadTextIntoPlayer(payload.text, {
      title: payload.title || '朗读文本',
      cleanMarkdown: payload.source === 'agent',
      autoPlay: payload.autoPlay,
      updateTextarea: payload.source !== 'agent',
      switchToTextTab: true
    })
  }),
  orca.plugin.on('agent.newReply', ({ reply, autoPlay }) => {
    upsertAgentReply(reply)
    if (autoPlay) {
      const raw = reply.text || reply.preview
      loadTextIntoPlayer(raw, {
        title: reply.title || `${reply.agent} 回复`,
        cleanMarkdown: true,
        autoPlay: true,
        switchToTextTab: true
      })
    }
  }),
  orca.plugin.on('settings.changed', ({ settings }) => {
    applySettingsToUi(settings)
  })
]

window.addEventListener('beforeunload', () => {
  for (const disposable of disposables) {
    disposable?.dispose()
  }
  if (state.toastTimer !== null) {
    window.clearTimeout(state.toastTimer)
    state.toastTimer = null
  }
  cancelPendingPdfLoad()
  player.dispose()
})

async function init(): Promise<void> {
  renderEdgeVoiceOptions([])
  renderTransport()
  renderSentenceList()

  await Promise.allSettled([
    orca.plugin
      .request('settings.read', {})
      .then(({ settings }) => applySettingsToUi(settings))
      .catch(() => {
        applySettingsToUi(DEFAULT_SETTINGS)
      }),
    refreshWorkspaceDocs(),
    refreshAgentReplies(),
    refreshCacheStats(),
    loadVoices('edge-tts'),
    loadVoices('macos-say')
  ])
}

void init()
