import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rename, stat, unlink, utimes, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

import type { TtsProviderId, WordTiming } from '../tts/types.ts'

export interface CacheKeyInput {
  provider: TtsProviderId
  model: string
  voice: string
  speed: number
  text: string
  baseUrl?: string
}

export interface CachedAudioEntry {
  audioBase64: string
  mimeType: string
  durationSec?: number
  timings: WordTiming[]
  provider: TtsProviderId
}

export interface CacheStats {
  entries: number
  totalBytes: number
  maxBytes: number
}

interface CacheFileInfo {
  path: string
  size: number
  mtimeMs: number
}

const DEFAULT_MAX_BYTES = 300 * 1024 * 1024

function isNotFound(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code?: unknown }).code === 'ENOENT'
}

function entryPath(dir: string, key: string): string {
  if (!key || key.includes('/') || key.includes('\\') || key === '.' || key === '..') {
    throw new Error('Invalid cache key')
  }
  return path.join(dir, `${key}.json`)
}

function isCachedAudioEntry(value: unknown): value is CachedAudioEntry {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Partial<CachedAudioEntry>
  return typeof entry.audioBase64 === 'string'
    && typeof entry.mimeType === 'string'
    && Array.isArray(entry.timings)
    && typeof entry.provider === 'string'
}

async function listCacheFiles(dir: string): Promise<CacheFileInfo[]> {
  let names: string[]
  try {
    names = await readdir(dir)
  } catch (err) {
    if (isNotFound(err)) return []
    throw err
  }

  const files: CacheFileInfo[] = []
  for (const name of names) {
    if (!name.endsWith('.json')) continue
    const fullPath = path.join(dir, name)
    try {
      const info = await stat(fullPath)
      if (!info.isFile()) continue
      files.push({ path: fullPath, size: info.size, mtimeMs: info.mtimeMs })
    } catch (err) {
      if (isNotFound(err)) continue
      throw err
    }
  }
  return files
}

/** Deterministic cache key from the synthesis parameters that affect the audio. */
export function buildCacheKey(input: CacheKeyInput): string {
  const normalized = {
    provider: input.provider,
    model: input.model,
    voice: input.voice,
    speed: Number(input.speed.toFixed(2)),
    text: input.text.trim(),
    ...(input.baseUrl ? { baseUrl: input.baseUrl.trim().toLowerCase().replace(/\/+$/, '') } : {})
  }
  return createHash('sha256').update(JSON.stringify(normalized)).digest('hex')
}

export class AudioCache {
  dir: string
  maxBytes: number
  private clearGeneration = 0
  private operations: Promise<unknown> = Promise.resolve()

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.operations.then(operation, operation)
    this.operations = result.catch(() => {})
    return result
  }

  constructor(options: { dir?: string; maxBytes?: number } = {}) {
    this.dir = options.dir ?? path.join(homedir(), '.cache', 'orca-reader', 'audio')
    this.maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES
  }

  async get(key: string): Promise<CachedAudioEntry | null> {
    const file = entryPath(this.dir, key)
    let raw: string
    try {
      raw = await readFile(file, 'utf8')
    } catch (err) {
      if (isNotFound(err)) return null
      throw err
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      return null
    }
    if (!isCachedAudioEntry(parsed)) return null

    try {
      const now = new Date()
      await utimes(file, now, now)
    } catch {
      // Best-effort LRU refresh: a failed touch must not turn a cache hit into a miss.
    }
    return parsed
  }

  async set(key: string, entry: CachedAudioEntry): Promise<void> {
    const target = entryPath(this.dir, key)
    const generation = this.clearGeneration
    await mkdir(this.dir, { recursive: true })
    const temp = path.join(this.dir, `${key}.${randomUUID()}.tmp`)
    try {
      await writeFile(temp, JSON.stringify(entry), 'utf8')
      await this.enqueue(async () => {
        if (generation !== this.clearGeneration) {
          await unlink(temp).catch(() => {})
          return
        }
        await rename(temp, target)
      })
    } catch (err) {
      try {
        await unlink(temp)
      } catch {
        // Ignore temp-file cleanup failures.
      }
      throw err
    }
    await this.prune()
  }

  async setMaxBytes(maxBytes: number): Promise<void> {
    this.maxBytes = maxBytes
    await this.prune()
  }

  /** Deletes the oldest-mtime entries until the cache fits within maxBytes. */
  async prune(): Promise<number> {
    return this.enqueue(() => this.pruneFiles())
  }

  private async pruneFiles(): Promise<number> {
    const files = await listCacheFiles(this.dir)
    let totalBytes = files.reduce((sum, file) => sum + file.size, 0)
    if (totalBytes <= this.maxBytes) return 0

    files.sort((a, b) => a.mtimeMs - b.mtimeMs || a.path.localeCompare(b.path))
    let removed = 0
    for (const file of files) {
      if (totalBytes <= this.maxBytes) break
      try {
        await unlink(file.path)
        totalBytes -= file.size
        removed++
      } catch (err) {
        if (!isNotFound(err)) throw err
      }
    }
    return removed
  }

  async stats(): Promise<CacheStats> {
    const files = await listCacheFiles(this.dir)
    return {
      entries: files.length,
      totalBytes: files.reduce((sum, file) => sum + file.size, 0),
      maxBytes: this.maxBytes
    }
  }

  async clear(): Promise<number> {
    this.clearGeneration++
    return this.enqueue(() => this.clearFiles())
  }

  private async clearFiles(): Promise<number> {
    const files = await listCacheFiles(this.dir)
    let removed = 0
    for (const file of files) {
      try {
        await unlink(file.path)
        removed++
      } catch (err) {
        if (!isNotFound(err)) throw err
      }
    }
    return removed
  }
}
