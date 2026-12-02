import { t } from '@/shared/i18n'

export function demoDomainIssue(value) {
  const slug = value.trim()
  if (!/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(slug)) return t('auth.validation.domainFormat')
  const reserved = ['admin', 'api', 'auth', 'www', 'support', 'customer', 'merchant', 'everyday-studio']
  let tenants = []
  try { const parsed = JSON.parse(localStorage.getItem('smartomni.platform-demo.v1'))?.tenants; tenants = Array.isArray(parsed) ? parsed : [] } catch { /* Use the published demo addresses. */ }
  if (reserved.includes(slug) || tenants.some(tenant => tenant.domain?.split('.')[0] === slug)) return t('auth.validation.domainReserved')
  return ''
}
