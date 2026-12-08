import type { ReaderSettings, SynthesizeResult, TtsProvider } from './types.ts'

export class OpenAiCompatProvider implements TtsProvider {
  readonly id = 'openai-compat' as const
  private readonly fetchFn: typeof fetch
  constructor(fetchFn: typeof fetch = fetch) { this.fetchFn = fetchFn }

  async synthesize(text: string, settings: ReaderSettings, overrides?: { voice?: string; model?: string; speed?: number }, signal?: AbortSignal): Promise<Omit<SynthesizeResult, 'cached'>> {
    const key = settings.openaiApiKey.trim()
    const response = await this.fetchFn(`${settings.openaiBaseUrl.replace(/\/+$/, '')}/audio/speech`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
      body: JSON.stringify({ model: overrides?.model || settings.openaiModel, input: text, voice: overrides?.voice || settings.openaiVoice, speed: overrides?.speed ?? settings.speed, response_format: 'mp3' }),
      signal: AbortSignal.any(signal ? [signal, AbortSignal.timeout(25000)] : [AbortSignal.timeout(25000)])
    })
    if (!response.ok) {
      const text = await response.text()
      const snippet = (key ? text.replaceAll(key, '[REDACTED]') : text).slice(0, 500)
      throw new Error(`OpenAI-compatible TTS failed (HTTP ${response.status}): ${snippet}`)
    }
    return { audioBase64: Buffer.from(await response.arrayBuffer()).toString('base64'), mimeType: 'audio/mpeg', timings: [], provider: this.id }
  }
}
