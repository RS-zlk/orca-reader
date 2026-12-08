import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FishAudioProvider, parseFishSseEvents } from '../src/tts/fish-audio.ts'
import { DEFAULT_SETTINGS } from '../src/tts/types.ts'

const settings = { ...DEFAULT_SETTINGS, fishApiKey: ' key ', fishBaseUrl: 'https://example.test/' }

test('requires a nonempty API key', async () => {
  const provider = new FishAudioProvider(() => { throw new Error('unexpected network call') })
  await assert.rejects(provider.synthesize('hi', { ...settings, fishApiKey: '  ' }), /请先在设置中填写 Fish Audio API Key/)
})

test('parses streamed UTF-8 chunks, audio, offsets and character positions', async () => {
  const events = [
    { audio_base64: Buffer.from('one').toString('base64'), alignment: { audio_duration: 0.8, segments: [{ text: '你好', start: 0, end: 0.5 }] } },
    { audio_base64: Buffer.from('two').toString('base64'), chunk_audio_offset_sec: 1, alignment: { audio_duration: 0.9, segments: [{ text: '世界', start: 0.2, end: 0.7 }] } }
  ]
  const raw = events.map(event => `data: ${JSON.stringify(event)}\n\n`).join('') + 'data: [DONE]\n\n'
  const bytes = new TextEncoder().encode(raw)
  const stream = new ReadableStream<Uint8Array>({ start(controller) { for (const byte of bytes) controller.enqueue(Uint8Array.of(byte)); controller.close() } })
  const provider = new FishAudioProvider(async () => new Response(stream))
  const result = await provider.synthesize('你好，世界', settings)
  assert.equal(Buffer.from(result.audioBase64, 'base64').toString(), 'onetwo')
  assert.deepEqual(result.timings, [
    { text: '你好', start: 0, end: 0.5, charStart: 0, charEnd: 2 },
    { text: '世界', start: 1.2, end: 1.7, charStart: 3, charEnd: 5 }
  ])
  assert.equal(result.durationSec, 1.9)
  assert.deepEqual(parseFishSseEvents(raw, '你好，世界').timings, result.timings)
})

test('falls back on 404 with the same request', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = []
  const provider = new FishAudioProvider(async (input, init) => {
    calls.push({ url: String(input), init })
    return calls.length === 1 ? new Response('unsupported', { status: 404 }) : new Response('mp3')
  })
  const result = await provider.synthesize('hello', settings, { voice: 'voice', speed: 5 })
  assert.deepEqual(calls.map(call => call.url), ['https://example.test/v1/tts/stream/with-timestamp', 'https://example.test/v1/tts'])
  assert.equal(calls[0].init?.body, calls[1].init?.body)
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), { text: 'hello', format: 'mp3', latency: 'balanced', reference_id: 'voice', prosody: { speed: 2 } })
  assert.equal((calls[0].init?.headers as Record<string, string>).Authorization, 'Bearer key')
  assert.equal(Buffer.from(result.audioBase64, 'base64').toString(), 'mp3')
  assert.deepEqual(result.timings, [])
})

test('reports HTTP 401 and response detail', async () => {
  const provider = new FishAudioProvider(async () => new Response('invalid token', { status: 401 }))
  await assert.rejects(provider.synthesize('hello', settings), /HTTP 401.*invalid token/)
})
