import { t } from '@/shared/i18n'

// Translate presentation labels only; API values and identifiers retain their original codes.
export function adminCode(value) {
  if (value == null || value === '') return '—'
  const key = `admin.codes.${value}`
  const label = t(key)
  return label === key ? value : label
}
