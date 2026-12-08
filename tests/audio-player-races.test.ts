import { test } from 'node:test'
import assert from 'node:assert/strict'
import { OrcaAudioPlayer } from '../shared/audio-player.ts'

function deferred<T>() { let resolve!: (value:T)=>void; let reject!: (error: Error)=>void; const promise = new Promise<T>((r,j)=>{resolve=r; reject=j}); return {promise, resolve, reject} }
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

test('changing a generated future sentence cancels stale prefetch without interrupting or issuing a new request', async () => {
  Object.assign(globalThis, { Audio: FakeAudio, requestAnimationFrame: () => 1, cancelAnimationFrame: () => {} })
  FakeAudio.instances = []
  const calls: Array<{text:string; signal?:AbortSignal; pending:ReturnType<typeof deferred<typeof result>>}> = []
  const player = new OrcaAudioPlayer((text, _overrides, signal) => {
    const pending = deferred<typeof result>(); calls.push({text, signal, pending}); return pending.promise
  })
  player.load([{id:0,text:'Playing'}, {id:1,text:'（此处省略一段代码）'}, {id:2,text:'（此处省略一段代码）'}])
  const current = player.play()
  assert.deepEqual(calls.map(call => call.text), ['Playing','（此处省略一段代码）','（此处省略一段代码）'])
  player.updateSentenceText(1, '(Code block omitted)')
  assert.equal(calls[1]!.signal!.aborted, true)
  assert.equal(calls[2]!.signal!.aborted, false)
  player.updateSentenceText(1, '（此处省略一段代码）')
  player.updateSentenceText(1, '(Code block omitted)')
  assert.equal(calls.length, 3)
  assert.equal(player.getState().currentIndex, 0)
  calls[1]!.pending.resolve(result)
  calls[0]!.pending.resolve(result)
  await flush()
  const audio = FakeAudio.instances[0]!
  audio.metadata(); await flush(); audio.pendingPlay.resolve(); await current
  assert.equal(player.getState().status, 'playing')
  assert.equal(calls.length, 3)
  const next = player.jumpTo(1, true)
  await flush()
  assert.equal(calls[3]!.text, '(Code block omitted)')
  calls[3]!.pending.resolve(result); await flush()
  const nextAudio = FakeAudio.instances[1]!
  nextAudio.metadata(); await flush(); nextAudio.pendingPlay.resolve(); await next
  assert.equal(player.getState().currentIndex, 1)
  player.dispose()
})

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

test('starts bounded prefetch during current synthesis and cancels on stop', async () => {
  const calls: Array<{ text: string; signal?: AbortSignal; pending: ReturnType<typeof deferred<typeof result>> }> = []
  const player = new OrcaAudioPlayer((text, _overrides, signal) => {
    const pending = deferred<typeof result>(); calls.push({ text, signal, pending }); return pending.promise
  })
  player.load(Array.from({ length: 5 }, (_, id) => ({ id, text: String(id) })))
  assert.equal(calls.length, 0)
  const playing = player.play(); assert.deepEqual(calls.map(x => x.text), ['0', '1', '2'])
  calls[1]!.pending.resolve(result); await flush()
  assert.deepEqual(calls.map(x => x.text), ['0', '1', '2', '3'])
  player.stop(); assert.equal(calls[0]!.signal?.aborted, true); assert.equal(calls[2]!.signal?.aborted, true); assert.equal(calls[3]!.signal?.aborted, true)
  for (const call of calls) call.pending.resolve(result)
  await playing; player.dispose()
})

test('jump keeps promoted prefetch and waits for cancelled requests to actually settle', async () => {
  Object.assign(globalThis, { Audio: FakeAudio, requestAnimationFrame: () => 1, cancelAnimationFrame: () => {} })
  FakeAudio.instances = []
  const calls: Array<{ text: string; signal?: AbortSignal; pending: ReturnType<typeof deferred<typeof result>> }> = []
  const player = new OrcaAudioPlayer((text, _overrides, signal) => {
    const pending = deferred<typeof result>(); calls.push({ text, signal, pending }); return pending.promise
  })
  player.load(Array.from({ length: 7 }, (_, id) => ({ id, text: String(id) })))
  const first = player.play(); const jump = player.jumpTo(2)
  assert.deepEqual(calls.map(call => call.text), ['0', '1', '2'])
  assert.equal(calls[0]!.signal?.aborted, true); assert.equal(calls[1]!.signal?.aborted, true); assert.equal(calls[2]!.signal?.aborted, false)
  calls[0]!.pending.resolve(result); await flush()
  assert.equal(calls.filter(call => call.text === '2').length, 1)
  assert.equal(calls.length, 4)
  player.dispose(); calls.forEach(call => call.pending.resolve(result)); await Promise.all([first, jump])
})

test('pause and setting change abort requests and resume with a fresh provider', async () => {
  const calls: Array<{ provider?: string; signal?: AbortSignal; pending: ReturnType<typeof deferred<typeof result>> }> = []
  const player = new OrcaAudioPlayer((_text, overrides, signal) => {
    const pending = deferred<typeof result>(); calls.push({ provider: overrides?.provider, signal, pending }); return pending.promise
  })
  player.load([{ id: 0, text: '0' }, { id: 1, text: '1' }])
  player.setProviderOverrides({ provider: 'fish-audio' }); const first = player.play(); player.pause()
  assert.ok(calls.every(call => call.signal?.aborted))
  player.setProviderOverrides({ provider: 'macos-say' }); const second = player.resume()
  assert.equal(calls[2]?.provider, 'macos-say')
  player.stop(); calls.forEach(call => call.pending.resolve(result)); await Promise.all([first, second]); player.dispose()
})

for (const operation of ['load','dispose','provider','voice','model'] as const) test(`${operation} aborts in-flight work and late results cannot play`, async () => {
  Object.assign(globalThis, { Audio: FakeAudio, requestAnimationFrame: () => 1, cancelAnimationFrame: () => {} }); FakeAudio.instances=[]
  const calls: Array<{signal?:AbortSignal; pending:ReturnType<typeof deferred<typeof result>>}> = []
  const player=new OrcaAudioPlayer((_text,_overrides,signal)=>{const pending=deferred<typeof result>();calls.push({signal,pending});return pending.promise})
  player.load([{id:0,text:'old'},{id:1,text:'next'}]); const play=player.play(); assert.equal(calls.length,2)
  if(operation==='load') player.load([{id:0,text:'new'}])
  else if(operation==='dispose') player.dispose()
  else player.setProviderOverrides(operation==='provider'?{provider:'fish-audio'}:operation==='voice'?{voice:'another'}:{model:'another'})
  assert.ok(calls.slice(0,2).every(call=>call.signal?.aborted))
  calls.slice(0,2).forEach(call=>call.pending.resolve(result)); await flush()
  if(operation==='provider'||operation==='voice'||operation==='model') { player.stop(); calls.slice(2).forEach(call=>call.pending.resolve(result)) }
  await play; assert.equal(FakeAudio.instances.length,0); player.dispose()
})

test('rejected aborted speculative synthesis does not report errors or resume', async () => {
  Object.assign(globalThis, { Audio: FakeAudio, requestAnimationFrame: () => 1, cancelAnimationFrame: () => {} }); FakeAudio.instances=[]
  const errors:string[]=[];const calls: Array<{signal?:AbortSignal; pending:ReturnType<typeof deferred<typeof result>>}> = []
  const player=new OrcaAudioPlayer((_text,_overrides,signal)=>{const pending=deferred<typeof result>();calls.push({signal,pending});return pending.promise},{onStateChange:state=>{if(state.error)errors.push(state.error)}})
  player.load([{id:0,text:'a'},{id:1,text:'b'}]);const play=player.play();player.pause()
  calls.forEach(call=>call.pending.reject(new DOMException('aborted','AbortError')));await play;await flush()
  assert.deepEqual(errors,[]);assert.equal(player.getState().status,'paused');assert.equal(FakeAudio.instances.length,0);player.dispose()
})

test('reloading ignores abort-resistant old audio and never exceeds three live syntheses', async () => {
  Object.assign(globalThis,{Audio:FakeAudio,requestAnimationFrame:()=>1,cancelAnimationFrame:()=>{}}); FakeAudio.instances=[]
  const calls:Array<{text:string;signal?:AbortSignal;pending:ReturnType<typeof deferred<typeof result>>}>=[]
  let live=0;let peak=0
  const player=new OrcaAudioPlayer((text,_overrides,signal)=>{
    const pending=deferred<typeof result>(); calls.push({text,signal,pending}); live++; peak=Math.max(peak,live)
    return pending.promise.finally(()=>{live--})
  })
  player.load([{id:0,text:'old-0'},{id:1,text:'old-1'},{id:2,text:'old-2'}]); const old=player.play()
  player.load([{id:0,text:'new-0'},{id:1,text:'new-1'},{id:2,text:'new-2'}]);const current=player.play()
  assert.equal(calls.length,3);assert.ok(calls.every(call=>call.signal?.aborted));assert.equal(peak,3)
  calls[0]!.pending.resolve(result); await flush(); assert.equal(calls[3]!.text,'new-0');assert.equal(peak,3)
  calls[1]!.pending.resolve(result); calls[2]!.pending.resolve(result); await flush()
  assert.equal(FakeAudio.instances.length,0); assert.equal(peak,3)
  calls.find(call=>call.text==='new-0')!.pending.resolve(result); await flush()
  const audio=FakeAudio.instances[0]!;audio.metadata();await flush();audio.pendingPlay.resolve();await current
  assert.equal(player.getState().status,'playing'); assert.equal(player.getState().currentIndex,0)
  player.stop(); calls.forEach(call=>call.pending.resolve(result));await old;player.dispose()
})
