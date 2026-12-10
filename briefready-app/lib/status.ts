export type Status = 'confirmed' | 'unclear' | 'missing' | 'suggested'

export const STATUS_ORDER: Status[] = ['confirmed', 'unclear', 'missing', 'suggested']

export const STATUS_META: Record<
  Status,
  { label: string; dot: string; text: string; soft: string; border: string; bar: string; stroke: string; summary: string }
> = {
  confirmed: {
    label: 'Confirmed',
    dot: 'bg-confirmed',
    text: 'text-confirmed',
    soft: 'bg-confirmed/10',
    border: 'border-confirmed/40',
    bar: 'bg-confirmed',
    stroke: 'stroke-confirmed',
    summary: 'Supported by verified evidence from the original request.',
  },
  unclear: {
    label: 'Unclear',
    dot: 'bg-unclear',
    text: 'text-unclear',
    soft: 'bg-unclear/10',
    border: 'border-unclear/40',
    bar: 'bg-unclear',
    stroke: 'stroke-unclear',
    summary: 'Ambiguous, incomplete or insufficiently supported information.',
  },
  missing: {
    label: 'Missing',
    dot: 'bg-missing',
    text: 'text-missing',
    soft: 'bg-missing/10',
    border: 'border-missing/40',
    bar: 'bg-missing',
    stroke: 'stroke-missing',
    summary: 'Important project information not provided.',
  },
  suggested: {
    label: 'Suggested',
    dot: 'bg-suggested',
    text: 'text-suggested',
    soft: 'bg-suggested/10',
    border: 'border-suggested/40',
    bar: 'bg-suggested',
    stroke: 'stroke-suggested',
    summary: 'AI-generated recommendations that are not confirmed facts.',
  },
}
