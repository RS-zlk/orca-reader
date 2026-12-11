import type { ReaderSettings, SynthesizeResult, TtsProviderId, VoiceOption } from './tts/types.ts'

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused'

export interface PlaybackStateReport {
  status: PlaybackStatus
  sourceTitle: string
  currentIndex: number
  totalSentences: number
  surface: 'panel' | 'pdf-reader' | 'md-reader'
}

export interface AgentReplySummary {
  sessionId: string
  title: string
  agent: string
  workspaceName: string
  state: string
  updatedAt: number
  text: string
  preview: string
}

export interface ReadingProgress {
  docKey: string
  page?: number
  sentenceIndex: number
  updatedAt: number
}

export interface PdfView {
  zoomMode: 'manual' | 'fit-width' | 'fit-page'
  zoom: number
  viewPage: number
  pageOffsetRatio: number
  scrollLeftRatio: number
}

export interface WorkspaceDocItem {
  name: string
  relativePath: string
  fullPath: string
  ext: '.pdf' | '.md' | '.markdown' | '.mdx' | '.txt'
  size: number
  mtimeMs: number
}

export interface CacheStats {
  entries: number
  totalBytes: number
  maxBytes: number
}

export type TransportCommand =
  | { action: 'toggle' }
  | { action: 'stop' }
  | { action: 'next' }
  | { action: 'prev' }

declare module 'orca' {
  interface PluginRequests {
    'locale.report': {
      input: { locale: string }
      output: { ok: true }
    }
    'tts.synthesize': {
      input: {
        text: string
        provider?: TtsProviderId
        voice?: string
        model?: string
        speed?: number
        skipCache?: boolean
      }
      output: SynthesizeResult
    }
    'tts.voices': {
      input: { provider?: TtsProviderId }
      output: { voices: VoiceOption[] }
    }
    'settings.read': {
      input: Record<string, never>
      output: { settings: ReaderSettings }
    }
    'settings.update': {
      input: { patch: Partial<ReaderSettings> }
      output: { settings: ReaderSettings }
    }
    'clipboard.read': {
      input: Record<string, never>
      output: { text: string }
    }
    'agent.listReplies': {
      input: { limit?: number }
      output: { replies: AgentReplySummary[] }
    }
    'agent.readReply': {
      input: { sessionId: string }
      output: { reply: AgentReplySummary | null }
    }
    'progress.get': {
      input: { docKey: string }
      output: { progress: ReadingProgress | null }
    }
    'progress.save': {
      input: { docKey: string; page?: number; sentenceIndex: number }
      output: { ok: true }
    }
    'pdf-view.get': {
      input: { docKey: string }
      output: { view: PdfView | null }
    }
    'pdf-view.save': {
      input: { docKey: string; view: PdfView }
      output: { ok: true }
    }
    'playback.report': {
      input: PlaybackStateReport
      output: { ok: true }
    }
    'cache.stats': {
      input: Record<string, never>
      output: CacheStats
    }
    'cache.clear': {
      input: Record<string, never>
      output: { cleared: number }
    }
    'files.listDocs': {
      input: { limit?: number }
      output: { workspaceName: string | null; files: WorkspaceDocItem[] }
    }
    'files.readChunk': {
      input: { fullPath: string; offset: number; length?: number }
      output: { base64: string; totalBytes: number; nextOffset: number; done: boolean }
    }
    'markdown.readImageChunk': {
      input: { src: string; docKey?: string; offset?: number; length?: number }
      output: { base64: string; mime: string; totalBytes: number; nextOffset: number; done: boolean }
    }
  }

  interface PluginPanelEvents {
    'transport.command': TransportCommand
    'reader.speakText': {
      text: string
      title: string
      source: 'clipboard' | 'agent' | 'selection'
      autoPlay: boolean
    }
    'agent.newReply': {
      reply: AgentReplySummary
      autoPlay: boolean
    }
    'settings.changed': {
      settings: ReaderSettings
    }
  }
}
