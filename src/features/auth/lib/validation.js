import { t } from '@/shared/i18n'
import { demoDomainIssue } from './demoDomain'

export function validateField(name, value, values = {}) {
  const missing = name === 'password' || name === 'confirmPassword' ? !value : !value.trim()
  if (missing) return t('auth.validation.missing', { field: t(`auth.validation.fields.${name}`) })
  if (name === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return t('auth.validation.invalidEmail')
  if (name === 'confirmPassword' && value !== values.password) return t('auth.validation.passwordMismatch')
  if (name === 'targetDomain') return demoDomainIssue(value)
  // Never transform passwords or invent a password complexity policy.
  return ''
}
