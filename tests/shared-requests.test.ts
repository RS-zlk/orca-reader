import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SharedRequests } from '../src/tts/shared-requests.ts'

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r }); return { promise, resolve } }

test('shares a request while each waiter cancels independently', async () => {
  const requests = new SharedRequests<number>(); const pending = deferred<number>(); let calls = 0; let upstream!: AbortSignal
  const work = (signal: AbortSignal) => { calls++; upstream = signal; return pending.promise }
  const one = new AbortController(); const two = new AbortController()
  const first = requests.run('same', one.signal, work); const second = requests.run('same', two.signal, work)
  await Promise.resolve(); one.abort()
  await assert.rejects(first, { name: 'AbortError' }); assert.equal(upstream.aborted, false)
  pending.resolve(42); assert.equal(await second, 42); two.abort(); assert.equal(calls, 1)
})

test('all cancellations abort upstream and old completion cannot remove replacement', async () => {
  const requests = new SharedRequests<number>(); const old = deferred<number>(); const next = deferred<number>(); let calls = 0; let upstream!: AbortSignal
  const controller = new AbortController()
  const first = requests.run('same', controller.signal, signal => { upstream = signal; return old.promise })
  await Promise.resolve(); controller.abort(); await assert.rejects(first, { name: 'AbortError' }); assert.equal(upstream.aborted, true)
  const work = () => { calls++; return next.promise }
  const second = requests.run('same', undefined, work); await Promise.resolve(); old.resolve(0); await new Promise(resolve => setImmediate(resolve))
  const third = requests.run('same', undefined, work); next.resolve(7)
  assert.equal(await second, 7); assert.equal(await third, 7); assert.equal(calls, 1)
})
