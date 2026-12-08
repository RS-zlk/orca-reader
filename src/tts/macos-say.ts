import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { ReaderSettings, SynthesizeResult, TtsProvider } from './types.ts'

const execFileAsync = promisify(execFile)

export class MacOsSayProvider implements TtsProvider {
  readonly id = 'macos-say' as const
  async synthesize(text: string, settings: ReaderSettings, overrides?: { voice?: string; model?: string; speed?: number }, signal?: AbortSignal): Promise<Omit<SynthesizeResult, 'cached'>> {
    if (process.platform !== 'darwin') throw new Error('macOS say TTS is only available on macOS')
    const directory = await mkdtemp(join(tmpdir(), 'orca-reader-say-'))
    const file = join(directory, 'speech.m4a')
    try {
      const voice = overrides?.voice || settings.macosVoice
      const wpm = Math.round(200 * (overrides?.speed ?? settings.speed ?? 1))
      await execFileAsync('say', [...(voice ? ['-v', voice] : []), '-r', String(wpm), '--file-format=m4af', '--data-format=aac', '-o', file, '--', text], { signal, timeout: 25000 })
      return { audioBase64: (await readFile(file)).toString('base64'), mimeType: 'audio/mp4', timings: [], provider: this.id }
    } finally { await rm(directory, { recursive: true, force: true }) }
  }
}
