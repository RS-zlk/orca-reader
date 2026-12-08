import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { EdgeTtsProvider, escapeXml, formatEdgeRate, generateSecMsGec } from '../src/tts/edge-tts.ts'
import { OpenAiCompatProvider } from '../src/tts/openai-compat.ts'
import { createProviderRegistry, getProvider } from '../src/tts/index.ts'
import { DEFAULT_SETTINGS } from '../src/tts/types.ts'

test('Edge helpers escape XML, format rates, and calculate rounded GEC', () => {
  assert.equal(escapeXml(`<&>"'`), '&lt;&amp;&gt;&quot;&apos;')
  assert.deepEqual([1, 1.25, 0.8].map(formatEdgeRate), ['+0%', '+25%', '-20%'])
  const expected = createHash('sha256').update('1164447360000000006A5AA1D4EAFF4E9FB37E23D68491D6F4').digest('hex').toUpperCase()
  assert.equal(generateSecMsGec(0), expected)
  assert.equal(generateSecMsGec(299), expected)
  assert.notEqual(generateSecMsGec(300), expected)
})

test('OpenAI-compatible provider posts options and returns MP3', async () => {
  let receivedUrl = ''
  let received: RequestInit | undefined
  const mockFetch: typeof fetch = async (input, init) => { receivedUrl = String(input); received = init; return new Response(new Uint8Array([1, 2, 3])) }
  const provider = new OpenAiCompatProvider(mockFetch)
  const result = await provider.synthesize('hello', { ...DEFAULT_SETTINGS, openaiBaseUrl: 'http://localhost/v1/', openaiApiKey: ' key ' }, { voice: 'nova', model: 'test', speed: 1.25 })
  assert.equal(receivedUrl, 'http://localhost/v1/audio/speech')
  assert.equal(received?.method, 'POST')
  assert.equal((received?.headers as Record<string, string>).Authorization, 'Bearer key')
  assert.deepEqual(JSON.parse(String(received?.body)), { model: 'test', input: 'hello', voice: 'nova', speed: 1.25, response_format: 'mp3' })
  assert.deepEqual(result, { audioBase64: 'AQID', mimeType: 'audio/mpeg', timings: [], provider: 'openai-compat' })
  await provider.synthesize('hello', { ...DEFAULT_SETTINGS, openaiApiKey: '  ' })
  assert.equal((received?.headers as Record<string, string>).Authorization, undefined)
})

test('OpenAI-compatible provider reports HTTP failure', async () => {
  const provider = new OpenAiCompatProvider(async () => new Response('unavailable', { status: 503 }))
  await assert.rejects(provider.synthesize('hello', DEFAULT_SETTINGS), /503.*unavailable/)
})

test('Edge voices and provider registry expose all providers', async () => {
  const voices = await new EdgeTtsProvider().listVoices()
  assert.equal(voices.length, 8)
  assert.ok(voices.some(voice => voice.id === 'zh-CN-XiaoxiaoNeural'))
  assert.ok(voices.some(voice => voice.id === 'en-US-GuyNeural'))
  const registry = createProviderRegistry()
  assert.deepEqual([...registry.keys()], ['fish-audio', 'edge-tts', 'openai-compat', 'macos-say'])
  assert.equal(getProvider(registry, 'edge-tts').id, 'edge-tts')
})

test('Edge provider decodes binary audio and sequential word timings, retrying a connection error', async () => {
  const original = globalThis.WebSocket
  let attempts = 0
  const sends: string[] = []
  let options: unknown
  class MockSocket {
    binaryType = ''
    onopen: (() => void) | null = null
    onerror: (() => void) | null = null
    onclose: (() => void) | null = null
    onmessage: ((event: { data: unknown }) => void) | null = null
    constructor(_url: string, opts: unknown) {
      options = opts
      const current = ++attempts
      queueMicrotask(() => {
        if (current === 1) { this.onerror?.(); return }
        this.onopen?.()
        this.onmessage?.({ data: 'Path:audio.metadata\r\n\r\n' + JSON.stringify({ Metadata: [{ Type: 'WordBoundary', Data: { Offset: 10000000, Duration: 5000000, text: { Text: 'hi' } } }, { Type: 'WordBoundary', Data: { Offset: 20000000, Duration: 5000000, text: { Text: 'hi' } } }] }) })
        const header = Buffer.from('Path:audio\r\n')
        const frame = Buffer.alloc(2 + header.length + 3)
        frame.writeUInt16BE(header.length); header.copy(frame, 2); Buffer.from([1, 2, 3]).copy(frame, 2 + header.length)
        this.onmessage?.({ data: frame.buffer.slice(frame.byteOffset, frame.byteOffset + frame.byteLength) })
        this.onmessage?.({ data: 'Path:turn.end\r\n\r\n' })
      })
    }
    send(value: string): void { sends.push(value) }
    close(): void {}
  }
  globalThis.WebSocket = MockSocket as unknown as typeof WebSocket
  try {
    const result = await new EdgeTtsProvider().synthesize('hi & hi', DEFAULT_SETTINGS, { speed: 1.25 })
    assert.equal(attempts, 2)
    assert.match(JSON.stringify(options), /User-Agent/)
    assert.match(sends[0], /wordBoundaryEnabled/)
    assert.match(sends[1], /hi &amp; hi/)
    assert.match(sends[1], /\+25%/)
    assert.equal(result.audioBase64, 'AQID')
    assert.deepEqual(result.timings, [{ text: 'hi', start: 1, end: 1.5, charStart: 0, charEnd: 2 }, { text: 'hi', start: 2, end: 2.5, charStart: 5, charEnd: 7 }])
  } finally { globalThis.WebSocket = original }
})
