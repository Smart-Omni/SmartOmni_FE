import { useId, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Info } from 'lucide-react'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { PasswordField } from './PasswordField'
import { GoogleContinue } from './GoogleContinue'
import { validateField } from '../lib/validation'
import { signInDemo } from '../lib/demoSession'
import { linkedShopSubdomain } from '@/services/api/storefront'
import { useDemoSession } from '../hooks/useDemoSession'
import styles from './AuthForm.module.css'
import { customerByEmail } from '@/features/customer/customerStore'
import { demoAccounts } from '../data/demoAccounts'
import { apiMode } from '@/services/api/config'

export function AuthForm() {
  const { t } = useI18n()
  const id = useId()
  const session = useDemoSession()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  function destination(account) {
    if (apiMode) {
      if (['shopee', 'tiktok', 'tiktok-shop'].some(provider => location.state?.returnTo?.startsWith(`/merchant/channels/${provider}/callback?`))) return location.state.returnTo
      if (account.role === 'TENANT_MANAGER' && !account.tenantId) return '/merchant/invitations'
      return account.role === 'SUPER_ADMIN' ? '/admin/tenants' : account.role === 'CUSTOMER' ? '/customer/profile' : '/merchant/shops'
    }
    return account.role === 'CUSTOMER' ? '/store/everyday-studio' : account.role === 'SUPER_ADMIN' ? '/admin' : account.role === 'TENANT_OWNER' && params.get('setup') === '1' ? '/merchant/setup/plan' : '/merchant/dashboard'
  }
  const [values, setValues] = useState({ email: location.state?.email || '', password: '' })
  const [errors, setErrors] = useState({})
  const [touched, setTouched] = useState({})
  const [submitted, setSubmitted] = useState(false)
  const [notice, setNotice] = useState('')
  const [needsVerification, setNeedsVerification] = useState(false)
  const [busy, setBusy] = useState(false)
  function resetPassword() {
    if (apiMode) { navigate('/auth/reset-password', { state: { email: values.email } }); return }
    const account = demoAccounts.find(item => item.email === values.email.trim().toLowerCase())
    const type = account?.role === 'SUPER_ADMIN' ? 'admin' : account?.role === 'TENANT_OWNER' ? 'owner' : 'manager'
    navigate(params.get('account') === 'customer' || customerByEmail(values.email) ? '/customer/reset-password' : `/auth/reset-password?account=${type}`, { state: { email: values.email } })
  }

  function change(event) {
    const { name, value } = event.target
    setValues(current => ({ ...current, [name]: value }))
    setNotice('')
    setNeedsVerification(false)
    if (touched[name] || submitted) setErrors(current => ({ ...current, [name]: validateField(name, value) }))
  }

  function blur(event) {
    const { name, value } = event.target
    setTouched(current => ({ ...current, [name]: true }))
    setErrors(current => ({ ...current, [name]: validateField(name, value) }))
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const nextErrors = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, validateField(name, value)]))
    setSubmitted(true)
    setErrors(nextErrors)
    setNotice('')
    const invalidField = Object.keys(nextErrors).find(name => nextErrors[name])
    if (invalidField) {
      event.currentTarget.elements.namedItem(invalidField)?.focus()
      return
    }
    setBusy(true)
    const result = await signInDemo(values.email, values.password, linkedShopSubdomain(params))
    setBusy(false)
    if (result.error) {
      setNotice(result.error)
      setNeedsVerification(Boolean(result.needsVerification))
      return
    }
    setValues({ email: '', password: '' })
    setNotice(t('auth.login.signedInAs', { role: result.account.roleLabel }))
    navigate(destination(result.account), { replace: true })
  }

  if (session) return <Navigate to={destination(session)} replace />

  return <div className={styles.container}>
    <div className={styles.intro}>
      <p className={styles.eyebrow}>{t('auth.login.eyebrow')}</p>
      <h1>{t('auth.login.title')}</h1>
      <p className={styles.subtitle}>{params.get('setup') === '1' ? t('auth.login.subtitleSetup') : t('auth.login.subtitleDefault')}</p>
    </div>
    <form className={styles.loginForm} noValidate onSubmit={submit} aria-label={t('auth.login.formAria')}>
      <div className={styles.field}>
        <label htmlFor={`${id}-email`}>{t('auth.common.emailAddress')}</label>
        <input id={`${id}-email`} name="email" type="email" required autoComplete="email"
          autoCapitalize="none" spellCheck={false} value={values.email} onChange={change} onBlur={blur}
          placeholder={t('auth.common.emailPlaceholder')} className={styles.input}
          aria-invalid={Boolean(errors.email)} aria-describedby={`${id}-email-error`} />
        <p id={`${id}-email-error`} className={styles.error} aria-live="polite">{errors.email || ''}</p>
      </div>
      <PasswordField id={`${id}-password`} value={values.password} onChange={change} onBlur={blur}
        error={errors.password} autoComplete="current-password" />
      <div className={styles.actions}>
        <Button type="button" variant="link" size="sm" className={styles.forgot} onClick={resetPassword}>{t('auth.login.forgotPassword')}</Button>
        <Button type="submit" disabled={busy} className={styles.submit}>{busy ? t('auth.login.signingIn') : t('auth.common.signIn')}</Button>
      </div>
      <GoogleContinue onContinue={() => setNotice(t('auth.google.notConnectedSignIn'))} />
      <div className={styles.notice} role="status" aria-live="polite" aria-atomic="true">
        {notice && <div className={styles.noticeContent}><Info size={18} aria-hidden="true" /><p>{notice}</p></div>}
        {needsVerification && <Link to="/customer/verify-email" state={{ email: values.email }}>{t('auth.login.verifyEmailLink')}</Link>}
      </div>
    </form>
  </div>
}

