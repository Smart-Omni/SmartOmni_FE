export function subscriptionExpiry(periodEnd, now) {
  if (typeof periodEnd !== 'string' || !periodEnd.trim()) return null
  const value = periodEnd.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const end = Date.parse(`${value}T00:00:00Z`)
    if (!Number.isFinite(end) || new Date(end).toISOString().slice(0, 10) !== value) return null
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now).map(part => [part.type, part.value]))
    const today = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day))
    const days = Math.round((end - today) / 86400000)
    return { kind: 'date', days: Math.max(0, days), expired: days < 0, today: days === 0 }
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null
  const end = Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}+07:00`)
  if (!Number.isFinite(end)) return null
  const seconds = Math.max(0, Math.ceil((end - now) / 1000))
  return { kind: 'time', expired: seconds === 0, days: Math.floor(seconds / 86400), hours: Math.floor(seconds / 3600) % 24, minutes: Math.floor(seconds / 60) % 60, seconds: seconds % 60 }
}
