import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'

import { AudioCache, buildCacheKey, type CacheKeyInput, type CachedAudioEntry } from '../src/cache/audio-cache.ts'

const tempRoot = await mkdtemp(path.join(tmpdir(), 'orca-audio-cache-tests-'))

after(async () => {
  await rm(tempRoot, { recursive: true, force: true })
})

function makeDir(): Promise<string> {
  return mkdtemp(path.join(tempRoot, 'case-'))
}

const KEY_A = 'a'.repeat(64)
const KEY_B = 'b'.repeat(64)
const KEY_C = 'c'.repeat(64)

function makeEntry(text: string): CachedAudioEntry {
  return {
    audioBase64: Buffer.from(text).toString('base64'),
    mimeType: 'audio/mpeg',
    durationSec: 1.25,
    timings: [{ text, start: 0, end: 1.25, charStart: 0, charEnd: text.length }],
    provider: 'fish-audio'
  }
}

test('buildCacheKey is a deterministic, normalized SHA-256 digest', () => {
  const input: CacheKeyInput = {
    provider: 'fish-audio',
    model: 's3-pro',
    voice: 'speech-1.5',
    speed: 1.234,
    text: '  你好，世界  '
  }
  const key = buildCacheKey(input)

  assert.match(key, /^[0-9a-f]{64}$/)
  assert.equal(key, buildCacheKey({ ...input }))
  assert.equal(key, buildCacheKey({ ...input, text: '你好，世界' }))
  assert.equal(key, buildCacheKey({ ...input, speed: 1.23 }))
  assert.notEqual(key, buildCacheKey({ ...input, text: '你好，世界!' }))
  assert.notEqual(key, buildCacheKey({ ...input, speed: 1.24 }))
  assert.notEqual(key, buildCacheKey({ ...input, provider: 'edge-tts' }))
  assert.notEqual(key, buildCacheKey({ ...input, model: 's2-pro' }))
  assert.notEqual(key, buildCacheKey({ ...input, voice: 'other' }))
})

test('set/get round-trips a cached entry', async () => {
  const cache = new AudioCache({ dir: await makeDir() })
  const input: CacheKeyInput = {
    provider: 'fish-audio',
    model: 's3-pro',
    voice: 'speech-1.5',
    speed: 1,
    text: '你好'
  }
  const key = buildCacheKey(input)
  const entry = makeEntry('alpha')

  assert.equal(await cache.get(key), null)
  await cache.set(key, entry)
  assert.deepEqual(await cache.get(key), entry)
})

test('get returns null for missing and corrupted entries', async () => {
  const dir = await makeDir()
  const cache = new AudioCache({ dir })

  assert.equal(await cache.get(KEY_A), null)

  await writeFile(path.join(dir, `${KEY_B}.json`), '{ not valid json', 'utf8')
  assert.equal(await cache.get(KEY_B), null)

  await writeFile(path.join(dir, `${KEY_C}.json`), JSON.stringify({ hello: 'world' }), 'utf8')
  assert.equal(await cache.get(KEY_C), null)
})

test('get refreshes mtime so a cache hit stays fresh for LRU', async () => {
  const dir = await makeDir()
  const cache = new AudioCache({ dir, maxBytes: 1024 * 1024 })
  await cache.set(KEY_A, makeEntry('alpha'))

  const file = path.join(dir, `${KEY_A}.json`)
  const old = new Date(Date.now() - 120_000)
  await utimes(file, old, old)
  const before = (await stat(file)).mtimeMs

  assert.ok(await cache.get(KEY_A))
  const after = (await stat(file)).mtimeMs
  assert.ok(after > before, `expected mtime to advance (${before} -> ${after})`)
})

test('setMaxBytes prunes the oldest entries until within budget', async () => {
  const dir = await makeDir()
  const cache = new AudioCache({ dir, maxBytes: 1024 * 1024 })
  await cache.set(KEY_A, makeEntry('alpha'))
  await cache.set(KEY_B, makeEntry('bravo'))

  const fileA = path.join(dir, `${KEY_A}.json`)
  const sizeA = (await stat(fileA)).size
  const sizeB = (await stat(path.join(dir, `${KEY_B}.json`))).size
  const old = new Date(Date.now() - 60_000)
  await utimes(fileA, old, old)

  const budget = Math.max(sizeA, sizeB) + 1
  await cache.setMaxBytes(budget)

  assert.equal(await cache.get(KEY_A), null)
  assert.ok(await cache.get(KEY_B))
  const result = await cache.stats()
  assert.equal(result.entries, 1)
  assert.ok(result.totalBytes <= result.maxBytes)
  assert.equal(result.maxBytes, budget)
})

test('set triggers LRU eviction when the cache exceeds maxBytes', async () => {
  const dir = await makeDir()
  const cache = new AudioCache({ dir, maxBytes: 1024 * 1024 })
  await cache.set(KEY_A, makeEntry('alpha'))
  await cache.set(KEY_B, makeEntry('bravo'))

  const sizeA = (await stat(path.join(dir, `${KEY_A}.json`))).size
  const sizeB = (await stat(path.join(dir, `${KEY_B}.json`))).size
  const old = new Date(Date.now() - 60_000)
  await utimes(path.join(dir, `${KEY_A}.json`), old, old)
  await cache.setMaxBytes(sizeA + sizeB + 1) // Both entries still fit.

  await cache.set(KEY_C, makeEntry('gamma'))

  assert.equal(await cache.get(KEY_A), null)
  assert.ok(await cache.get(KEY_B))
  assert.ok(await cache.get(KEY_C))
  const result = await cache.stats()
  assert.equal(result.entries, 2)
  assert.ok(result.totalBytes <= result.maxBytes)
})

test('stats reports the entry count, byte count and budget', async () => {
  const dir = await makeDir()
  const cache = new AudioCache({ dir, maxBytes: 4096 })

  assert.deepEqual(await cache.stats(), { entries: 0, totalBytes: 0, maxBytes: 4096 })

  await cache.set(KEY_A, makeEntry('alpha'))
  const size = (await stat(path.join(dir, `${KEY_A}.json`))).size
  assert.deepEqual(await cache.stats(), { entries: 1, totalBytes: size, maxBytes: 4096 })
})

test('clear removes all json entries and returns the removed count', async () => {
  const dir = await makeDir()
  const cache = new AudioCache({ dir })
  await cache.set(KEY_A, makeEntry('alpha'))
  await cache.set(KEY_B, makeEntry('bravo'))
  await writeFile(path.join(dir, 'notes.txt'), 'keep me', 'utf8')

  assert.equal(await cache.clear(), 2)
  assert.equal(await cache.clear(), 0)
  assert.deepEqual(await cache.stats(), { entries: 0, totalBytes: 0, maxBytes: 300 * 1024 * 1024 })
  assert.equal(await readFile(path.join(dir, 'notes.txt'), 'utf8'), 'keep me')
})
