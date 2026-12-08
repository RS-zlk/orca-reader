import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { OrcaWorkerApi, PanelRequestContext } from 'orca/worker'
import activate from '../src/worker.ts'
import { FishAudioProvider } from '../src/tts/fish-audio.ts'
import { AudioCache, type CachedAudioEntry } from '../src/cache/audio-cache.ts'
import type { ReaderSettings, SynthesizeResult } from '../src/tts/types.ts'

const result = { audioBase64: 'AA==', mimeType: 'audio/mpeg', timings: [], provider: 'fish-audio' as const }
const flush = () => new Promise<void>(resolve => setImmediate(resolve))
function deferred<T>() { let resolve!: (v:T)=>void; let reject!: (e:Error)=>void; const promise = new Promise<T>((a,b)=>{resolve=a;reject=b}); return {promise,resolve,reject} }
type Handler = (input: { text: string; skipCache?: boolean }, context: PanelRequestContext) => Promise<SynthesizeResult>
async function harness(t: import('node:test').TestContext) {
  const cached = new Map<string, CachedAudioEntry>()
  const pending: Array<{ signal?: AbortSignal; deferred: ReturnType<typeof deferred<typeof result>> }> = []
  t.mock.method(AudioCache.prototype, 'get', async (key: string) => cached.get(key) ?? null)
  t.mock.method(AudioCache.prototype, 'set', async (key: string, value: CachedAudioEntry) => { cached.set(key, value) })
  t.mock.method(FishAudioProvider.prototype, 'synthesize', async (_text: string, _settings: ReaderSettings, _overrides?: { voice?: string; model?: string; speed?: number }, signal?: AbortSignal) => {
    const d = deferred<typeof result>(); pending.push({signal,deferred:d}); return d.promise
  })
  let handler!: Handler
  const host = {
    settings: { get: async () => ({ provider:'fish-audio', fishApiKey:'fake-only-key', fishBaseUrl:'https://example.test' }), onDidChange() {} },
    panels: { handle(name: string, fn: Handler) { if(name==='tts.synthesize') handler=fn }, post() {} },
    host: { has: () => false }, events: { on() {} }, commands: { register() {} }, log() {}
  }
  await activate(host as unknown as OrcaWorkerApi)
  const invoke = (text: string, signal: AbortSignal, skipCache = false) => handler({ text, skipCache }, {signal, panel:{id:'fake',surface:'panel',contributionId:'test'}})
  return { invoke, pending, cached }
}

test('actual worker handler shares same cache key and cancels waiters independently', async t => {
  const h=await harness(t); const a=new AbortController(); const b=new AbortController()
  const one=h.invoke('handler share',a.signal); const two=h.invoke('handler share',b.signal); await flush()
  assert.equal(h.pending.length,1); a.abort(); await assert.rejects(one,{name:'AbortError'}); assert.equal(h.pending[0]!.signal!.aborted,false)
  h.pending[0]!.deferred.resolve(result); assert.equal((await two).cached,false); await flush()
  assert.equal((await h.invoke('handler share',new AbortController().signal)).cached,true); assert.equal(h.pending.length,1)
})

test('worker aborts upstream only after every waiter cancels and fences stale completion', async t => {
  const h=await harness(t); const a=new AbortController(); const b=new AbortController()
  const one=h.invoke('handler race',a.signal); const two=h.invoke('handler race',b.signal); await flush()
  a.abort(); await assert.rejects(one,{name:'AbortError'}); assert.equal(h.pending[0]!.signal!.aborted,false)
  b.abort(); await assert.rejects(two,{name:'AbortError'}); assert.equal(h.pending[0]!.signal!.aborted,true)
  const fresh=h.invoke('handler race',new AbortController().signal); await flush(); assert.equal(h.pending.length,2)
  h.pending[0]!.deferred.resolve(result); await flush(); assert.equal(h.cached.size,0)
  const join=h.invoke('handler race',new AbortController().signal); await flush(); assert.equal(h.pending.length,2)
  h.pending[1]!.deferred.resolve(result); await Promise.all([fresh,join]); await flush(); assert.equal(h.cached.size,1)
})

test('worker handles pre-abort, cancellation before work starts, failure cleanup and skipCache', async t => {
  const h=await harness(t); const aborted=new AbortController(); aborted.abort()
  await assert.rejects(h.invoke('already aborted',aborted.signal),{name:'AbortError'})
  const now=new AbortController(); const other=new AbortController(); const early=h.invoke('early abort',now.signal); const earlyTwo=h.invoke('early abort',other.signal); now.abort(); other.abort(); await assert.rejects(early,{name:'AbortError'}); await assert.rejects(earlyTwo,{name:'AbortError'}); await flush(); assert.equal(h.pending.length,0)
  const failed=h.invoke('failure',new AbortController().signal); await flush(); h.pending[0]!.deferred.reject(Error('fake failure')); await assert.rejects(failed,/fake failure/); assert.equal(h.cached.size,0)
  const retry=h.invoke('failure',new AbortController().signal,true); await flush(); assert.equal(h.pending.length,2); h.pending[1]!.deferred.resolve(result); await retry; await flush(); assert.equal(h.cached.size,0)
  const after=h.invoke('failure',new AbortController().signal); await flush(); assert.equal(h.pending.length,3); h.pending[2]!.deferred.resolve(result); await after; await flush(); assert.equal(h.cached.size,1)
})
