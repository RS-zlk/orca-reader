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
  const result = parseFishSseEvents(raw, '你好，世界')
  assert.equal(Buffer.from(result.audioBase64, 'base64').toString(), 'onetwo')
  assert.deepEqual(result.timings, [
    { text: '你好', start: 0, end: 0.5, charStart: 0, charEnd: 2 },
    { text: '世界', start: 1.2, end: 1.7, charStart: 3, charEnd: 5 }
  ])
  assert.equal(result.durationSec, 1.9)
})

test('requests direct mp3 endpoint with the expected body', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = []
  const provider = new FishAudioProvider(async (input, init) => {
    calls.push({ url: String(input), init })
    return new Response('mp3')
  })
  const result = await provider.synthesize('hello', settings, { voice: 'voice', speed: 5 })
  assert.deepEqual(calls.map(call => call.url), ['https://example.test/v1/tts'])
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), { text: 'hello', format: 'mp3', latency: 'balanced', reference_id: 'voice', prosody: { speed: 2 } })
  assert.equal((calls[0].init?.headers as Record<string, string>).Authorization, 'Bearer key')
  assert.equal(Buffer.from(result.audioBase64, 'base64').toString(), 'mp3')
  assert.deepEqual(result.timings, [])
})

test('reports HTTP 401 and response detail', async () => {
  const provider = new FishAudioProvider(async () => new Response('invalid token', { status: 401 }))
  await assert.rejects(provider.synthesize('hello', settings), /HTTP 401.*invalid token/)
})

test('retries 429 and 5xx once, but never 401 or 422', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const status of [429, 503, 401, 422]) {
    let calls = 0
    const provider = new FishAudioProvider(async () => { calls++; return new Response('failure', { status }) })
    const promise = provider.synthesize('hello', settings)
    const rejected = assert.rejects(promise, new RegExp(`HTTP ${status}`))
    await new Promise(resolve => setImmediate(resolve)); t.mock.timers.tick(150); await new Promise(resolve => setImmediate(resolve))
    await rejected
    assert.equal(calls, status === 429 || status === 503 ? 2 : 1)
  }
})

test('aborts on timeout and aborts during retry backoff', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let calls = 0
  const provider = new FishAudioProvider(async (_input, init) => {
    calls++
    return new Promise<Response>((_resolve, reject) => init!.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true }))
  })
  const controller = new AbortController(); const promise = provider.synthesize('hello', settings, undefined, controller.signal)
  const rejected = assert.rejects(promise, { name: 'AbortError' })
  t.mock.timers.tick(15000); await new Promise(resolve => setImmediate(resolve)); controller.abort(); await rejected
  assert.equal(calls, 1)
})

test('never exposes a fake secret in response and network errors', async () => {
  const fake = 'fake-private-key-123'
  for (const provider of [
    new FishAudioProvider(async () => new Response(`invalid ${fake}`, { status: 401 })),
    new FishAudioProvider(async () => { throw new Error(`failed ${fake}`) })
  ]) {
    await assert.rejects(provider.synthesize('hello', { ...settings, fishApiKey: fake }), error => {
      assert.equal(String(error).includes(fake), false); return true
    })
  }
})

test('all permanent client errors fail immediately', async () => {
  for (const status of [400, 401, 402, 403, 404, 422]) {
    let calls = 0
    const provider = new FishAudioProvider(async () => { calls++; return new Response('bad', { status }) })
    await assert.rejects(provider.synthesize('hello', settings), new RegExp(`HTTP ${status}`))
    assert.equal(calls, 1)
  }
})

test('network failure and a 15-second timeout each retry once', async t => {
  t.mock.timers.enable({apis:['setTimeout']})
  for (const mode of ['network', 'timeout'] as const) {
    let calls = 0
    const provider = new FishAudioProvider(async (_input, init) => {
      calls++
      if (calls === 2) return new Response('success')
      if (mode === 'network') throw new TypeError('network unavailable')
      return new Promise<Response>((_resolve, reject) => init!.signal!.addEventListener('abort', () => reject(new DOMException('timeout','AbortError')), {once:true}))
    })
    const promise = provider.synthesize('hello', settings)
    if (mode === 'timeout') { t.mock.timers.tick(14999); assert.equal(calls,1); t.mock.timers.tick(1) }
    await new Promise(resolve => setImmediate(resolve)); t.mock.timers.tick(150); await new Promise(resolve => setImmediate(resolve))
    assert.equal(Buffer.from((await promise).audioBase64,'base64').toString(),'success'); assert.equal(calls,2)
  }
})

test('external abort cancels an active request immediately without retry', async () => {
  let calls=0; let upstream: AbortSignal | undefined
  const provider = new FishAudioProvider(async (_input, init) => {
    calls++; upstream=init!.signal!
    return new Promise<Response>((_resolve,reject) => upstream!.addEventListener('abort', () => reject(new DOMException('aborted','AbortError')), {once:true}))
  })
  const controller=new AbortController(); const promise=provider.synthesize('hello',settings,undefined,controller.signal)
  controller.abort(); assert.equal(upstream!.aborted,true); await assert.rejects(promise,{name:'AbortError'}); assert.equal(calls,1)
})
