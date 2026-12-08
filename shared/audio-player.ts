import type { PlaybackStatus } from '../src/protocol.ts'
import type { SynthesizeResult, TtsProviderId } from '../src/tts/types.ts'

export interface PlayableSentence { id: number; text: string; page?: number; meta?: unknown }
export interface PlayerCallbacks {
  onStateChange?: (state: { status: PlaybackStatus; currentIndex: number; total: number; error?: string }) => void
  onSentenceStart?: (index: number, sentence: PlayableSentence) => void
  onFinish?: () => void
}
export interface SynthesizeFn {
  (text: string, overrides?: Overrides): Promise<SynthesizeResult>
}
type Overrides = { provider?: TtsProviderId; voice?: string; model?: string; baseUrl?: string; speed?: number }
type AudioItem = { result: SynthesizeResult; url: string }

export class OrcaAudioPlayer {
  private audio: HTMLAudioElement | null = null
  private cancelMetadata: (() => void) | null = null
  private sentences: PlayableSentence[] = []
  private status: PlaybackStatus = 'idle'
  private currentIndex = 0
  private speed = 1
  private overrides: Overrides = {}
  private audioOffsetSec = 0
  private duration = 0
  private end = Infinity
  private currentAudio: AudioItem | null = null
  private cache = new Map<number, AudioItem>()
  private inFlight = new Map<number, Promise<AudioItem>>()
  private cacheGeneration = 0
  private playGeneration = 0
  private frame: number | null = null
  private prefetchRunning = false
  private disposed = false
  private audioSeekingReady = false

  private readonly synthesize: SynthesizeFn
  private readonly callbacks: PlayerCallbacks

  constructor(synthesize: SynthesizeFn, callbacks: PlayerCallbacks = {}) {
    this.synthesize = synthesize
    this.callbacks = callbacks
  }

  private emit(error?: string): void {
    this.callbacks.onStateChange?.({ status: this.status, currentIndex: this.currentIndex, total: this.sentences.length, ...(error ? { error } : {}) })
  }
  private preservePitch(audio: HTMLAudioElement): void {
    audio.preservesPitch = true
    ;(audio as HTMLAudioElement & { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true
  }
  private detach(): void {
    if (this.frame !== null) cancelAnimationFrame(this.frame)
    this.frame = null
    this.cancelMetadata?.()
    this.cancelMetadata = null
    const audio = this.audio
    this.audio = null
    this.audioSeekingReady = false
    if (audio) {
      audio.onended = null
      audio.ontimeupdate = null
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
    if (this.currentAudio && ![...this.cache.values()].some(item => item.url === this.currentAudio!.url)) URL.revokeObjectURL(this.currentAudio.url)
    this.currentAudio = null
  }
  private invalidateCache(): void {
    this.cacheGeneration++
    for (const item of this.cache.values()) if (item.url !== this.currentAudio?.url) URL.revokeObjectURL(item.url)
    this.cache.clear()
    this.inFlight.clear()
  }
  private async getAudio(index: number): Promise<AudioItem> {
    const cached = this.cache.get(index)
    if (cached) {
      this.cache.delete(index)
      this.cache.set(index, cached)
      return cached
    }
    const existing = this.inFlight.get(index)
    if (existing) return existing
    const sentence = this.sentences[index]
    if (!sentence) throw new Error('Sentence is unavailable')
    const generation = this.cacheGeneration
    const overrides = { ...this.overrides, speed: 1.0 }
    const promise = (async () => {
      const result = await this.synthesize(sentence.text, overrides)
      if (generation !== this.cacheGeneration || this.disposed) throw new Error('Audio request is stale')
      const binary = atob(result.audioBase64)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
      if (generation !== this.cacheGeneration || this.disposed) throw new Error('Audio request is stale')
      const url = URL.createObjectURL(new Blob([bytes], { type: result.mimeType || 'audio/mpeg' }))
      const item = { result, url }
      this.cache.set(index, item)
      while (this.cache.size > 20) {
        const oldest = this.cache.keys().next().value!
        const evicted = this.cache.get(oldest)!
        this.cache.delete(oldest)
        if (evicted.url !== this.currentAudio?.url) URL.revokeObjectURL(evicted.url)
      }
      return item
    })()
    this.inFlight.set(index, promise)
    try { return await promise } finally {
      if (this.inFlight.get(index) === promise) this.inFlight.delete(index)
    }
  }
  private prefetch(): void {
    if (this.prefetchRunning || this.disposed) return
    this.prefetchRunning = true
    const generation = this.cacheGeneration
    const startingIndex = this.currentIndex
    void (async () => {
      try {
        for (const index of [this.currentIndex + 1, this.currentIndex + 2]) {
          if (generation !== this.cacheGeneration || index >= this.sentences.length) break
          try { await this.getAudio(index) } catch { /* playback will retry */ }
        }
      } finally {
        this.prefetchRunning = false
        if (!this.disposed && this.status === 'playing' && (generation !== this.cacheGeneration || startingIndex !== this.currentIndex)) this.prefetch()
      }
    })()
  }
  private advance(generation: number, audio: HTMLAudioElement): void {
    if (generation !== this.playGeneration || this.audio !== audio) return
    this.detach()
    this.audioOffsetSec = 0
    if (this.currentIndex + 1 < this.sentences.length) void this.start(this.currentIndex + 1, 0)
    else {
      ++this.playGeneration
      this.status = 'idle'
      this.emit()
      this.callbacks.onFinish?.()
    }
  }
  private tick(generation: number): void {
    const audio = this.audio
    const item = this.currentAudio
    if (generation !== this.playGeneration || this.status !== 'playing' || !audio || !item) return
    const sentence = this.sentences[this.currentIndex]
    if (!sentence) return
    const time = audio.currentTime
    if (this.end < Infinity && time >= this.end) {
      this.advance(generation, audio)
      return
    }
    if (generation === this.playGeneration && this.status === 'playing') this.frame = requestAnimationFrame(() => this.tick(generation))
  }
  private async start(index: number, offset: number): Promise<void> {
    const generation = ++this.playGeneration
    this.detach()
    this.currentIndex = index
    this.audioOffsetSec = offset
    this.currentAudio = null
    this.status = 'loading'
    this.emit()
    try {
      const cacheGeneration = this.cacheGeneration
      let item: AudioItem
      try { item = await this.getAudio(index) } catch (error) {
        if (cacheGeneration === this.cacheGeneration || generation !== this.playGeneration || this.disposed) throw error
        item = await this.getAudio(index)
      }
      if (generation !== this.playGeneration || this.disposed) return
      const audio = new Audio()
      this.audio = audio
      this.currentAudio = item
      this.preservePitch(audio)
      audio.defaultPlaybackRate = this.speed
      audio.playbackRate = this.speed
      audio.onended = () => this.advance(generation, audio)
      audio.ontimeupdate = () => {
        if (this.status === 'playing' && audio.currentTime >= this.end) this.advance(generation, audio)
      }
      const ready = new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => { cleanup(); reject(new Error('Audio metadata timed out')) }, 10000)
        const cleanup = () => {
          clearTimeout(timer)
          audio.removeEventListener('loadedmetadata', onMetadata)
          audio.removeEventListener('error', onError)
          if (this.cancelMetadata === cancel) this.cancelMetadata = null
        }
        const onMetadata = () => { cleanup(); resolve() }
        const onError = () => { cleanup(); reject(new Error('Unable to load audio')) }
        const cancel = () => { cleanup(); resolve() }
        this.cancelMetadata = cancel
        audio.addEventListener('loadedmetadata', onMetadata)
        audio.addEventListener('error', onError)
        if (audio.readyState >= 1) onMetadata()
      })
      audio.src = item.url
      audio.load()
      if (audio.readyState >= 1) this.cancelMetadata?.()
      await ready
      if (generation !== this.playGeneration || this.disposed || this.audio !== audio) return
      this.duration = Number.isFinite(audio.duration) ? audio.duration : (item.result.durationSec ?? 0)
      const lastEnd = item.result.timings.reduce((max, timing) => Math.max(max, timing.end), 0)
      this.end = item.result.timings.length > 0 && this.duration > 0 ? Math.min(this.duration, lastEnd + 0.18) : (this.duration || Infinity)
      this.audioOffsetSec = Math.min(offset, this.end)
      audio.currentTime = this.audioOffsetSec
      this.audioSeekingReady = true
      this.preservePitch(audio)
      audio.playbackRate = this.speed
      await audio.play()
      if (generation !== this.playGeneration || this.disposed || this.audio !== audio) { audio.pause(); return }
      this.status = 'playing'
      this.emit()
      if (generation !== this.playGeneration) return
      this.callbacks.onSentenceStart?.(index, this.sentences[index]!)
      this.tick(generation)
      this.prefetch()
    } catch (error) {
      if (generation !== this.playGeneration || this.disposed) return
      this.detach()
      this.status = 'idle'
      this.emit(error instanceof Error ? error.message : String(error))
    }
  }
  load(sentences: PlayableSentence[], startIndex = 0): void {
    ++this.playGeneration
    this.detach()
    this.invalidateCache()
    this.sentences = sentences.slice()
    this.currentIndex = Math.max(0, Math.min(this.sentences.length - 1, Math.floor(startIndex) || 0))
    this.audioOffsetSec = 0
    this.currentAudio = null
    this.status = 'idle'
    this.emit()
  }
  async play(fromIndex?: number): Promise<void> {
    if (!this.sentences.length || this.disposed) return
    const index = fromIndex === undefined ? this.currentIndex : Math.max(0, Math.min(this.sentences.length - 1, Math.floor(fromIndex) || 0))
    await this.start(index, fromIndex === undefined && this.status === 'paused' ? this.audioOffsetSec : 0)
  }
  pause(): void {
    if (this.status !== 'playing' && this.status !== 'loading') return
    if (this.audio && this.audioSeekingReady) this.audioOffsetSec = this.audio.currentTime
    ++this.playGeneration
    this.detach()
    this.status = 'paused'
    this.emit()
  }
  async resume(): Promise<void> { if (this.status === 'paused') await this.play() }
  async toggle(): Promise<void> {
    if (this.status === 'playing' || this.status === 'loading') this.pause()
    else if (this.status === 'paused') await this.resume()
    else await this.play()
  }
  stop(): void {
    ++this.playGeneration
    this.detach()
    this.audioOffsetSec = 0
    this.currentAudio = null
    this.status = 'idle'
    this.emit()
  }
  async next(): Promise<void> { await this.jumpTo(this.currentIndex + 1, true) }
  async prev(): Promise<void> { await this.jumpTo(this.currentIndex - 1, true) }
  async jumpTo(index: number, autoPlay = true): Promise<void> {
    if (!this.sentences.length || this.disposed) return
    index = Math.max(0, Math.min(this.sentences.length - 1, Math.floor(index) || 0))
    if (autoPlay) await this.start(index, 0)
    else {
      this.stop()
      this.currentIndex = index
      this.emit()
    }
  }
  setSpeed(rate: number): void {
    if (!Number.isFinite(rate)) return
    this.speed = Math.max(0.75, Math.min(2.5, rate))
    if (this.audio) {
      this.preservePitch(this.audio)
      this.audio.playbackRate = this.speed
    }
    this.emit()
  }
  setProviderOverrides(overrides: Overrides): void {
    const clean: Overrides = {}
    if (overrides.provider !== undefined) clean.provider = overrides.provider
    if (overrides.voice !== undefined) clean.voice = overrides.voice
    if (overrides.model !== undefined) clean.model = overrides.model
    if (overrides.baseUrl !== undefined) clean.baseUrl = overrides.baseUrl
    if (overrides.speed !== undefined) clean.speed = overrides.speed
    const changed = clean.provider !== this.overrides.provider || clean.voice !== this.overrides.voice || clean.model !== this.overrides.model || clean.baseUrl !== this.overrides.baseUrl
    this.overrides = clean
    if (changed) this.invalidateCache()
  }
  getState(): { status: PlaybackStatus; currentIndex: number; total: number; speed: number } {
    return { status: this.status, currentIndex: this.currentIndex, total: this.sentences.length, speed: this.speed }
  }
  getInteractionVersion(): number { return this.playGeneration }
  dispose(): void {
    if (this.disposed) return
    this.stop()
    this.disposed = true
    this.invalidateCache()
  }
}
