import { NextResponse } from 'next/server'
import { ExtractionError, extractDocx, extractPdf } from '@/server/extract-files'

export const runtime = 'nodejs'

const MAX_BYTES = 10 * 1024 * 1024

export async function POST(request: Request) {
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
    return NextResponse.json({ detail: 'This file is larger than 10 MB.' }, { status: 413 })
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
