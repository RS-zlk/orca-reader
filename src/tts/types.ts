export type TtsProviderId = 'fish-audio' | 'edge-tts' | 'openai-compat' | 'macos-say'

export type FishAudioModel = 's3-pro' | 's2-pro' | 's2.1-pro' | 's3-pro-free'
import type { LanguageSetting } from '../../shared/i18n.ts'

export interface WordTiming {
  /** Spoken word or token text */
  text: string
  /** Start offset in seconds from beginning of this audio clip */
  start: number
  /** End offset in seconds from beginning of this audio clip */
  end: number
  /** Optional character offset in the input sentence text */
  charStart?: number
  charEnd?: number
}

export interface ReaderSettings {
  language: LanguageSetting
  provider: TtsProviderId
  fishApiKey: string
  fishModel: FishAudioModel
  fishReferenceId: string
  fishBaseUrl: string
  edgeVoice: string
  openaiBaseUrl: string
  openaiApiKey: string
  openaiModel: string
  openaiVoice: string
  macosVoice: string
  speed: number
  autoReadAgent: boolean
  skipCodeBlocks: boolean
  filterPdfHeaderFooter: boolean
  cacheMaxMb: number
}

export const DEFAULT_SETTINGS: ReaderSettings = {
  language: 'auto',
  provider: 'fish-audio',
  fishApiKey: '',
  fishModel: 's3-pro',
  fishReferenceId: '',
  fishBaseUrl: 'https://api.fish.audio',
  edgeVoice: 'zh-CN-XiaoxiaoNeural',
  openaiBaseUrl: 'http://127.0.0.1:8880/v1',
  openaiApiKey: '',
  openaiModel: 'kokoro',
  openaiVoice: 'alloy',
  macosVoice: 'Tingting',
  speed: 1.0,
  autoReadAgent: false,
  skipCodeBlocks: true,
  filterPdfHeaderFooter: true,
  cacheMaxMb: 300
}

export interface SynthesizeRequest {
  text: string
  provider?: TtsProviderId
  voice?: string
  model?: string
  speed?: number
  skipCache?: boolean
}

export interface SynthesizeResult {
  /** Base64-encoded audio bytes (mp3, opus, wav, or aiff/m4a) */
  audioBase64: string
  mimeType: string
  /** Duration in seconds if known by provider */
  durationSec?: number
  /** Word/token level timestamps; empty array means sentence-level highlighting fallback */
  timings: WordTiming[]
  provider: TtsProviderId
  cached: boolean
}

export interface VoiceOption {
  id: string
  name: string
  locale: string
  provider: TtsProviderId
}

export interface TtsProvider {
  readonly id: TtsProviderId
  synthesize(
    text: string,
    settings: ReaderSettings,
    overrides?: { voice?: string; model?: string; speed?: number },
    signal?: AbortSignal
  ): Promise<Omit<SynthesizeResult, 'cached'>>
  listVoices?(settings: ReaderSettings, signal?: AbortSignal): Promise<VoiceOption[]>
}
