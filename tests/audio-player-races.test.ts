import { test } from 'node:test'
import assert from 'node:assert/strict'
import { OrcaAudioPlayer } from '../shared/audio-player.ts'

function deferred<T>() { let resolve!: (value:T)=>void; const promise = new Promise<T>(r=>{resolve=r}); return {promise, resolve} }
const flush = () => new Promise<void>(resolve => setImmediate(resolve))
const result = { audioBase64: 'AA==', mimeType: 'audio/mpeg', timings: [], durationSec: 3, provider: 'macos-say' as const, cached: false }
class FakeAudio {
  static instances: FakeAudio[] = []
  listeners = new Map<string, () => void>()
  readyState = 0; duration = 3; currentTime = 0; src = ''; playbackRate = 1; defaultPlaybackRate = 1; preservesPitch = false
  onended: (()=>void)|null = null; ontimeupdate: (()=>void)|null = null
  pendingPlay = deferred<void>(); pauseCount = 0
  constructor() { FakeAudio.instances.push(this) }
  addEventListener(name:string, fn:()=>void) { this.listeners.set(name,fn) }
  removeEventListener(name:string) { this.listeners.delete(name) }
  load() {}
  metadata() { this.readyState=1; this.listeners.get('loadedmetadata')?.() }
  play() { return this.pendingPlay.promise }
  pause() { this.pauseCount++ }
  removeAttribute() { this.src='' }
}

test('late synth and metadata after pause cannot start playback', async () => {
  Object.assign(globalThis, { Audio: FakeAudio, requestAnimationFrame: () => 1, cancelAnimationFrame: () => {} })
  FakeAudio.instances=[]
  const pending = deferred<typeof result>()
  const player = new OrcaAudioPlayer(() => pending.promise)
  player.load([{id:0,text:'第一句。'}])
  const playing = player.play()
  player.pause()
  pending.resolve(result)
  await playing
  assert.equal(FakeAudio.instances.length, 0)
  assert.equal(player.getState().status, 'paused')
  const resume = player.resume()
  await flush()
  const audio=FakeAudio.instances[0]!
  player.pause()
  audio.metadata()
  await resume
  assert.equal(player.getState().status, 'paused')
  assert.equal(audio.src, '')
  player.dispose()
})

test('old play completion cannot affect a later active audio object', async () => {
  Object.assign(globalThis, { Audio: FakeAudio, requestAnimationFrame: () => 1, cancelAnimationFrame: () => {} })
  FakeAudio.instances=[]
  const player = new OrcaAudioPlayer(async () => result)
  player.load([{id:0,text:'第一句。'}, {id:1,text:'第二句。'}])
  const first = player.play()
  await flush()
  const old=FakeAudio.instances[0]!
  old.metadata(); await flush()
  player.pause()
  const second=player.jumpTo(1, true)
  await flush()
  const current=FakeAudio.instances[1]!
  current.metadata(); await flush()
  current.pendingPlay.resolve(); await second
  const pauses=current.pauseCount
  old.pendingPlay.resolve(); await first
  assert.equal(player.getState().status, 'playing')
  assert.equal(player.getState().currentIndex, 1)
  assert.equal(current.pauseCount, pauses)
  player.dispose()
})

test('late synthesis for an earlier paragraph does not replace a newer one', async () => {
  Object.assign(globalThis, { Audio: FakeAudio, requestAnimationFrame: () => 1, cancelAnimationFrame: () => {} })
  FakeAudio.instances=[]
  const old=deferred<typeof result>()
  const player = new OrcaAudioPlayer(text => text === '旧' ? old.promise : Promise.resolve(result))
  player.load([{id:0,text:'旧'}, {id:1,text:'新'}])
  const first=player.play()
  const second=player.jumpTo(1,true)
  await flush()
  const current=FakeAudio.instances[0]!
  current.metadata(); await flush(); current.pendingPlay.resolve(); await second
  old.resolve(result); await first
  assert.equal(FakeAudio.instances.length, 1)
  assert.equal(player.getState().currentIndex, 1)
  assert.equal(player.getState().status, 'playing')
  player.dispose()
})

test('sentence playback advances at the last timing plus the silence margin', async () => {
  Object.assign(globalThis, { Audio: FakeAudio, requestAnimationFrame: () => 1, cancelAnimationFrame: () => {} })
  FakeAudio.instances = []
  const starts: number[] = []
  const timed = { ...result, timings: [{ text: '第一句', start: 0, end: 1, charStart: 0, charEnd: 3 }] }
  const player = new OrcaAudioPlayer(async () => timed, { onSentenceStart: index => starts.push(index) })
  player.load([{ id: 0, text: '第一句。' }, { id: 1, text: '第二句。' }])
  const playing = player.play()
  await flush()
  const first = FakeAudio.instances[0]!
  first.metadata(); await flush(); first.pendingPlay.resolve(); await playing
  assert.deepEqual(starts, [0])
  first.currentTime = 1.17; first.ontimeupdate?.()
  assert.equal(player.getState().currentIndex, 0)
  first.currentTime = 1.18; first.ontimeupdate?.()
  await flush()
  assert.equal(player.getState().currentIndex, 1)
  const second = FakeAudio.instances[1]!
  second.metadata(); await flush(); second.pendingPlay.resolve(); await flush()
  assert.deepEqual(starts, [0, 1])
  player.dispose()
})
