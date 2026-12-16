export interface ExtractedDocument {
  type: 'pdf' | 'docx'
  content: string
  pages: Array<{ page: number; text: string }>
  paragraphs: string[]
}

export class ExtractionError extends Error {
  status: number
  constructor(message: string, status = 422) {
    super(message)
    this.name = 'ExtractionError'
    this.status = status
  }
}

export async function extractPdf(buffer: Buffer): Promise<ExtractedDocument> {
  let pdfjs: typeof import('pdfjs-dist/legacy/build/pdf.mjs')
  try {
    pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  } catch {
    throw new ExtractionError('PDF text extraction is unavailable on this server.', 500)
  }
  try {
    const task = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useWorkerFetch: false,
      isEvalSupported: false,
      useSystemFonts: false,
      disableFontFace: true,
      verbosity: 0,
    })
    const doc = await task.promise
    const pages: Array<{ page: number; text: string }> = []
    const maxPages = Math.min(doc.numPages, 200)
    for (let pageNumber = 1; pageNumber <= maxPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber)
      const content = await page.getTextContent()
      const lines: string[] = []
      let currentLine = ''
      for (const item of content.items as Array<{ str?: string; hasEOL?: boolean }>) {
        if (typeof item.str !== 'string') continue
        currentLine += item.str
        if (item.hasEOL) {
          lines.push(currentLine.trim())
          currentLine = ''
        }
      }
      if (currentLine.trim()) lines.push(currentLine.trim())
      const joined: string[] = []
      for (const rawLine of lines.map((line) => line.trim()).filter(Boolean)) {
        const prev = joined[joined.length - 1]
        const isWrapped = Boolean(prev) && !/[.!?:;]$/.test(prev) && /^[a-z(]/.test(rawLine) && !/^[•\-*]\s/.test(rawLine)
        if (isWrapped) {
          joined[joined.length - 1] = /[A-Za-z]-$/.test(prev) ? prev.slice(0, -1) + rawLine : `${prev} ${rawLine}`
        } else {
          joined.push(rawLine)
        }
      }
      const text = joined.join('\n').trim()
      if (text) pages.push({ page: pageNumber, text })
    }
    await doc.destroy()
    if (pages.length === 0) {
      throw new ExtractionError(
        'This PDF has no extractable text. It may be a scanned document. Scanned PDFs are not supported.',
      )
    }
    const content = pages.map((p) => `[Page ${p.page}]\n${p.text}`).join('\n\n')
    return { type: 'pdf', content, pages, paragraphs: [] }
  } catch (error) {
    if (error instanceof ExtractionError) throw error
    throw new ExtractionError(
      `Could not read this PDF. The file may be corrupt or password protected. (${error instanceof Error ? error.message : 'unknown error'})`,
    )
  }
}

export async function extractDocx(buffer: Buffer): Promise<ExtractedDocument> {
  try {
    const mammoth = await import('mammoth')
    const result = await mammoth.extractRawText({ buffer })
    const paragraphs = result.value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
    if (paragraphs.length === 0) {
      throw new ExtractionError('This DOCX file has no readable text.')
    }
    const content = paragraphs
      .map((paragraph, index) => `[Paragraph ${index + 1}]\n${paragraph}`)
      .join('\n\n')
    return { type: 'docx', content, pages: [], paragraphs }
  } catch (error) {
    if (error instanceof ExtractionError) throw error
    throw new ExtractionError(
      `Could not read this DOCX file. The file may be corrupt. (${error instanceof Error ? error.message : 'unknown error'})`,
    )
  }
}
