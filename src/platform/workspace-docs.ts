import { open, readdir, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import type { WorkspaceDocItem } from '../protocol.ts'

const ALLOWED_EXTS = new Set<WorkspaceDocItem['ext']>(['.pdf', '.md', '.markdown', '.mdx', '.txt'])
const IGNORED_DIRS = new Set(['node_modules', '.git', '.orca', 'dist', 'build', '.next', '.cache', 'vendor'])
const MAX_SCAN_DEPTH = 3
const MAX_CHUNK_BYTES = 512 * 1024
const MAX_FILE_BYTES = 64 * 1024 * 1024

export async function scanWorkspaceDocs(
  rootDir: string,
  limit = 40
): Promise<WorkspaceDocItem[]> {
  const results: WorkspaceDocItem[] = []
  let canonicalRoot: string
  try {
    canonicalRoot = await realpath(rootDir)
  } catch {
    return []
  }

  async function walk(dir: string, depth: number): Promise<void> {
    if (depth > MAX_SCAN_DEPTH || results.length >= 1000) return
    let entries
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (results.length >= 1000) break
      if (entry.name.startsWith('.') && entry.name !== '.md') {
        if (entry.isDirectory()) continue
      }
      const fullPath = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) {
          await walk(fullPath, depth + 1)
        }
        continue
      }
      if (!entry.isFile()) continue
      const ext = path.extname(entry.name).toLowerCase() as WorkspaceDocItem['ext']
      if (!ALLOWED_EXTS.has(ext)) continue
      try {
        const info = await stat(fullPath)
        if (!info.isFile() || info.size <= 0 || info.size > MAX_FILE_BYTES) continue
        results.push({
          name: entry.name,
          relativePath: path.relative(canonicalRoot, fullPath),
          fullPath,
          ext,
          size: info.size,
          mtimeMs: info.mtimeMs
        })
      } catch {
        // Ignore unreadable files.
      }
    }
  }

  await walk(canonicalRoot, 0)
  // Put PDFs first, then newest modified first.
  results.sort((a, b) => {
    const aPdf = a.ext === '.pdf' ? 0 : 1
    const bPdf = b.ext === '.pdf' ? 0 : 1
    if (aPdf !== bPdf) return aPdf - bPdf
    return b.mtimeMs - a.mtimeMs
  })
  return results.slice(0, Math.max(1, limit))
}

export async function readAllowedFileChunk(
  fullPath: string,
  allowedRoots: string[],
  offset: number,
  length = MAX_CHUNK_BYTES
): Promise<{ base64: string; totalBytes: number; nextOffset: number; done: boolean }> {
  const resolved = await realpath(fullPath)
  const ext = path.extname(resolved).toLowerCase() as WorkspaceDocItem['ext']
  if (!ALLOWED_EXTS.has(ext)) {
    throw new Error('仅允许读取 .pdf / .md / .txt 文档')
  }

  let permitted = false
  for (const root of allowedRoots) {
    try {
      const canonicalRoot = await realpath(root)
      const rel = path.relative(canonicalRoot, resolved)
      if (rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel)) {
        permitted = true
        break
      }
    } catch {
      // Skip non-existent roots.
    }
  }
  if (!permitted) {
    throw new Error('文件路径不在当前 Orca 工作区范围内')
  }

  const info = await stat(resolved)
  if (!info.isFile()) throw new Error('目标不是普通文件')
  if (info.size > MAX_FILE_BYTES) throw new Error('文档超过 64 MB 大小上限')

  const start = Math.max(0, Math.floor(offset))
  const chunkLen = Math.min(MAX_CHUNK_BYTES, Math.max(1, Math.floor(length)))
  if (start >= info.size) {
    return { base64: '', totalBytes: info.size, nextOffset: info.size, done: true }
  }

  const toRead = Math.min(chunkLen, info.size - start)
  const buf = Buffer.alloc(toRead)
  const handle = await open(resolved, 'r')
  try {
    const { bytesRead } = await handle.read(buf, 0, toRead, start)
    const nextOffset = start + bytesRead
    return {
      base64: buf.subarray(0, bytesRead).toString('base64'),
      totalBytes: info.size,
      nextOffset,
      done: nextOffset >= info.size
    }
  } finally {
    await handle.close()
  }
}
