/** Match the PDF editor's original sampled FNV-1a key, including overlapping windows. */
export function docKeyForPdfBytes(bytes: Uint8Array): string {
  let hash = 2166136261
  const feed = (value: number): void => { hash = Math.imul(hash ^ value, 16777619) }
  for (let i = 0; i < Math.min(1024, bytes.length); i++) feed(bytes[i]!)
  for (let i = Math.max(0, Math.floor(bytes.length / 2) - 512); i < Math.min(bytes.length, Math.floor(bytes.length / 2) + 512); i++) feed(bytes[i]!)
  for (let i = Math.max(1024, bytes.length - 1024); i < bytes.length; i++) feed(bytes[i]!)
  return `pdf-${bytes.length}-${(hash >>> 0).toString(16)}`
}

export function docKeyForText(rawText: string): string {
  const text = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193)
  return `md:${text.length.toString(36)}:${(hash >>> 0).toString(36)}`
}
