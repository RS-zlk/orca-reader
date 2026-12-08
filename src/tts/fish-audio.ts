import type { ReaderSettings, SynthesizeResult, TtsProvider, WordTiming } from './types.ts'

type FishEvent = {
  audio_base64?: string
  chunk_audio_offset_sec?: number
  alignment?: { audio_duration?: number; segments?: Array<{ text: string; start: number; end: number }> }
}

class FishSseParser {
  private lineBuffer = ''
  private dataLines: string[] = []
  private audio: Buffer[] = []
  private cursor = 0
  private duration = 0
  readonly timings: WordTiming[] = []

  private readonly originalText: string

  constructor(originalText: string) { this.originalText = originalText }

  push(chunk: string): void {
    this.lineBuffer += chunk
    let newline: number
    while ((newline = this.lineBuffer.indexOf('\n')) !== -1) {
      const line = this.lineBuffer.slice(0, newline).replace(/\r$/, '')
      this.lineBuffer = this.lineBuffer.slice(newline + 1)
      this.consumeLine(line)
    }
  }

  finish(): { audioBase64: string; timings: WordTiming[]; durationSec: number } {
    if (this.lineBuffer) this.consumeLine(this.lineBuffer.replace(/\r$/, ''))
    this.consumeLine('')
    return { audioBase64: Buffer.concat(this.audio).toString('base64'), timings: this.timings, durationSec: this.duration }
  }

  private consumeLine(line: string): void {
    if (line.startsWith('data:')) {
      this.dataLines.push(line.slice(5).replace(/^ /, ''))
      return
    }
    if (line !== '' || this.dataLines.length === 0) return
    const data = this.dataLines.join('\n').trim()
    this.dataLines = []
    if (!data || data === '[DONE]') return
    const event = JSON.parse(data) as FishEvent
    if (event.audio_base64) this.audio.push(Buffer.from(event.audio_base64, 'base64'))
    const offset = event.chunk_audio_offset_sec ?? 0
    if (event.alignment?.audio_duration !== undefined) {
      this.duration = Math.max(this.duration, offset + event.alignment.audio_duration)
    }
    for (const segment of event.alignment?.segments ?? []) {
      const start = offset + segment.start
      const end = offset + segment.end
      const timing: WordTiming = { text: segment.text, start, end }
      const index = segment.text ? this.originalText.indexOf(segment.text, this.cursor) : -1
      if (index !== -1) {
        timing.charStart = index
        timing.charEnd = index + segment.text.length
        this.cursor = timing.charEnd
      }
      this.timings.push(timing)
      this.duration = Math.max(this.duration, end)
    }
  }
}

export function parseFishSseEvents(rawSse: string, originalText: string): { audioBase64: string; timings: WordTiming[]; durationSec: number } {
  const parser = new FishSseParser(originalText)
  parser.push(rawSse)
  return parser.finish()
}

export class FishAudioProvider implements TtsProvider {
  readonly id = 'fish-audio' as const

  private readonly fetchFn: typeof fetch

  constructor(fetchFn: typeof fetch = fetch) { this.fetchFn = fetchFn }

  async synthesize(text: string, settings: ReaderSettings, overrides?: { voice?: string; model?: string; speed?: number }, signal?: AbortSignal): Promise<Omit<SynthesizeResult, 'cached'>> {
    const key = settings.fishApiKey?.trim()
    if (!key) throw new Error('请先在设置中填写 Fish Audio API Key')
    const baseUrl = (settings.fishBaseUrl || 'https://api.fish.audio').replace(/\/+$/, '')
    const voice = (overrides?.voice || settings.fishReferenceId || '').trim()
    const speed = Math.min(2, Math.max(0.5, overrides?.speed ?? settings.speed ?? 1.0))
    const body = JSON.stringify({ text, format: 'mp3', latency: 'balanced', ...(voice ? { reference_id: voice } : {}), prosody: { speed } })
    for (let attempt = 0; attempt < 2; attempt++) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      const controller = new AbortController()
      let timedOut = false
      const abort = () => controller.abort()
      signal?.addEventListener('abort', abort, { once: true })
      const timer = setTimeout(() => { timedOut = true; controller.abort() }, 15000)
      let retry = false
      let httpStatus: number | null = null
      try {
        const response = await this.fetchFn(`${baseUrl}/v1/tts`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', model: overrides?.model || settings.fishModel || 's3-pro' },
          body, signal: controller.signal
        })
        httpStatus = response.status
        if (!response.ok) {
          retry = response.status === 429 || response.status >= 500
          throw await fishHttpError(response, key)
        }
        const audioBase64 = Buffer.from(await response.arrayBuffer()).toString('base64')
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
        return { audioBase64, mimeType: 'audio/mpeg', timings: [], provider: this.id }
      } catch (error) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
        if (timedOut || (httpStatus === null && error instanceof TypeError)) retry = true
        if (!retry || attempt === 1) {
          if (timedOut) throw new Error('Fish Audio 请求超时')
          const message = error instanceof Error ? error.message : String(error)
          throw new Error(message.replaceAll(key, '[REDACTED]'))
        }
      } finally {
        clearTimeout(timer)
        signal?.removeEventListener('abort', abort)
      }
      await new Promise<void>((resolve, reject) => {
        const abort = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); reject(new DOMException('Aborted', 'AbortError')) }
        const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve() }, 150)
        signal?.addEventListener('abort', abort, { once: true })
        if (signal?.aborted) abort()
      })
    }
    throw new Error('Fish Audio 请求失败')
  }
}

async function fishHttpError(response: Response, key: string): Promise<Error> {
  const snippet = (await response.text()).replaceAll(key, '[REDACTED]').slice(0, 500)
  return new Error(`Fish Audio 请求失败 (HTTP ${response.status})${snippet ? `: ${snippet}` : ''}`)
}
