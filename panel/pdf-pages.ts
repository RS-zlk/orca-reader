import type { PDFPageProxy, TextItem } from 'pdfjs-dist/types/src/display/api.js'
import { extractSingleColumnChinesePage, type PdfTextItemLike } from '../editor/pdf/pdf-text.ts'
import type { PlayableSentence } from '../shared/audio-player.ts'

export interface RawPdfPage {
  pageNumber: number
  pageHeight: number
  pageBottom: number
  items: PdfTextItemLike[]
}

export async function readRawPdfPage(page: Pick<PDFPageProxy, 'view' | 'getTextContent'>, pageNumber: number): Promise<RawPdfPage> {
  const content = await page.getTextContent()
  const items: PdfTextItemLike[] = content.items.map((item) =>
    'str' in item ? (item as TextItem) : { str: '', transform: [1, 0, 0, 1, 0, 0], width: 0, height: 0 }
  )
  const pageBottom = page.view[1] ?? 0
  return { pageNumber, pageBottom, pageHeight: (page.view[3] ?? 0) - pageBottom, items }
}

export function buildPdfSentencesFromPages(
  rawPages: RawPdfPage[],
  filterHeaderFooter: boolean
): { sentences: PlayableSentence[]; pageStartIndices: Map<number, number> } {
  const sentences: PlayableSentence[] = []
  const pageStartIndices = new Map<number, number>()
  for (const page of rawPages) {
    const result = extractSingleColumnChinesePage(page.items, {
      pageNumber: page.pageNumber,
      pageHeight: page.pageHeight,
      pageBottom: page.pageBottom,
      filterHeaderFooter
    })
    for (const sentence of result.sentences) {
      if (!pageStartIndices.has(page.pageNumber)) pageStartIndices.set(page.pageNumber, sentences.length)
      sentences.push({ id: sentences.length, text: sentence.text, page: page.pageNumber })
    }
  }
  return { sentences, pageStartIndices }
}
