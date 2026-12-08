import { createHash, randomUUID } from 'node:crypto'
import type { ReaderSettings, SynthesizeResult, TtsProvider, VoiceOption, WordTiming } from './types.ts'

const TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4'
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0'

export function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}

export function formatEdgeRate(speed: number): string {
  const percent = Math.round((speed - 1) * 100)
  return `${percent >= 0 ? '+' : ''}${percent}%`
}

export function generateSecMsGec(unixSec = Date.now() / 1000): string {
  const ticks = Math.floor((unixSec + 11644473600) / 300) * 300 * 1e7
  return createHash('sha256').update(`${ticks}${TOKEN}`).digest('hex').toUpperCase()
}

class ConnectionError extends Error {}

export class EdgeTtsProvider implements TtsProvider {
  readonly id = 'edge-tts' as const

  async listVoices(): Promise<VoiceOption[]> {
    return [
      ['zh-CN-XiaoxiaoNeural', 'Xiaoxiao', 'zh-CN'], ['zh-CN-YunxiNeural', 'Yunxi', 'zh-CN'],
      ['zh-CN-YunjianNeural', 'Yunjian', 'zh-CN'], ['zh-CN-XiaoyiNeural', 'Xiaoyi', 'zh-CN'],
      ['zh-TW-HsiaoChenNeural', 'HsiaoChen', 'zh-TW'], ['zh-HK-HiuMaanNeural', 'HiuMaan', 'zh-HK'],
      ['en-US-AriaNeural', 'Aria', 'en-US'], ['en-US-GuyNeural', 'Guy', 'en-US']
    ].map(([id, name, locale]) => ({ id, name, locale, provider: this.id }))
  }

  async synthesize(text: string, settings: ReaderSettings, overrides?: { voice?: string; model?: string; speed?: number }, signal?: AbortSignal): Promise<Omit<SynthesizeResult, 'cached'>> {
    for (let attempt = 0; ; attempt++) {
      try { return await this.request(text, overrides?.voice || settings.edgeVoice || 'zh-CN-XiaoxiaoNeural', overrides?.speed ?? settings.speed ?? 1, signal) }
      catch (error) { if (attempt >= 1 || !(error instanceof ConnectionError) || signal?.aborted) throw error }
    }
  }

  private request(text: string, voice: string, speed: number, signal?: AbortSignal): Promise<Omit<SynthesizeResult, 'cached'>> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) { reject(signal.reason ?? new DOMException('Aborted', 'AbortError')); return }
      const connectionId = randomUUID().replace(/-/g, '')
      const requestId = randomUUID().replace(/-/g, '')
      const url = `wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=${TOKEN}&Sec-MS-GEC=${generateSecMsGec()}&Sec-MS-GEC-Version=1-130.0.2849.68&ConnectionId=${connectionId}`
      // Node 24 supports the WebSocketInit headers extension, absent from older DOM types.
      const Socket = WebSocket as unknown as new (url: string, options: { headers: Record<string, string> }) => WebSocket
      let socket: WebSocket
      try { socket = new Socket(url, { headers: { 'User-Agent': USER_AGENT } }) }
      catch (error) { reject(new ConnectionError(`Edge TTS connection failed: ${String(error)}`)); return }
      socket.binaryType = 'arraybuffer'
      const audio: Buffer[] = []
      const timings: WordTiming[] = []
      let cursor = 0
      let settled = false
      const finish = (error?: Error): void => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        signal?.removeEventListener('abort', abort)
        try { socket.close() } catch { /* already closed */ }
        if (error) reject(error)
        else if (!audio.length) reject(new Error('Edge TTS returned no audio'))
        else resolve({ audioBase64: Buffer.concat(audio).toString('base64'), mimeType: 'audio/mpeg', timings, provider: this.id })
      }
      const abort = (): void => finish(signal?.reason instanceof Error ? signal.reason : new DOMException('Aborted', 'AbortError'))
      const timer = setTimeout(() => finish(new ConnectionError('Edge TTS connection timed out after 15 seconds')), 15000)
      signal?.addEventListener('abort', abort, { once: true })
      socket.onopen = () => {
        try {
          const timestamp = new Date().toUTCString()
          socket.send(`X-Timestamp:${timestamp}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n${JSON.stringify({ context: { synthesis: { audio: { metadataoptions: { sentenceBoundaryEnabled: false, wordBoundaryEnabled: true }, outputFormat: 'audio-24khz-48kbitrate-mono-mp3' } } } })}`)
          const ssml = `<speak version='1.0' xml:lang='en-US'><voice name='${escapeXml(voice)}'><prosody rate='${formatEdgeRate(speed)}'>${escapeXml(text)}</prosody></voice></speak>`
          socket.send(`X-RequestId:${requestId}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${timestamp}\r\nPath:ssml\r\n\r\n${ssml}`)
        } catch (error) { finish(new ConnectionError(`Edge TTS send failed: ${String(error)}`)) }
      }
      socket.onerror = () => finish(new ConnectionError('Edge TTS WebSocket connection error'))
      socket.onclose = () => finish(new ConnectionError('Edge TTS connection closed before synthesis completed'))
      socket.onmessage = event => {
        try {
          if (typeof event.data === 'string') {
            const separator = event.data.indexOf('\r\n\r\n')
            const headers = separator < 0 ? event.data : event.data.slice(0, separator)
            if (/^Path:turn\.end\s*$/im.test(headers)) { finish(); return }
            if (/^Path:audio\.metadata\s*$/im.test(headers) && separator >= 0) {
              const data = JSON.parse(event.data.slice(separator + 4)) as { Metadata?: Array<{ Type?: string; Data?: { Offset?: number; Duration?: number; text?: { Text?: string } } }> }
              for (const item of data.Metadata ?? []) {
                const d = item.Data
                if (item.Type !== 'WordBoundary' || !d || typeof d.Offset !== 'number' || typeof d.Duration !== 'number') continue
                const word = d.text?.Text ?? ''
                const timing: WordTiming = { text: word, start: d.Offset / 1e7, end: (d.Offset + d.Duration) / 1e7 }
                const index = word ? text.indexOf(word, cursor) : -1
                if (index >= 0) { timing.charStart = index; timing.charEnd = index + word.length; cursor = timing.charEnd }
                timings.push(timing)
              }
            }
          } else if (event.data instanceof ArrayBuffer) {
            const bytes = Buffer.from(event.data)
            if (bytes.length < 2) throw new Error('Invalid Edge TTS audio frame')
            const headerLength = bytes.readUInt16BE(0)
            if (headerLength + 2 > bytes.length) throw new Error('Invalid Edge TTS audio frame header')
            if (/^Path:audio\s*$/im.test(bytes.subarray(2, headerLength + 2).toString('utf8'))) {
              const chunk = bytes.subarray(headerLength + 2)
              if (chunk.length) audio.push(chunk)
            }
          }
        } catch (error) { finish(error instanceof Error ? error : new Error(String(error))) }
      }
    })
  }
}
