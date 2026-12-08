import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readSystemClipboard, type ClipboardOptions } from '../src/platform/clipboard.ts'

function fakeExec(output: string | Error) {
  const calls: Array<{ cmd: string; args: string[]; timeoutMs: number }> = []
  const execFn = async (cmd: string, args: string[], timeoutMs: number): Promise<string> => {
    calls.push({ cmd, args, timeoutMs })
    if (output instanceof Error) {
      throw output
    }
    return output
  }
  return { calls, execFn }
}

describe('readSystemClipboard', () => {
  it('returns normal Chinese/English text via injected execFn', async () => {
    const text = 'Hello 世界！Orca Reader 朗读测试。'
    const { execFn, calls } = fakeExec(text)
    const result = await readSystemClipboard({ execFn })
    assert.equal(result, text)
    assert.equal(calls.length, 1)
    assert.ok(calls[0]!.timeoutMs > 0)
  })

  it('trims leading and trailing whitespace', async () => {
    const { execFn } = fakeExec('  \n\t  需要朗读的句子  \r\n ')
    const result = await readSystemClipboard({ execFn })
    assert.equal(result, '需要朗读的句子')
  })

  it('truncates to maxChars without splitting surrogate pairs', async () => {
    // '😀' is a surrogate pair (2 code units).
    const text = 'a😀b😀c'
    const { execFn } = fakeExec(text)
    const result = await readSystemClipboard({ execFn, maxChars: 3 })
    // Cutting at code-unit 3 keeps the complete surrogate pair of the first emoji.
    assert.equal(result, 'a😀')
  })

  it('backs off one code unit when truncation would split a surrogate pair', async () => {
    const text = 'a😀b'
    const { execFn } = fakeExec(text)
    const result = await readSystemClipboard({ execFn, maxChars: 2 })
    // Code-unit cut at 2 would leave a dangling high surrogate; clean cut keeps 'a'.
    assert.equal(result, 'a')
  })

  it('truncates plain text exactly at maxChars', async () => {
    const text = 'abcdef'
    const { execFn } = fakeExec(text)
    const result = await readSystemClipboard({ execFn, maxChars: 4 })
    assert.equal(result, 'abcd')
  })

  it('returns empty string for an empty clipboard', async () => {
    const { execFn } = fakeExec('   \n\t')
    const result = await readSystemClipboard({ execFn })
    assert.equal(result, '')
  })

  it('propagates command failure as a descriptive Error', async () => {
    const { execFn } = fakeExec(new Error('pbpaste exited with code 1'))
    await assert.rejects(
      () => readSystemClipboard({ execFn }),
      (err: Error) => {
        assert.match(err.message, /clipboard/i)
        assert.match(err.message, /pbpaste/)
        return true
      },
    )
  })

  it('uses the platform-specific command and args', async () => {
    const { execFn, calls } = fakeExec('clipboard content')
    await readSystemClipboard({ execFn, timeoutMs: 1234 })
    assert.equal(calls.length, 1)
    const { cmd, args, timeoutMs } = calls[0]!
    assert.equal(timeoutMs, 1234)
    if (process.platform === 'darwin') {
      assert.equal(cmd, 'pbpaste')
      assert.deepEqual(args, [])
    } else if (process.platform === 'win32') {
      assert.equal(cmd, 'powershell')
      assert.deepEqual(args, ['-NoProfile', '-Command', 'Get-Clipboard'])
    } else if (process.platform === 'linux') {
      assert.equal(cmd, 'wl-paste')
      assert.deepEqual(args, [])
    }
  })
})

// Type-level sanity check: ClipboardOptions is exported and shaped as specified.
const _opts: ClipboardOptions = { maxChars: 10, timeoutMs: 100, execFn: async () => 'x' }
void _opts
