import type { JsonValue } from 'orca/host'
import type { OrcaWorkerApi } from 'orca/worker'
import './protocol.ts'
import type { PlaybackStateReport, ReadingProgress } from './protocol.ts'
import { DEFAULT_SETTINGS, type FishAudioModel, type ReaderSettings, type TtsProviderId } from './tts/types.ts'
import { createProviderRegistry, getProvider } from './tts/index.ts'
import { SharedRequests } from './tts/shared-requests.ts'
import { AudioCache, buildCacheKey } from './cache/audio-cache.ts'
import { readSystemClipboard } from './platform/clipboard.ts'
import { readAllowedFileChunk, scanWorkspaceDocs } from './platform/workspace-docs.ts'
import { readMarkdownImageChunk } from './platform/markdown-images.ts'
import { OrcaAgentReader } from './agent/reader.ts'
import { PdfViewStore } from './pdf-view-store.ts'
import { resolveLocale, t, translateExistingMessage } from '../shared/i18n.ts'

const sharedSynthesis = new SharedRequests<import('./tts/types.ts').SynthesizeResult>()
const MAX_SYNTHESIS_CHARS = 2000
const PROGRESS_KEY_PREFIX = 'progress:'
const STATUS_BAR_ID = 'reader-status'
let resetStatusBar: (() => Promise<void>) | null = null

export async function deactivate(): Promise<void> {
  await resetStatusBar?.()
  resetStatusBar = null
}

const VALID_PROVIDERS = new Set<TtsProviderId>(['fish-audio', 'edge-tts', 'openai-compat', 'macos-say'])
const VALID_FISH_MODELS = new Set<FishAudioModel>(['s3-pro', 's2-pro', 's2.1-pro', 's3-pro-free'])

function mergeSettings(raw: Record<string, JsonValue> | undefined): ReaderSettings {
  const s = raw ?? {}
  const str = (key: keyof ReaderSettings, fallback: string): string =>
    typeof s[key] === 'string' ? (s[key] as string) : fallback
  const num = (key: keyof ReaderSettings, fallback: number, min: number, max: number): number => {
    const v = s[key]
    return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback
  }
  const bool = (key: keyof ReaderSettings, fallback: boolean): boolean =>
    typeof s[key] === 'boolean' ? (s[key] as boolean) : fallback

  const rawProvider = str('provider', DEFAULT_SETTINGS.provider) as TtsProviderId
  const rawFishModel = str('fishModel', DEFAULT_SETTINGS.fishModel) as FishAudioModel
  const rawLanguage = str('language', DEFAULT_SETTINGS.language)

  return {
    language: rawLanguage === 'zh-CN' || rawLanguage === 'en' ? rawLanguage : 'auto',
    provider: VALID_PROVIDERS.has(rawProvider) ? rawProvider : DEFAULT_SETTINGS.provider,
    fishApiKey: str('fishApiKey', DEFAULT_SETTINGS.fishApiKey),
    fishModel: VALID_FISH_MODELS.has(rawFishModel) ? rawFishModel : DEFAULT_SETTINGS.fishModel,
    fishReferenceId: str('fishReferenceId', DEFAULT_SETTINGS.fishReferenceId),
    fishBaseUrl: str('fishBaseUrl', DEFAULT_SETTINGS.fishBaseUrl),
    edgeVoice: str('edgeVoice', DEFAULT_SETTINGS.edgeVoice),
    openaiBaseUrl: str('openaiBaseUrl', DEFAULT_SETTINGS.openaiBaseUrl),
    openaiApiKey: str('openaiApiKey', DEFAULT_SETTINGS.openaiApiKey),
    openaiModel: str('openaiModel', DEFAULT_SETTINGS.openaiModel),
    openaiVoice: str('openaiVoice', DEFAULT_SETTINGS.openaiVoice),
    macosVoice: str('macosVoice', DEFAULT_SETTINGS.macosVoice),
    speed: num('speed', DEFAULT_SETTINGS.speed, 0.75, 2.5),
    autoReadAgent: bool('autoReadAgent', DEFAULT_SETTINGS.autoReadAgent),
    skipCodeBlocks: bool('skipCodeBlocks', DEFAULT_SETTINGS.skipCodeBlocks),
    filterPdfHeaderFooter: bool('filterPdfHeaderFooter', DEFAULT_SETTINGS.filterPdfHeaderFooter),
    cacheMaxMb: num('cacheMaxMb', DEFAULT_SETTINGS.cacheMaxMb, 20, 2000)
  }
}

function resolveModelAndVoice(
  providerId: TtsProviderId,
  settings: ReaderSettings,
  overrides?: { model?: string; voice?: string }
): { model: string; voice: string } {
  switch (providerId) {
    case 'fish-audio':
      return {
        model: overrides?.model || settings.fishModel,
        voice: (overrides?.voice ?? settings.fishReferenceId).trim()
      }
    case 'edge-tts':
      return {
        model: 'edge-neural',
        voice: (overrides?.voice || settings.edgeVoice || DEFAULT_SETTINGS.edgeVoice).trim()
      }
    case 'openai-compat':
      return {
        model: overrides?.model || settings.openaiModel || DEFAULT_SETTINGS.openaiModel,
        voice: (overrides?.voice || settings.openaiVoice || DEFAULT_SETTINGS.openaiVoice).trim()
      }
    case 'macos-say':
      return {
        model: 'say',
        voice: (overrides?.voice ?? settings.macosVoice).trim()
      }
  }
}

function parseProgress(raw: JsonValue | null): ReadingProgress | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const obj = raw as Record<string, JsonValue>
  if (typeof obj.docKey !== 'string' || typeof obj.sentenceIndex !== 'number') return null
  return {
    docKey: obj.docKey,
    sentenceIndex: Math.max(0, Math.floor(obj.sentenceIndex)),
    ...(typeof obj.page === 'number' ? { page: Math.max(1, Math.floor(obj.page)) } : {}),
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now()
  }
}

export default async function activate(orca: OrcaWorkerApi): Promise<void> {
  const pdfViews = new PdfViewStore(orca.storage)
  const registry = createProviderRegistry()
  const agentReader = new OrcaAgentReader()

  let settings: ReaderSettings = { ...DEFAULT_SETTINGS }
  try {
    settings = mergeSettings(await orca.settings.get())
  } catch (err) {
    orca.log(`Failed to load settings, using defaults: ${String(err)}`)
  }

  const cache = new AudioCache({ maxBytes: settings.cacheMaxMb * 1024 * 1024 })

  let activePanelId: string | null = null
  let focusedWorkspaceId: string | null = null
  let focusedWorkspaceName: string | null = null
  const previousAgentStates = new Map<string, string>()
  const lastDeliveredReplyHash = new Map<string, string>()
  const agentGenerations = new Map<string, number>()
  let statusBarSeq = 0
  let hostLocale: string | undefined
  let lastStatus: PlaybackStateReport | null = null
  const locale = () => resolveLocale(settings.language, hostLocale)
  const localizeError = (error: unknown): unknown => {
    if (error instanceof Error && error.name !== 'AbortError') {
      const current = locale()
      error.message = translateExistingMessage(translateExistingMessage(error.message, 'zh-CN', current), 'en', current)
    }
    return error
  }
  let statusBarQueue: Promise<void> = Promise.resolve()

  const updateStatusBar = (report: PlaybackStateReport | null): Promise<void> => {
    lastStatus = report
    const seq = ++statusBarSeq
    const update = async (): Promise<void> => {
    if (seq !== statusBarSeq) return
    if (!orca.host.has('statusBar.update')) return
    try {
      if (!report || report.totalSentences === 0 || report.status === 'idle') {
        await orca.host.call('statusBar.update', {
          id: STATUS_BAR_ID,
          icon: 'play',
          text: 'Reader for Orca',
          tone: 'neutral',
          tooltip: `Reader for Orca — ${t(locale(), 'statusHint')}`
        })
        return
      }
      const pos = `${Math.min(report.totalSentences, report.currentIndex + 1)}/${report.totalSentences}`
      const icon = report.status === 'playing' ? 'pause' : 'play'
      const tone =
        report.status === 'playing'
          ? 'accent'
          : report.status === 'loading'
            ? 'warning'
            : 'neutral'
      const prefix = report.status === 'loading' ? `${t(locale(), 'statusLoading')} ` : report.status === 'paused' ? `${t(locale(), 'statusPaused')} ` : ''
      await orca.host.call('statusBar.update', {
        id: STATUS_BAR_ID,
        icon,
        text: `${prefix}${pos}`,
        tone,
        tooltip: `${report.sourceTitle} (${pos}) — ${t(locale(), 'statusHint')}`
      })
    } catch {
      // Status bar updates are best-effort.
    }
    }
    statusBarQueue = statusBarQueue.then(update, update)
    return statusBarQueue
  }
  resetStatusBar = () => updateStatusBar(null)

  const notify = async (title: string, body: string): Promise<void> => {
    if (!orca.host.has('notifications.show')) return
    try {
      await orca.host.call('notifications.show', { title, body })
    } catch {
      // Best-effort notification.
    }
  }

  // Sync external settings changes (e.g. from Orca Settings UI)
  orca.settings.onDidChange(async () => {
    try {
      const next = mergeSettings(await orca.settings.get())
      const prevMax = settings.cacheMaxMb
      settings = next
      if (next.cacheMaxMb !== prevMax) {
        await cache.setMaxBytes(next.cacheMaxMb * 1024 * 1024)
      }
      orca.panels.post('settings.changed', { settings })
      void updateStatusBar(lastStatus)
    } catch (err) {
      orca.log(`Settings sync failed: ${String(err)}`)
    }
  })

  // Track focused workspace for prioritizing Agent replies and scanning local PDF/MD docs
  orca.events.on('workspace.changed', (payload) => {
    focusedWorkspaceId = payload.context?.workspaceId ?? null
    focusedWorkspaceName = payload.context?.displayName ?? null
  })

  const resolveWorkspaces = async (): Promise<{
    focusedName: string | null
    focusedPath: string | null
    allLocalPaths: string[]
  }> => {
    const allLocalPaths: string[] = []
    let focusedPath: string | null = null
    let focusedName: string | null = focusedWorkspaceName
    try {
      if (orca.host.has('workspace.readContext')) {
        const ctx = await orca.host.call('workspace.readContext')
        if (ctx?.workspaceId) focusedWorkspaceId = ctx.workspaceId
        if (ctx?.displayName) focusedName = ctx.displayName
      }
      if (orca.host.has('workspace.list')) {
        const list = await orca.host.call('workspace.list')
        for (const ws of list.workspaces) {
          if (ws.path && (!ws.hostId || ws.hostId === 'local')) {
            allLocalPaths.push(ws.path)
            if (
              (focusedWorkspaceId && ws.id === focusedWorkspaceId) ||
              (!focusedPath && focusedName && ws.name === focusedName)
            ) {
              focusedPath = ws.path
              focusedName = ws.name
            }
          }
        }
        if (!focusedPath && allLocalPaths.length > 0) {
          focusedPath = allLocalPaths[0]!
          focusedName = list.workspaces[0]?.name ?? focusedName
        }
      }
    } catch (err) {
      orca.log(`Failed to resolve workspaces: ${String(err)}`)
    }
    return { focusedName, focusedPath, allLocalPaths }
  }

  // Watch agent turn completions -> surface new replies to sidebar & optional auto-read
  orca.events.on('agent.status.changed', async (payload) => {
    const key = payload.sessionId || payload.paneKey
    const generation = (agentGenerations.get(key) ?? 0) + 1
    agentGenerations.set(key, generation)
    const prevState = previousAgentStates.get(key)
    previousAgentStates.set(key, payload.state)

    const finishedNow =
      prevState === 'working' &&
      (payload.state === 'done' || payload.state === 'waiting' || payload.state === 'blocked')
    if (!finishedNow || !payload.sessionId) return

    try {
      const reply = await agentReader.readLatestReply(payload.sessionId, {
        ...(payload.title ? { title: payload.title } : {}),
        state: payload.state,
        updatedAt: payload.receivedAt || Date.now()
      })
      if (agentGenerations.get(key) !== generation || !reply || !reply.text.trim()) return

      const sig = `${reply.text.length}:${reply.text.slice(0, 80)}:${reply.text.slice(-80)}`
      if (lastDeliveredReplyHash.get(payload.sessionId) === sig) return
      lastDeliveredReplyHash.set(payload.sessionId, sig)

      orca.panels.post('agent.newReply', {
        reply,
        autoPlay: settings.autoReadAgent
      })
    } catch (err) {
      orca.log(`Failed to read completed agent reply (${payload.sessionId}): ${String(err)}`)
    }
  })

  // -------------------------------------------------------------------------
  // Panel / Custom Editor Request Handlers
  // -------------------------------------------------------------------------

  orca.panels.handle('tts.synthesize', async (input, context) => {
    const text = (input?.text ?? '').trim()
    if (!text) {
      throw Object.assign(new Error(t(locale(), 'emptySpeech')), { code: 'invalid_params' })
    }
    if (text.length > MAX_SYNTHESIS_CHARS) {
      throw Object.assign(
        new Error(t(locale(), 'tooLong', { length: text.length, max: MAX_SYNTHESIS_CHARS })),
        { code: 'invalid_params' }
      )
    }

    const providerId =
      input.provider && VALID_PROVIDERS.has(input.provider) ? input.provider : settings.provider
    const speed =
      typeof input.speed === 'number' && Number.isFinite(input.speed)
        ? Math.min(2.5, Math.max(0.75, input.speed))
        : settings.speed
    const { model, voice } = resolveModelAndVoice(providerId, settings, {
      model: input.model,
      voice: input.voice
    })

    const cacheKey = buildCacheKey({
      provider: providerId,
      model,
      voice,
      speed,
      text,
      baseUrl: providerId === 'fish-audio' ? settings.fishBaseUrl : providerId === 'openai-compat' ? settings.openaiBaseUrl : undefined
    })

    return sharedSynthesis.run(cacheKey, context.signal, async upstreamSignal => {
      if (!input.skipCache) {
        try {
          const hit = await cache.get(cacheKey)
          if (upstreamSignal.aborted) throw new DOMException('Aborted', 'AbortError')
          if (hit) return { ...hit, cached: true }
        } catch (err) {
          if (upstreamSignal.aborted) throw err
          orca.log(`Cache read error: ${String(err)}`)
        }
      }
      if (upstreamSignal.aborted) throw new DOMException('Aborted', 'AbortError')
      if (providerId === 'fish-audio' && !settings.fishApiKey.trim()) throw new Error(t(locale(), 'fishKeyMissing'))
      const provider = getProvider(registry, providerId)
      let result: Awaited<ReturnType<typeof provider.synthesize>>
      try { result = await provider.synthesize(text, settings, { model, voice, speed }, upstreamSignal) }
      catch (error) { throw localizeError(error) }
      if (upstreamSignal.aborted) throw new DOMException('Aborted', 'AbortError')
      if (!input.skipCache) {
        void cache.set(cacheKey, result).catch(err => orca.log(`Cache write error: ${String(err)}`))
      }
      return { ...result, cached: false }
    })
  })

  orca.panels.handle('tts.voices', async (input, context) => {
    const providerId =
      input?.provider && VALID_PROVIDERS.has(input.provider) ? input.provider : settings.provider
    const provider = getProvider(registry, providerId)
    const voices = provider.listVoices ? await provider.listVoices(settings, context.signal) : []
    return { voices }
  })

  orca.panels.handle('settings.read', async () => {
    try {
      settings = mergeSettings(await orca.settings.get())
    } catch {
      // Keep cached settings if host read fails.
    }
    return { settings }
  })

  orca.panels.handle('locale.report', async (input) => {
    if (typeof input?.locale === 'string' && input.locale.length <= 128) {
      hostLocale = input.locale
      void updateStatusBar(lastStatus)
    }
    return { ok: true as const }
  })

  orca.panels.handle('settings.update', async (input) => {
    const patch = input?.patch ?? {}
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue
      if (key in DEFAULT_SETTINGS) {
        await orca.settings.set(key, value as JsonValue)
      }
    }
    const prevMax = settings.cacheMaxMb
    settings = mergeSettings(await orca.settings.get())
    if (settings.cacheMaxMb !== prevMax) {
      await cache.setMaxBytes(settings.cacheMaxMb * 1024 * 1024)
    }
    orca.panels.post('settings.changed', { settings })
    void updateStatusBar(lastStatus)
    return { settings }
  })

  orca.panels.handle('clipboard.read', async () => {
    const text = await readSystemClipboard()
    return { text }
  })

  orca.panels.handle('agent.listReplies', async (input) => {
    const replies = await agentReader.listLatestReplies(input?.limit ?? 10)
    return { replies: replies.map(reply => ({ ...reply, text: reply.text.slice(0, 12000) })) }
  })

  orca.panels.handle('agent.readReply', async (input) => {
    const reply = await agentReader.readLatestReply(input?.sessionId ?? '')
    return { reply }
  })

  orca.panels.handle('progress.get', async (input) => {
    const docKey = (input?.docKey ?? '').trim()
    if (!docKey) return { progress: null }
    const raw = await orca.storage.get(`${PROGRESS_KEY_PREFIX}${docKey}`)
    return { progress: parseProgress(raw) }
  })

  orca.panels.handle('pdf-view.get', async ({docKey}) => ({ view: await pdfViews.get(docKey) }))
  orca.panels.handle('pdf-view.save', async ({docKey, view}) => {
    await pdfViews.save(docKey, view)
    return { ok: true as const }
  })

  orca.panels.handle('progress.save', async (input) => {
    const docKey = (input?.docKey ?? '').trim()
    if (!docKey) {
      throw Object.assign(new Error('docKey is required'), { code: 'invalid_params' })
    }
    const payload: Record<string, JsonValue> = {
      docKey,
      sentenceIndex: Math.max(0, Math.floor(input.sentenceIndex)),
      updatedAt: Date.now()
    }
    if (typeof input.page === 'number' && Number.isFinite(input.page)) {
      payload.page = Math.max(1, Math.floor(input.page))
    }
    await orca.storage.set(`${PROGRESS_KEY_PREFIX}${docKey}`, payload)
    return { ok: true as const }
  })

  orca.panels.handle('playback.report', async (input, context) => {
    if (input.status === 'playing' || input.status === 'loading') {
      if (activePanelId && activePanelId !== context.panel.id) {
        orca.panels.post('transport.command', { action: 'stop' }, { panel: activePanelId })
      }
      activePanelId = context.panel.id
      await updateStatusBar(input)
    } else if (input.status === 'paused') {
      activePanelId = context.panel.id
      await updateStatusBar(input)
    } else if (!activePanelId || activePanelId === context.panel.id) {
      await updateStatusBar(input)
    }
    return { ok: true as const }
  })

  orca.panels.handle('cache.stats', async () => cache.stats())

  orca.panels.handle('cache.clear', async () => {
    const cleared = await cache.clear()
    return { cleared }
  })

  orca.panels.handle('files.listDocs', async (input) => {
    const { focusedName, focusedPath } = await resolveWorkspaces()
    if (!focusedPath) return { workspaceName: focusedName, files: [] }
    const files = await scanWorkspaceDocs(focusedPath, input?.limit ?? 40)
    return { workspaceName: focusedName, files }
  })

  orca.panels.handle('files.readChunk', async (input) => {
    const { allLocalPaths } = await resolveWorkspaces()
    try { return await readAllowedFileChunk(input.fullPath, allLocalPaths, input.offset, input.length) }
    catch (error) { throw localizeError(error) }
  })

  orca.panels.handle('markdown.readImageChunk', async input => {
    const { focusedPath, allLocalPaths } = await resolveWorkspaces()
    return readMarkdownImageChunk(input, focusedPath, allLocalPaths)
  })

  // -------------------------------------------------------------------------
  // Global Commands & Keybindings
  // -------------------------------------------------------------------------

  const dispatchTransport = (action: 'toggle' | 'stop' | 'next' | 'prev'): void => {
    if (activePanelId) {
      orca.panels.post('transport.command', { action }, { panel: activePanelId })
    } else {
      orca.panels.post('transport.command', { action })
    }
  }

  orca.commands.register('orcaReader.togglePlay', () => {
    dispatchTransport('toggle')
  })

  orca.commands.register('orcaReader.stop', () => {
    dispatchTransport('stop')
  })

  orca.commands.register('orcaReader.nextSentence', () => {
    dispatchTransport('next')
  })

  orca.commands.register('orcaReader.prevSentence', () => {
    dispatchTransport('prev')
  })

  orca.commands.register('orcaReader.readClipboard', async () => {
    try {
      const text = await readSystemClipboard()
      if (!text) {
        await notify('Reader for Orca', t(locale(), 'clipboardEmpty'))
        return
      }
      orca.panels.post('reader.speakText', {
        text,
        title: t(locale(), 'clipboardTitle'),
        source: 'clipboard',
        autoPlay: true
      })
    } catch (err) {
      await notify('Reader for Orca', t(locale(), 'clipboardFailed', { error: err instanceof Error ? err.message : String(err) }))
    }
  })

  orca.commands.register('orcaReader.readLatestAgent', async () => {
    try {
      const replies = await agentReader.listLatestReplies(6)
      if (replies.length === 0) {
        await notify('Reader for Orca', t(locale(), 'agentEmpty'))
        return
      }
      const preferred =
        (focusedWorkspaceName
          ? replies.find((r) => r.workspaceName === focusedWorkspaceName)
          : undefined) ?? replies[0]!
      orca.panels.post('reader.speakText', {
        text: preferred.text,
        title: preferred.title || t(locale(), 'agentTitle'),
        source: 'agent',
        autoPlay: true
      })
    } catch (err) {
      await notify('Reader for Orca', t(locale(), 'agentFailed', { error: err instanceof Error ? err.message : String(err) }))
    }
  })

  await updateStatusBar(null)
  orca.log('Reader for Orca worker activated')
}
