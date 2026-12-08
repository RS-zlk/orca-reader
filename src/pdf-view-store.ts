import type { JsonValue } from 'orca/host'
import type { PdfView } from './protocol.ts'

const KEY = 'pdf-views:v1'
const validKey = (key: string) => /^pdf-\d+-[0-9a-f]+$/.test(key)
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function parsePdfView(value: unknown): PdfView | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const v = value as Record<string, unknown>
  if (v.zoomMode !== 'manual' && v.zoomMode !== 'fit-width' && v.zoomMode !== 'fit-page') return null
  if (![v.zoom, v.viewPage, v.pageOffsetRatio, v.scrollLeftRatio].every(n => typeof n === 'number' && Number.isFinite(n))) return null
  return { zoomMode: v.zoomMode, zoom: clamp(v.zoom as number, .5, 3), viewPage: Math.floor(clamp(v.viewPage as number, 1, 1000000)), pageOffsetRatio: clamp(v.pageOffsetRatio as number, 0, 1), scrollLeftRatio: clamp(v.scrollLeftRatio as number, 0, 1) }
}

type Entry = { docKey: string; view: PdfView }
export class PdfViewStore {
  private queue: Promise<void> = Promise.resolve()
  private storage: { get(key: string): Promise<JsonValue | null>; set(key: string, value: JsonValue): Promise<void> }
  constructor(storage: { get(key: string): Promise<JsonValue | null>; set(key: string, value: JsonValue): Promise<void> }) { this.storage = storage }
  private run<T>(fn: () => Promise<T>): Promise<T> {
    const result = this.queue.then(fn)
    this.queue = result.then(() => {}, () => {})
    return result
  }
  private async read(): Promise<Entry[]> {
    const raw = await this.storage.get(KEY)
    if (!Array.isArray(raw)) return []
    const entries: Entry[] = []
    for (const item of raw) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue
      const key = item.docKey, view = parsePdfView(item.view)
      if (typeof key === 'string' && validKey(key) && view && !entries.some(e => e.docKey === key)) entries.push({docKey:key, view})
    }
    return entries.slice(-50)
  }
  get(docKey: string): Promise<PdfView | null> {
    return this.run(async () => {
      if (!validKey(docKey)) return null
      const entries = await this.read(), index = entries.findIndex(e => e.docKey === docKey)
      if (index < 0) return null
      const [entry] = entries.splice(index, 1)
      entries.push(entry!)
      await this.storage.set(KEY, entries as unknown as JsonValue)
      return entry!.view
    })
  }
  save(docKey: string, input: unknown): Promise<void> {
    return this.run(async () => {
      const view = parsePdfView(input)
      if (!validKey(docKey) || !view) throw new Error('Invalid PDF view')
      const entries = (await this.read()).filter(e => e.docKey !== docKey)
      entries.push({docKey, view})
      await this.storage.set(KEY, entries.slice(-50) as unknown as JsonValue)
    })
  }
}
