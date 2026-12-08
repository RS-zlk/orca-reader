import { execFile } from 'node:child_process'

export interface ClipboardOptions {
  maxChars?: number
  timeoutMs?: number
  execFn?: (cmd: string, args: string[], timeoutMs: number) => Promise<string>
}

const DEFAULT_MAX_CHARS = 50000
const DEFAULT_TIMEOUT_MS = 2000

function execFileAsync(
  cmd: string,
  args: string[],
  timeoutMs: number,
  env?: NodeJS.ProcessEnv,
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    execFile(
      cmd,
      args,
      {
        encoding: 'utf8',
        timeout: timeoutMs,
        killSignal: 'SIGKILL',
        ...(env === undefined ? {} : { env }),
      },
      (error, stdout) => {
        if (error) {
          const stderr = typeof (error as NodeJS.ErrnoException & { stderr?: unknown }).stderr === 'string'
            ? ((error as unknown as { stderr: string }).stderr as string).trim()
            : ''
          reject(new Error(`Clipboard command failed: '${cmd}' exited with error: ${error.message}${stderr ? `; stderr: ${stderr}` : ''}`))
          return
        }
        resolve(stdout)
      },
    )
  })
}

function defaultExecFn(cmd: string, args: string[], timeoutMs: number): Promise<string> {
  if (process.platform === 'darwin') {
    return execFileAsync(cmd, args, timeoutMs, { ...process.env, LANG: 'en_US.UTF-8' })
  }
  return execFileAsync(cmd, args, timeoutMs)
}

/** Truncate to maxChars code units without splitting a surrogate pair. */
function truncateCleanly(text: string, maxChars: number): string {
  if (text.length <= maxChars) {
    return text
  }
  let end = maxChars
  const code = text.charCodeAt(end - 1)
  // High surrogate at the boundary would split a pair: back off one unit.
  if (code >= 0xd800 && code <= 0xdbff) {
    end -= 1
  }
  return text.slice(0, end)
}

function platformCommands(): Array<{ cmd: string; args: string[] }> {
  switch (process.platform) {
    case 'darwin':
      return [{ cmd: 'pbpaste', args: [] }]
    case 'win32':
      return [{ cmd: 'powershell', args: ['-NoProfile', '-Command', 'Get-Clipboard'] }]
    case 'linux':
      return [
        { cmd: 'wl-paste', args: [] },
        { cmd: 'xclip', args: ['-selection', 'clipboard', '-o'] },
      ]
    default:
      throw new Error(`Clipboard reading is not supported on platform: ${process.platform}`)
  }
}

export async function readSystemClipboard(options: ClipboardOptions = {}): Promise<string> {
  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const execFn = options.execFn ?? defaultExecFn
  const commands = platformCommands()

  const failures: string[] = []
  for (const { cmd, args } of commands) {
    let raw: string
    try {
      raw = await execFn(cmd, args, timeoutMs)
    } catch (err) {
      failures.push(`${cmd}: ${err instanceof Error ? err.message : String(err)}`)
      continue
    }
    if (typeof raw !== 'string') {
      failures.push(`${cmd}: returned non-string output (${typeof raw})`)
      continue
    }
    return truncateCleanly(raw.trim(), maxChars)
  }

  throw new Error(
    `Failed to read system clipboard (platform: ${process.platform}). Attempts: ${failures.join(' | ')}`,
  )
}
