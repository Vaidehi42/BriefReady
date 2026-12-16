'use client'

import { makeSourceId, shortSourceTitle, type SourceRecord, type SourceType } from './source-types'

export const SUPPORTED_SOURCE_EXTENSIONS = ['.pdf', '.docx', '.eml']
export const MAX_SOURCE_BYTES = 10 * 1024 * 1024

export function detectSourceTypeFromName(name: string): SourceType | null {
  const lower = name.toLowerCase()
  if (lower.endsWith('.pdf')) return 'pdf'
  if (lower.endsWith('.docx')) return 'docx'
  if (lower.endsWith('.eml')) return 'email'
  if (lower.endsWith('.txt')) return 'text'
  return null
}

export function parseEml(raw: string, fallbackName: string): { name: string; content: string } {
  const normalized = raw.replace(/\r\n?/g, '\n')
  const headerEnd = normalized.indexOf('\n\n')
  const headerBlock = headerEnd >= 0 ? normalized.slice(0, headerEnd) : ''
  let body = headerEnd >= 0 ? normalized.slice(headerEnd + 2) : normalized
  const headers: Record<string, string> = {}
  let currentKey = ''
  for (const line of headerBlock.split('\n')) {
    if (/^\s/.test(line) && currentKey) {
      headers[currentKey] = `${headers[currentKey]} ${line.trim()}`
      continue
    }
    const match = /^([A-Za-z-]+):\s*(.*)$/.exec(line)
    if (match) {
      currentKey = match[1].toLowerCase()
      headers[currentKey] = match[2].trim()
    }
  }
  const encoding = (headers['content-transfer-encoding'] ?? '').toLowerCase()
  try {
    if (encoding.includes('base64')) {
      const binary = atob(body.replace(/\s+/g, ''))
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
      body = new TextDecoder('utf-8').decode(bytes)
    } else if (encoding.includes('quoted-printable')) {
      body = body
        .replace(/=\n/g, '')
        .replace(/=([0-9A-Fa-f]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    }
  } catch {
    // keep raw body if decoding fails
  }
  const bodyText = body.trim()
  const subject = headers.subject?.trim()
  const from = headers.from?.trim()
  const meta = [
    subject ? `Subject: ${subject}` : '',
    from ? `From: ${from}` : '',
    headers.to ? `To: ${headers.to}` : '',
    headers.date ? `Date: ${headers.date}` : '',
  ].filter(Boolean)
  const content = `${meta.length ? `${meta.join('\n')}\n\n` : ''}${bodyText}`.trim()
  return {
    name: shortSourceTitle(subject || fallbackName || 'Client email', 'email', content),
    content,
  }
}

export async function extractSourceFile(file: File): Promise<SourceRecord> {
  const type = detectSourceTypeFromName(file.name)
  const base: SourceRecord = {
    id: makeSourceId(),
    name: file.name,
    type: type ?? 'text',
    content: '',
    createdAt: new Date().toISOString(),
    status: 'processing',
    sizeBytes: file.size,
    linkedRequirementIds: [],
  }
  if (!type || !SUPPORTED_SOURCE_EXTENSIONS.includes(`.${file.name.split('.').pop()?.toLowerCase() ?? ''}`) && type !== 'email') {
    if (type === null) {
      return { ...base, status: 'error', error: 'Unsupported file type. Use PDF, DOCX, or EML.' }
    }
  }
  if (file.size === 0) {
    return { ...base, status: 'error', error: 'This file is empty.' }
  }
  if (file.size > MAX_SOURCE_BYTES) {
    return { ...base, status: 'error', error: 'This file is larger than 10 MB.' }
  }
  if (file.name.toLowerCase().endsWith('.eml')) {
    try {
      const raw = await file.text()
      const parsed = parseEml(raw, file.name.replace(/\.eml$/i, ''))
      if (!parsed.content.trim()) {
        return { ...base, status: 'error', error: 'The email file has no readable content.' }
      }
      return { ...base, type: 'email', name: parsed.name, content: parsed.content, status: 'ready' }
    } catch {
      return { ...base, status: 'error', error: 'Could not read this email file.' }
    }
  }
  try {
    const form = new FormData()
    form.append('file', file)
    const response = await fetch('/api/extract', { method: 'POST', body: form })
    const body = (await response.json()) as {
      detail?: string
      type?: SourceType
      content?: string
      name?: string
    }
    if (!response.ok) {
      return { ...base, status: 'error', error: body.detail ?? 'Text extraction failed.' }
    }
    if (!body.content || !body.content.trim()) {
      return { ...base, status: 'error', error: 'No readable text was found in this file.' }
    }
    return {
      ...base,
      type: body.type ?? base.type,
      name: file.name,
      content: body.content,
      status: 'ready',
    }
  } catch (error) {
    return {
      ...base,
      status: 'error',
      error: error instanceof Error ? error.message : 'Text extraction failed.',
    }
  }
}

export function sourceTypeLabel(type: SourceType): string {
  switch (type) {
    case 'pdf':
      return 'PDF'
    case 'docx':
      return 'DOCX'
    case 'email':
      return 'Email'
    default:
      return 'Text'
  }
}
