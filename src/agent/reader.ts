import { execFile } from 'node:child_process'
import { access, constants } from 'node:fs/promises'
import type { AgentReplySummary } from '../protocol.ts'

export interface AgentCliRunner {
  run(args: string[], timeoutMs?: number): Promise<string>
}

export const ORCA_CLI_TIMEOUT_MS = 8000
export const ORCA_READ_MESSAGE_LIMIT = 10

const ORCA_APP_BINARY = '/Applications/Orca.app/Contents/Resources/bin/orca'
const ORCA_PATH_BINARY = 'orca'
const DEFAULT_LIST_LIMIT = 10
const READ_CONCURRENCY = 3
const PREVIEW_MAX_CHARS = 160
const MAX_WALK_DEPTH = 8

const SESSION_ID_KEYS = ['orcaSessionId', 'sessionId', 'sessionID', 'session_id', 'id', 'uuid', 'session.id', 'session.sessionId']
const TITLE_KEYS = ['title', 'name', 'summary', 'session.title']
const AGENT_KEYS = ['agent', 'agentName', 'agent.name', 'model', 'model.name']
const WORKSPACE_KEYS = ['workspaceName', 'workspace', 'workspace.name', 'projectName']
const STATE_KEYS = ['state', 'status']
const UPDATED_AT_KEYS = ['updatedAt', 'updated_at', 'updated', 'lastActivityAt', 'lastMessageAt', 'modifiedAt', 'lastModified']
const META_CONTAINER_KEYS = ['result', 'session', 'metadata', 'meta', 'conversation']
const CONTENT_KEYS = ['content', 'text', 'message', 'parts', 'blocks']

// user / system / tool output must never be read aloud as an agent reply.
const NON_ASSISTANT_ROLE = /^(user|human|system|developer|tool|function|reasoning|thinking|error)/

type RecordLike = Record<string, unknown>

interface MessageLike {
  role: string
  content: string
}

function isRecord(value: unknown): value is RecordLike {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function lookupPath(record: RecordLike, path: string): unknown {
  let current: unknown = record
  for (const segment of path.split('.')) {
    if (!isRecord(current)) {
      return undefined
    }
    current = current[segment]
  }
  return current
}

function pickString(record: RecordLike, paths: string[]): string {
  for (const path of paths) {
    const value = lookupPath(record, path)
    if (typeof value === 'string' && value.trim() !== '') {
      return value.trim()
    }
  }
  return ''
}

function pickSessionId(record: RecordLike): string {
  for (const path of SESSION_ID_KEYS) {
    const value = lookupPath(record, path)
    if (typeof value === 'string' && value.trim() !== '') {
      return value.trim()
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      return String(value)
    }
  }
  return ''
}

function parseTimestamp(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const numeric = Number(value)
    if (Number.isFinite(numeric)) {
      return numeric
    }
    const parsed = Date.parse(value)
    if (Number.isFinite(parsed)) {
      return parsed
    }
  }
  return null
}

function pickTimestamp(record: RecordLike | undefined | null): number {
  if (!record) {
    return 0
  }
  for (const path of UPDATED_AT_KEYS) {
    const ts = parseTimestamp(lookupPath(record, path))
    if (ts !== null && ts > 0) {
      return ts
    }
  }
  return 0
}

/** Normalizes markdown-ish content (string, block array, nested record) into plain text. */
function flattenContent(content: unknown): string {
  if (typeof content === 'string') {
    return content
  }
  if (Array.isArray(content)) {
    return content
      .map((item) => flattenContent(item))
      .filter((part) => part.trim() !== '')
      .join('\n')
  }
  if (isRecord(content)) {
    const parts: string[] = []
    for (const key of CONTENT_KEYS) {
      if (key in content) {
        const part = flattenContent(content[key])
        if (part.trim() !== '') {
          parts.push(part)
        }
      }
    }
    return parts.join('\n')
  }
  return ''
}

function toMessageLike(node: RecordLike): MessageLike | null {
  let hasContent = false
  const parts: string[] = []
  for (const key of CONTENT_KEYS) {
    if (!(key in node)) {
      continue
    }
    hasContent = true
    parts.push(flattenContent(node[key]))
  }
  if (!hasContent) {
    return null
  }
  // `type` doubles as the role for role-less entries such as `{ type: 'tool_result' }`.
  const role = pickString(node, ['role', 'speaker', 'author', 'type']).toLowerCase()
  return { role, content: parts.join('\n') }
}

function collectMessages(node: unknown, depth: number, out: MessageLike[]): void {
  if (depth > MAX_WALK_DEPTH) {
    return
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectMessages(item, depth + 1, out)
    }
    return
  }
  if (!isRecord(node)) {
    return
  }
  const message = toMessageLike(node)
  if (message) {
    out.push(message)
    return
  }
  for (const value of Object.values(node)) {
    collectMessages(value, depth + 1, out)
  }
}

/** Removes BOM / leading log noise so CLI output that is "almost JSON" still parses. */
function parseJsonOutput(raw: string): unknown {
  const text = raw.replace(/^\uFEFF/, '').trim()
  if (text === '') {
    throw new SyntaxError('No JSON document found in CLI output')
  }
  try {
    return JSON.parse(text)
  } catch {
    for (let index = 0; index < text.length; index++) {
      const ch = text[index]
      if (ch !== '{' && ch !== '[') {
        continue
      }
      try {
        return JSON.parse(text.slice(index))
      } catch {
        // Keep scanning for the start of the JSON payload.
      }
    }
    throw new SyntaxError('No JSON document found in CLI output')
  }
}

/**
 * Extracts the newest assistant/agent message text from an `orca agent read --json` payload.
 * Accepts the parsed value or the raw JSON string; returns null when no reply exists.
 */
export function extractLatestAssistantText(payload: unknown): string | null {
  let root: unknown = payload
  if (typeof payload === 'string') {
    try {
      root = parseJsonOutput(payload)
    } catch {
      return null
    }
  }

  const messages: MessageLike[] = []
  collectMessages(root, 0, messages)

  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index]
    if (!message || NON_ASSISTANT_ROLE.test(message.role)) {
      continue
    }
    const text = message.content.trim()
    if (text !== '' && text !== 'NO_REPLY') {
      return text
    }
  }
  return null
}

/** First 160 chars on a single line, without splitting a surrogate pair. */
export function makePreview(text: string): string {
  const singleLine = text.replace(/\s+/g, ' ').trim()
  if (singleLine.length <= PREVIEW_MAX_CHARS) {
    return singleLine
  }
  let end = PREVIEW_MAX_CHARS
  const code = singleLine.charCodeAt(end - 1)
  if (code >= 0xd800 && code <= 0xdbff) {
    end -= 1
  }
  return singleLine.slice(0, end)
}

function buildReply(
  sessionId: string,
  text: string,
  meta: Partial<AgentReplySummary> | undefined,
  fallback: RecordLike | null,
): AgentReplySummary {
  const pick = (keys: string[]): string => {
    const fromMeta = meta ? pickString(meta as RecordLike, keys) : ''
    return fromMeta !== '' ? fromMeta : fallback ? pickString(fallback, keys) : ''
  }
  const metaUpdatedAt = pickTimestamp(meta as RecordLike | undefined)
  const fallbackUpdatedAt = pickTimestamp(fallback)
  return {
    sessionId,
    title: pick(TITLE_KEYS),
    agent: pick(AGENT_KEYS),
    workspaceName: pick(WORKSPACE_KEYS),
    state: pick(STATE_KEYS),
    updatedAt: metaUpdatedAt > 0 ? metaUpdatedAt : fallbackUpdatedAt,
    text,
    preview: makePreview(text),
  }
}

function collectSessionRecords(payload: unknown): RecordLike[] {
  if (Array.isArray(payload)) {
    return payload.filter(isRecord)
  }
  if (!isRecord(payload)) {
    return []
  }
  // Unwrap Orca CLI envelope `{ ok: true, result: { agents: [...] } }`.
  if (isRecord(payload.result)) {
    const nested = collectSessionRecords(payload.result)
    if (nested.length > 0) {
      return nested
    }
  }
  for (const key of ['agents', 'sessions', 'items', 'list', 'data']) {
    const value = payload[key]
    if (Array.isArray(value)) {
      return value.filter(isRecord)
    }
  }
  const firstArray = Object.values(payload).find((value) => Array.isArray(value))
  return Array.isArray(firstArray) ? firstArray.filter(isRecord) : []
}

let cachedBinary: string | null = null
let appBundleBinaryFailed = false

async function resolveOrcaBinary(): Promise<string> {
  if (cachedBinary !== null) {
    return cachedBinary
  }
  if (!appBundleBinaryFailed) {
    try {
      await access(ORCA_APP_BINARY, constants.X_OK)
      cachedBinary = ORCA_APP_BINARY
      return cachedBinary
    } catch {
      // App bundle not present (or not executable): fall through to PATH lookup.
    }
  }
  cachedBinary = ORCA_PATH_BINARY
  return cachedBinary
}

function execFileAsync(command: string, args: string[], timeoutMs: number): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    execFile(
      command,
      args,
      { encoding: 'utf8', timeout: timeoutMs, killSignal: 'SIGKILL', maxBuffer: 16 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          const details = [error.message, typeof stderr === 'string' ? stderr.trim() : '']
            .filter((part) => part !== '')
            .join('; stderr: ')
          const cliError = new Error(`Orca CLI failed ('${command} ${args.join(' ')}'): ${details}`)
          const code = (error as NodeJS.ErrnoException).code
          if (typeof code === 'string') {
            ;(cliError as NodeJS.ErrnoException).code = code
          }
          reject(cliError)
          return
        }
        resolve(stdout)
      },
    )
  })
}

export function createDefaultAgentCliRunner(): AgentCliRunner {
  return {
    async run(args: string[], timeoutMs: number = ORCA_CLI_TIMEOUT_MS): Promise<string> {
      const binary = await resolveOrcaBinary()
      try {
        return await execFileAsync(binary, args, timeoutMs)
      } catch (err) {
        if ((err as NodeJS.ErrnoException | undefined)?.code === 'ENOENT') {
          // The binary vanished (e.g. Orca auto-update): re-resolve on the next call.
          if (binary === ORCA_APP_BINARY) {
            appBundleBinaryFailed = true
          }
          cachedBinary = null
        }
        throw err
      }
    },
  }
}

export class OrcaAgentReader {
  private readonly runner: AgentCliRunner

  constructor(runner?: AgentCliRunner) {
    this.runner = runner ?? createDefaultAgentCliRunner()
  }

  /** Lists recent agent sessions and reads the latest reply of each (newest first). */
  async listLatestReplies(limit: number = DEFAULT_LIST_LIMIT): Promise<AgentReplySummary[]> {
    let payload: unknown
    try {
      const raw = await this.runner.run(['agent', 'list', '--json'], ORCA_CLI_TIMEOUT_MS)
      payload = parseJsonOutput(raw)
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err)
      throw new Error(`Failed to run 'orca agent list --json': ${detail}`, { cause: err })
    }

    const sessions: Array<{ sessionId: string; meta: RecordLike; updatedAt: number }> = []
    const seen = new Set<string>()
    for (const record of collectSessionRecords(payload)) {
      const sessionId = pickSessionId(record)
      if (sessionId === '' || seen.has(sessionId)) {
        continue
      }
      seen.add(sessionId)
      sessions.push({ sessionId, meta: record, updatedAt: pickTimestamp(record) })
    }

    const max = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : DEFAULT_LIST_LIMIT
    sessions.sort((a, b) => b.updatedAt - a.updatedAt)
    const recent = sessions.slice(0, max)

    const replies: Array<AgentReplySummary | null> = new Array<AgentReplySummary | null>(recent.length).fill(null)
    let next = 0
    const workers = Math.min(READ_CONCURRENCY, recent.length)
    await Promise.all(
      Array.from({ length: workers }, async () => {
        while (next < recent.length) {
          const index = next
          next += 1
          const session = recent[index]
          try {
            const meta =
              session.updatedAt > 0
                ? { ...session.meta, updatedAt: session.updatedAt }
                : session.meta
            replies[index] = await this.readLatestReply(session.sessionId, meta as Partial<AgentReplySummary>)
          } catch {
            // A single unreadable session must not break the whole list.
            replies[index] = null
          }
        }
      }),
    )

    return replies
      .filter((reply): reply is AgentReplySummary => reply !== null)
      .sort((a, b) => b.updatedAt - a.updatedAt)
  }

  /** Reads the newest assistant reply of one session; null when the session has no reply. */
  async readLatestReply(sessionId: string, meta?: Partial<AgentReplySummary>): Promise<AgentReplySummary | null> {
    const id = sessionId.trim()
    if (id === '') {
      return null
    }
    const raw = await this.runner.run(
      ['agent', 'read', id, '--limit', String(ORCA_READ_MESSAGE_LIMIT), '--json'],
      ORCA_CLI_TIMEOUT_MS,
    )
    if (raw.trim() === '') {
      return null
    }

    let payload: unknown
    try {
      payload = parseJsonOutput(raw)
    } catch {
      return null
    }
    const text = extractLatestAssistantText(payload)
    if (text === null) {
      return null
    }

    let fallback: RecordLike | null = null
    if (isRecord(payload)) {
      for (const key of META_CONTAINER_KEYS) {
        const value = payload[key]
        if (isRecord(value)) {
          fallback = value
          break
        }
      }
    }
    return buildReply(id, text, meta, fallback)
  }
}
