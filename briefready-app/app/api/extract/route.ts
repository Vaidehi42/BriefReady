import { NextResponse } from 'next/server'
import { ExtractionError, extractDocx, extractPdf } from '@/server/extract-files'
import { checkRateLimit } from '@/server/rate-limit'

export const runtime = 'nodejs'

const MAX_BYTES = 4 * 1024 * 1024
const MAX_PDF_PAGES = 50
const MAX_TEXT_CHARS = 60_000

export async function POST(request: Request) {
  const rl = checkRateLimit(request, 'extract', 5, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { detail: `Too many requests. Please try again in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    )
  }
  const declared = Number(request.headers.get('content-length') ?? 0)
  if (declared > MAX_BYTES + 100_000) {
    return NextResponse.json({ detail: 'This file is larger than 4 MB.' }, { status: 413 })
  }
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ detail: 'Upload a PDF or DOCX file.' }, { status: 400 })
  }
  const file = form.get('file')
  if (!(file instanceof File)) {
    return NextResponse.json({ detail: 'Upload a PDF or DOCX file.' }, { status: 400 })
  }
  if (file.size === 0) {
    return NextResponse.json({ detail: 'This file is empty.' }, { status: 422 })
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ detail: 'This file is larger than 4 MB.' }, { status: 413 })
  }
  const lower = file.name.toLowerCase()
  if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
    return NextResponse.json(
      { detail: 'Unsupported file type. Upload a PDF or DOCX file, or add a text or email source.' },
      { status: 415 },
    )
  }
  try {
    const buffer = Buffer.from(await file.arrayBuffer())
    if (buffer.length < 4) {
      return NextResponse.json({ detail: 'This file is corrupt or too small to read.' }, { status: 422 })
    }
    const extracted = lower.endsWith('.pdf') ? await extractPdf(buffer) : await extractDocx(buffer)
    if (lower.endsWith('.pdf') && extracted.pages.length > MAX_PDF_PAGES) {
      return NextResponse.json(
        { detail: `This PDF has ${extracted.pages.length} pages (maximum ${MAX_PDF_PAGES}).` },
        { status: 422 },
      )
    }
    if (extracted.content.length > MAX_TEXT_CHARS) {
      return NextResponse.json(
        { detail: `Extracted text exceeds ${MAX_TEXT_CHARS.toLocaleString()} characters.` },
        { status: 422 },
      )
    }
    return NextResponse.json({
      type: extracted.type,
      name: file.name,
      content: extracted.content,
      pages: extracted.pages.length,
      paragraphs: extracted.paragraphs.length,
    })
  } catch (error) {
    if (error instanceof ExtractionError) {
      return NextResponse.json({ detail: error.message }, { status: error.status })
    }
    return NextResponse.json({ detail: 'Text extraction failed.' }, { status: 500 })
  }
}
