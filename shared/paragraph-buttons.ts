import { t, type Locale } from './i18n.ts'
export const HEADPHONES = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14v4a2 2 0 0 0 2 2h2v-7H6a2 2 0 0 0-2 1ZM20 14v4a2 2 0 0 1-2 2h-2v-7h2a2 2 0 0 1 2 1Z"/></svg>`
export function setParagraphButton(button: HTMLButtonElement, status: string, current: boolean, locale: Locale = 'zh-CN'): void {
  const active = current && status !== 'idle'
  const label = t(locale, active && (status === 'playing' || status === 'loading') ? 'paragraphPause' : active && status === 'paused' ? 'paragraphResume' : 'paragraphPlay')
  button.dataset.status = active ? status : 'idle'
  button.setAttribute('aria-pressed', String(active))
  button.setAttribute('aria-label', label)
  button.title = label
}
export function paragraphPositions(tops: number[], height: number, size = 26): { positions: number[]; trackHeight: number } {
  const trackHeight = Math.max(height, tops.length * size)
  const positions = tops.map(top => Math.max(0, Math.min(trackHeight - size, top)))
  for (let i = 1; i < positions.length; i++) positions[i] = Math.max(positions[i]!, positions[i - 1]! + size)
  for (let i = positions.length - 1; i >= 0; i--) positions[i] = Math.min(positions[i]!, trackHeight - (positions.length - i) * size)
  return { positions, trackHeight }
}
