import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  extractLatestAssistantText,
  makePreview,
  OrcaAgentReader,
  ORCA_CLI_TIMEOUT_MS,
  type AgentCliRunner,
} from '../src/agent/reader.ts'

interface Call {
  args: string[]
  timeoutMs: number | undefined
}

function fakeRunner(
  handler: (args: string[]) => string | Promise<string>,
  options: { listOutput?: string } = {},
): { runner: AgentCliRunner; calls: Call[] } {
  const calls: Call[] = []
  const runner: AgentCliRunner = {
    run: async (args: string[], timeoutMs?: number): Promise<string> => {
      calls.push({ args, timeoutMs })
      if (args[1] === 'list' && options.listOutput !== undefined) {
        return options.listOutput
      }
      return handler(args)
    },
  }
  return { runner, calls }
}

function session(overrides: Record<string, unknown>): Record<string, unknown> {
  return { agent: 'CodeBuddy', workspaceName: 'Audio插件', state: 'idle', ...overrides }
}

function readArgsFor(sessionId: string): Call | undefined {
  return undefined
}

describe('extractLatestAssistantText', () => {
  it('reads the newest assistant entry from a top-level array', () => {
    const payload = [
      { role: 'user', content: '第一问' },
      { role: 'assistant', content: '第一答' },
      { role: 'user', content: '第二问' },
      { role: 'assistant', content: '第二答' },
    ]
    assert.equal(extractLatestAssistantText(payload), '第二答')
  })

  it('reads from { entries: [...] } with string content', () => {
    const payload = { entries: [{ role: 'user', content: '问题' }, { role: 'agent', content: '回复内容' }] }
    assert.equal(extractLatestAssistantText(payload), '回复内容')
  })

  it('reads from { messages: [...] } with content block arrays and ignores tool_use blocks', () => {
    const payload = {
      messages: [
        { role: 'user', content: [{ type: 'text', text: '帮我看看' }] },
        {
          role: 'assistant',
          content: [
            { type: 'text', text: '我先查一下。' },
            { type: 'tool_use', id: 't1', name: 'read_file', input: { path: 'a.ts' } },
          ],
        },
        { role: 'assistant', content: [{ type: 'text', text: '结论是好的。' }] },
      ],
    }
    assert.equal(extractLatestAssistantText(payload), '结论是好的。')
  })

  it('joins multiple text blocks of one message', () => {
    const payload = {
      messages: [{ role: 'assistant', content: [{ type: 'text', text: '第一段' }, { type: 'text', text: '第二段' }] }],
    }
    assert.equal(extractLatestAssistantText(payload), '第一段\n第二段')
  })

  it('supports OpenAI-style items with output_text blocks', () => {
    const payload = {
      items: [
        { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'hi' }] },
        { type: 'function_call', name: 'tool', arguments: '{}' },
        { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: '你好！' }] },
      ],
    }
    assert.equal(extractLatestAssistantText(payload), '你好！')
  })

  it('flattens { turns: [{ messages: [...] }] } in chronological order', () => {
    const payload = {
      turns: [
        { messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'A' }] },
        { messages: [{ role: 'user', content: 'b' }, { role: 'assistant', content: 'B' }] },
      ],
    }
    assert.equal(extractLatestAssistantText(payload), 'B')
  })

  it('finds messages nested under data / session wrappers', () => {
    assert.equal(extractLatestAssistantText({ data: { entries: [{ role: 'assistant', content: '深层回复' }] } }), '深层回复')
    assert.equal(
      extractLatestAssistantText({ session: { title: 't' }, messages: [{ role: 'model', content: '模型回复' }] }),
      '模型回复',
    )
  })

  it('accepts a single message object at the root', () => {
    assert.equal(extractLatestAssistantText({ role: 'assistant', content: '单条' }), '单条')
  })

  it('accepts a raw JSON string payload', () => {
    assert.equal(extractLatestAssistantText('{"messages":[{"role":"assistant","content":"字符串载荷"}]}'), '字符串载荷')
  })

  it('accepts a raw JSON string with leading log noise', () => {
    assert.equal(extractLatestAssistantText('[warn] something\n{"messages":[{"role":"assistant","content":"ok"}]}'), 'ok')
  })

  it('skips trailing user, tool, system and tool_result messages', () => {
    const payload = {
      messages: [
        { role: 'assistant', content: '真正的回复' },
        { role: 'tool', content: 'tool output' },
        { role: 'system', content: 'system prompt' },
        { type: 'tool_result', content: [{ type: 'text', text: 'file content' }] },
        { role: 'user', content: 'latest user message' },
      ],
    }
    assert.equal(extractLatestAssistantText(payload), '真正的回复')
  })

  it('skips assistant messages whose text is empty', () => {
    const payload = {
      messages: [
        { role: 'assistant', content: '有内容' },
        { role: 'assistant', content: [{ type: 'tool_use', name: 'x' }] },
      ],
    }
    assert.equal(extractLatestAssistantText(payload), '有内容')
  })

  it('treats role-less text entries as non-user content', () => {
    assert.equal(extractLatestAssistantText({ entries: [{ type: 'text', text: '纯文本条目' }] }), '纯文本条目')
  })

  it('trims surrounding whitespace of the reply', () => {
    assert.equal(extractLatestAssistantText({ entries: [{ role: 'assistant', content: '\n  已修剪  \n' }] }), '已修剪')
  })

  it('returns null for empty / missing / unrelated payloads', () => {
    assert.equal(extractLatestAssistantText(null), null)
    assert.equal(extractLatestAssistantText(undefined), null)
    assert.equal(extractLatestAssistantText(''), null)
    assert.equal(extractLatestAssistantText('not json'), null)
    assert.equal(extractLatestAssistantText(42), null)
    assert.equal(extractLatestAssistantText([]), null)
    assert.equal(extractLatestAssistantText({}), null)
    assert.equal(extractLatestAssistantText({ messages: [] }), null)
    assert.equal(extractLatestAssistantText({ entries: [] }), null)
    assert.equal(extractLatestAssistantText({ session: { title: 'no messages' } }), null)
    assert.equal(extractLatestAssistantText({ messages: [{ role: 'assistant', content: '   ' }] }), null)
    assert.equal(extractLatestAssistantText({ messages: [{ role: 'user', content: 'only user' }] }), null)
    assert.equal(extractLatestAssistantText({ result: { ok: true } }), null)
  })
})

describe('makePreview', () => {
  it('collapses newlines and repeated whitespace into one line', () => {
    assert.equal(makePreview('第一行\n第二行\r\n\t  有  缩进  '), '第一行 第二行 有 缩进')
  })

  it('keeps short text unchanged', () => {
    assert.equal(makePreview('短文本'), '短文本')
  })

  it('truncates to 160 chars', () => {
    assert.equal(makePreview('a'.repeat(200)).length, 160)
  })

  it('does not split a surrogate pair when truncating', () => {
    const preview = makePreview('😀'.repeat(100))
    assert.equal(preview, '😀'.repeat(80))
    assert.equal(preview.length, 160)
  })
})

describe('OrcaAgentReader.readLatestReply', () => {
  it('calls the CLI with the documented args and timeout', async () => {
    const { runner, calls } = fakeRunner(() => '{"messages":[{"role":"assistant","content":"hi"}]}')
    const reader = new OrcaAgentReader(runner)
    await reader.readLatestReply('sess-1')
    assert.equal(calls.length, 1)
    assert.deepEqual(calls[0]!.args, ['agent', 'read', 'sess-1', '--limit', '10', '--json'])
    assert.equal(calls[0]!.timeoutMs, ORCA_CLI_TIMEOUT_MS)
    assert.equal(ORCA_CLI_TIMEOUT_MS, 8000)
  })

  it('builds a summary from meta plus the extracted text', async () => {
    const meta = {
      title: '修复登录 bug',
      agent: 'Codex',
      workspaceName: 'web',
      state: 'idle',
      updatedAt: 1234,
    }
    const { runner } = fakeRunner(() =>
      JSON.stringify({
        messages: [
          { role: 'user', content: '问题' },
          { role: 'assistant', content: [{ type: 'text', text: '第一段\n第二行' }] },
        ],
      }),
    )
    const reply = await new OrcaAgentReader(runner).readLatestReply('sess-1', meta)
    assert.deepEqual(reply, {
      sessionId: 'sess-1',
      title: '修复登录 bug',
      agent: 'Codex',
      workspaceName: 'web',
      state: 'idle',
      updatedAt: 1234,
      text: '第一段\n第二行',
      preview: '第一段 第二行',
    })
  })

  it('generates a single-line preview while keeping the full text', async () => {
    const long = Array.from({ length: 30 }, (_, i) => `第${i}行内容`).join('\n')
    const { runner } = fakeRunner(() => JSON.stringify({ entries: [{ role: 'assistant', content: long }] }))
    const reply = await new OrcaAgentReader(runner).readLatestReply('sess-1')
    assert.ok(reply)
    assert.equal(reply.text, long)
    assert.equal(reply.preview.length, 160)
    assert.equal(/[\r\n]/.test(reply.preview), false)
    assert.equal(reply.preview, long.replace(/\s+/g, ' ').slice(0, 160))
  })

  it('fills missing meta from the read payload session and defaults the rest', async () => {
    const { runner } = fakeRunner(() =>
      JSON.stringify({
        session: { title: '来自 read 的标题', agent: 'Gemini', workspaceName: 'ws', state: 'done', updatedAt: 500 },
        messages: [{ role: 'assistant', content: 'ok' }],
      }),
    )
    const reply = await new OrcaAgentReader(runner).readLatestReply('sess-1')
    assert.deepEqual(reply, {
      sessionId: 'sess-1',
      title: '来自 read 的标题',
      agent: 'Gemini',
      workspaceName: 'ws',
      state: 'done',
      updatedAt: 500,
      text: 'ok',
      preview: 'ok',
    })
  })

  it('prefers explicit meta over the read payload', async () => {
    const { runner } = fakeRunner(() =>
      JSON.stringify({ session: { title: 'payload title' }, messages: [{ role: 'assistant', content: 'ok' }] }),
    )
    const reply = await new OrcaAgentReader(runner).readLatestReply('sess-1', { title: 'meta title' })
    assert.equal(reply?.title, 'meta title')
  })

  it('returns null for empty CLI output', async () => {
    for (const output of ['', '   \n\t']) {
      const { runner } = fakeRunner(() => output)
      assert.equal(await new OrcaAgentReader(runner).readLatestReply('sess-1'), null)
    }
  })

  it('returns null when the payload has no assistant reply', async () => {
    const { runner } = fakeRunner(() => JSON.stringify({ messages: [{ role: 'user', content: 'only user' }] }))
    assert.equal(await new OrcaAgentReader(runner).readLatestReply('sess-1'), null)
  })

  it('returns null when the CLI prints invalid JSON', async () => {
    const { runner } = fakeRunner(() => 'oops, not json')
    assert.equal(await new OrcaAgentReader(runner).readLatestReply('sess-1'), null)
  })

  it('returns null for an empty session id without calling the CLI', async () => {
    const { runner, calls } = fakeRunner(() => '{}')
    assert.equal(await new OrcaAgentReader(runner).readLatestReply('  '), null)
    assert.equal(calls.length, 0)
  })

  it('propagates CLI process errors', async () => {
    const { runner } = fakeRunner(() => {
      throw new Error('orca agent read exited with code 1')
    })
    await assert.rejects(() => new OrcaAgentReader(runner).readLatestReply('sess-1'), /exited with code 1/)
  })
})

describe('OrcaAgentReader.listLatestReplies', () => {
  const listOutput = JSON.stringify({
    agents: [
      session({ sessionId: 's-old', title: '旧回复', updatedAt: 1000 }),
      session({ sessionId: 's-new', title: '新回复', updatedAt: 3000 }),
      session({ sessionId: 's-mid', title: '中间回复', updatedAt: 2000 }),
      { title: '没有 session id' },
      session({ sessionId: 's-silent', title: '无回复', updatedAt: 2500 }),
      'garbage-entry',
    ],
  })
  const replies: Record<string, string> = {
    's-old': '旧内容',
    's-new': '新内容',
    's-mid': '中间内容',
  }

  function createReader(overrides: { listOutput?: string; onRead?: (args: string[]) => Promise<string> } = {}) {
    const { runner, calls } = fakeRunner(async (args) => {
      if (overrides.onRead) {
        return overrides.onRead(args)
      }
      const text = replies[args[2]!]
      return text === undefined
        ? JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] })
        : JSON.stringify({ messages: [{ role: 'assistant', content: text }] })
    }, { listOutput: overrides.listOutput ?? listOutput })
    return { reader: new OrcaAgentReader(runner), calls }
  }

  function readCalls(calls: Call[]): Call[] {
    return calls.filter((call) => call.args[1] === 'read')
  }

  it('returns replies sorted by updatedAt desc, skipping unusable sessions', async () => {
    const { reader, calls } = createReader()
    const result = await reader.listLatestReplies()
    assert.deepEqual(
      result.map((reply) => reply.sessionId),
      ['s-new', 's-mid', 's-old'],
    )
    assert.deepEqual(result[0], {
      sessionId: 's-new',
      title: '新回复',
      agent: 'CodeBuddy',
      workspaceName: 'Audio插件',
      state: 'idle',
      updatedAt: 3000,
      text: '新内容',
      preview: '新内容',
    })
    const listCalls = calls.filter((call) => call.args[1] === 'list')
    assert.equal(listCalls.length, 1)
    assert.deepEqual(listCalls[0]!.args, ['agent', 'list', '--json'])
    assert.equal(listCalls[0]!.timeoutMs, ORCA_CLI_TIMEOUT_MS)
    assert.equal(readCalls(calls).length, 4)
  })

  it('sorts by real time when updatedAt is an ISO string', async () => {
    const isoList = JSON.stringify([
      session({ sessionId: 'a', title: 'A', updatedAt: '2026-12-07T10:00:00Z' }),
      session({ sessionId: 'b', title: 'B', updatedAt: '2026-12-09T10:00:00Z' }),
      session({ sessionId: 'c', title: 'C', updatedAt: '2026-12-08T10:00:00Z' }),
    ])
    const { reader } = createReader({
      listOutput: isoList,
      onRead: async (args) => JSON.stringify({ messages: [{ role: 'assistant', content: `reply ${args[2]}` }] }),
    })
    const result = await reader.listLatestReplies()
    assert.deepEqual(
      result.map((reply) => reply.sessionId),
      ['b', 'c', 'a'],
    )
    assert.equal(result[0]!.updatedAt, Date.parse('2026-12-09T10:00:00Z'))
  })

  it('accepts a top-level array list shape and snake_case ids', async () => {
    const list = JSON.stringify([
      session({ session_id: 'snake-1', title: 'Snake', updated_at: 5 }),
      session({ session_id: 'snake-2', title: 'Snake 2', updated_at: 9 }),
    ])
    const { reader } = createReader({
      listOutput: list,
      onRead: async (args) => JSON.stringify({ messages: [{ role: 'assistant', content: `reply ${args[2]}` }] }),
    })
    const result = await reader.listLatestReplies()
    assert.deepEqual(
      result.map((reply) => reply.sessionId),
      ['snake-2', 'snake-1'],
    )
    assert.equal(result[1]!.title, 'Snake')
  })

  it('honours limit by reading only the most recent sessions', async () => {
    const agents = Array.from({ length: 12 }, (_, i) => session({ sessionId: `s${i}`, updatedAt: i }))
    const { reader, calls } = createReader({
      listOutput: JSON.stringify({ agents }),
      onRead: async (args) => JSON.stringify({ messages: [{ role: 'assistant', content: `reply ${args[2]}` }] }),
    })
    const result = await reader.listLatestReplies(3)
    assert.deepEqual(
      result.map((reply) => reply.sessionId),
      ['s11', 's10', 's9'],
    )
    assert.equal(readCalls(calls).length, 3)
  })

  it('defaults the limit to 10', async () => {
    const agents = Array.from({ length: 12 }, (_, i) => session({ sessionId: `s${i}`, title: `t${i}`, updatedAt: i }))
    const { reader, calls } = createReader({
      listOutput: JSON.stringify(agents),
      onRead: async (args) => JSON.stringify({ entries: [{ role: 'assistant', content: `reply ${args[2]}` }] }),
    })
    const result = await reader.listLatestReplies()
    assert.equal(result.length, 10)
    assert.equal(result[0]!.sessionId, 's11')
    assert.equal(result[9]!.sessionId, 's2')
    assert.equal(readCalls(calls).length, 10)
  })

  it('returns an empty list for limit 0 or when no session has a reply', async () => {
    const empty = createReader({ listOutput: '[]' })
    assert.deepEqual(await empty.reader.listLatestReplies(), [])

    const limited = createReader()
    assert.deepEqual(await limited.reader.listLatestReplies(0), [])
    assert.equal(readCalls(limited.calls).length, 0)
  })

  it('reads at most 3 sessions concurrently', async () => {
    const agents = Array.from({ length: 9 }, (_, i) => session({ sessionId: `s${i}`, updatedAt: i }))
    let inFlight = 0
    let maxInFlight = 0
    const { reader, calls } = createReader({
      listOutput: JSON.stringify({ agents }),
      onRead: async (args) => {
        inFlight += 1
        maxInFlight = Math.max(maxInFlight, inFlight)
        await new Promise((resolve) => setTimeout(resolve, 2))
        inFlight -= 1
        return JSON.stringify({ messages: [{ role: 'assistant', content: `reply ${args[2]}` }] })
      },
    })
    const result = await reader.listLatestReplies()
    assert.equal(result.length, 9)
    assert.equal(readCalls(calls).length, 9)
    assert.equal(maxInFlight, 3)
  })

  it('skips a session whose read call fails instead of failing the whole list', async () => {
    const { reader } = createReader({
      onRead: async (args) => {
        if (args[2] === 's-new') {
          throw new Error('boom')
        }
        return JSON.stringify({ messages: [{ role: 'assistant', content: `reply ${args[2]}` }] })
      },
    })
    const result = await reader.listLatestReplies()
    assert.deepEqual(
      result.map((reply) => reply.sessionId),
      ['s-silent', 's-mid', 's-old'],
    )
  })

  it('rejects when the list command fails', async () => {
    const { runner } = fakeRunner(() => {
      throw new Error('spawn orca ENOENT')
    })
    await assert.rejects(() => new OrcaAgentReader(runner).listLatestReplies(), /orca agent list/)
  })

  it('rejects when the list output is not JSON', async () => {
    const { reader } = createReader({ listOutput: 'not json at all' })
    await assert.rejects(() => reader.listLatestReplies(), /orca agent list/)
  })

  it('tolerates a non-array / empty list object', async () => {
    const { reader, calls } = createReader({ listOutput: '{"ok":true}' })
    assert.deepEqual(await reader.listLatestReplies(), [])
    assert.equal(calls.length, 1)
  })
})

describe('OrcaAgentReader construction', () => {
  it('falls back to the default runner when none is injected (no CLI executed here)', () => {
    const reader = new OrcaAgentReader()
    assert.equal(typeof reader.listLatestReplies, 'function')
    assert.equal(typeof reader.readLatestReply, 'function')
  })
})

// Type-level sanity check: AgentCliRunner is exported and shaped as specified.
const _runner: AgentCliRunner = { run: async (args: string[]) => args.join(' ') }
void _runner
void readArgsFor
