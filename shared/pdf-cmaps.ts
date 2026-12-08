/** Loads the packaged PDF.js binary CMaps from ASCII text resources. */
export class TextCMapReaderFactory {
  private readonly baseUrl: string | null
  private readonly isCompressed: boolean

  constructor({ baseUrl = null, isCompressed = true }: { baseUrl?: string | null; isCompressed?: boolean } = {}) {
    this.baseUrl = baseUrl
    this.isCompressed = isCompressed
  }

  async fetch({ name }: { name: string }): Promise<{ cMapData: Uint8Array; isCompressed: boolean }> {
    if (!this.baseUrl || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(this.baseUrl)) throw new Error('A local relative CMap base URL is required')
    if (!this.isCompressed) throw new Error('Only packed CMaps are supported')
    if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw new Error('Invalid CMap name')
    const url = `${this.baseUrl}${name}.txt`
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Unable to load CMap at ${url}: HTTP ${response.status}`)
    const text = await response.text()
    const decoded = atob(text)
    return { cMapData: Uint8Array.from(decoded, char => char.charCodeAt(0)), isCompressed: true }
  }
}
