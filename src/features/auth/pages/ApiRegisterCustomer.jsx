import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { authApi } from '@/services/api/auth'
import { tenantSubdomainFromHost, validSubdomain } from '@/services/api/storefront'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { AuthLayout } from '../components/AuthLayout'
import { Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiAction } from '@/features/integration/apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

export default function ApiRegisterCustomer() {
  const { t } = useI18n()
  const [params] = useSearchParams()
  const hostTenant = tenantSubdomainFromHost(window.location.hostname)
  const [draft, setDraft] = useState({ full_name: '', email: '', phone: '', subdomain: params.get('subdomain') || hostTenant || '', password: '', confirmation: '' })
  const navigate = useNavigate()
  const action = useApiAction()
  function submit(event) {
    event.preventDefault()
    action.run(async () => {
      if (draft.password !== draft.confirmation) throw new Error(t('auth.apiRegisterCustomer.passwordsMismatch'))
      const subdomain = draft.subdomain.trim().toLowerCase()
      if (!validSubdomain(subdomain)) throw new Error(t('auth.apiRegisterCustomer.invalidSubdomain'))
      return authApi.register({ full_name: draft.full_name.trim(), email: draft.email.trim().toLowerCase(), phone: draft.phone.trim(), subdomain, password: draft.password })
    }, t('auth.apiRegisterCustomer.createdSuccess'), () => navigate('/customer/profile', { replace: true }))
  }
  return <AuthLayout showBackLink={false} footer={<Link to="/auth/login?account=customer">{t('auth.apiRegisterCustomer.alreadyHaveAccount')}</Link>}><div className={styles.page}><h1>{t('auth.apiRegisterCustomer.title')}</h1><form className={styles.form} onSubmit={submit}>
    {[
      ['full_name', t('auth.common.fullName'), 'text', 100, 'name'], ['email', t('auth.common.emailAddress'), 'email', 254, 'email'],
      ['phone', t('auth.apiRegisterCustomer.phoneOptional'), 'tel', 50, 'tel'], ['subdomain', t('auth.common.storeSubdomain'), 'text', 30, 'off'],
      ['password', t('auth.common.password'), 'password', 100, 'new-password'], ['confirmation', t('auth.common.confirmPassword'), 'password', 100, 'new-password'],
    ].map(([name, label, type, maxLength, autoComplete]) => <label className={styles.field} key={name}>{label}<input name={name} type={type} required={name !== 'phone'} minLength={type === 'password' ? 6 : undefined} maxLength={maxLength} autoComplete={autoComplete} disabled={action.busy} value={draft[name]} onChange={event => setDraft({ ...draft, [name]: event.target.value })} /></label>)}
    <Button type="submit" disabled={action.busy}>{action.busy ? t('auth.common.creating') : t('auth.apiRegisterCustomer.submit')}</Button><Feedback value={action.feedback} />
  </form></div></AuthLayout>
}
