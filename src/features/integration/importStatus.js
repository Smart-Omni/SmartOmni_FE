export function importStatusLabel(status, t) {
  const code = String(status || '').toUpperCase()
  return ['COMPLETED', 'COMPLETED_WITH_ERRORS', 'SUCCESS', 'SUCCEEDED', 'FAILED', 'RUNNING', 'QUEUED', 'PROCESSING', 'IN_PROGRESS', 'PARTIAL', 'STOPPED_SKU_LIMIT'].includes(code) ? t('channels.history.statuses.' + code) : status || '—'
}
