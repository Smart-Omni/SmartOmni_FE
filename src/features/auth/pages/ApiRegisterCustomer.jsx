import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { authApi } from '@/services/api/auth'
import { ApiError } from '@/services/api/client'
import { linkedShopSubdomain } from '@/services/api/storefront'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { AuthLayout } from '../components/AuthLayout'
import { Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiAction } from '@/features/integration/apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

export default function ApiRegisterCustomer() {
  const { t } = useI18n()
  const [params] = useSearchParams()
  const [draft, setDraft] = useState({ full_name: '', email: '', phone: '', password: '', confirmation: '' })
  const [emailTaken, setEmailTaken] = useState(false)
  const navigate = useNavigate()
  const linkedShop = linkedShopSubdomain(params)
  const loginLink = `/auth/login?account=customer${linkedShop ? `&subdomain=${linkedShop}` : ''}`
  const action = useApiAction()
  function submit(event) {
    event.preventDefault()
    setEmailTaken(false)
    action.run(async () => {
      if (draft.password !== draft.confirmation) throw new Error(t('auth.apiRegisterCustomer.passwordsMismatch'))
      // One account for every shop: the shop being visited (host, or a ?subdomain= link) is joined automatically.
      try {
        return await authApi.register({ full_name: draft.full_name.trim(), email: draft.email.trim().toLowerCase(), phone: draft.phone.trim(), subdomain: linkedShop || undefined, password: draft.password })
      } catch (error) {
        // One SmartOmni account works in every shop: an existing email signs in instead.
        if (error instanceof ApiError && error.code === 'EMAIL_ALREADY_EXISTS') {
          setEmailTaken(true)
          throw new Error(t('auth.apiRegisterCustomer.emailExists'), { cause: error })
        }
        throw error
      }
    }, t('auth.apiRegisterCustomer.createdSuccess'), () => navigate('/customer/profile', { replace: true }))
  }
  return <AuthLayout showBackLink={false} footer={<Link to={loginLink}>{t('auth.apiRegisterCustomer.alreadyHaveAccount')}</Link>}><div className={styles.page}><h1>{t('auth.apiRegisterCustomer.title')}</h1><form className={styles.form} onSubmit={submit}>
    {[
      ['full_name', t('auth.common.fullName'), 'text', 100, 'name'], ['email', t('auth.common.emailAddress'), 'email', 254, 'email'],
      ['phone', t('auth.apiRegisterCustomer.phoneOptional'), 'tel', 50, 'tel'],
      ['password', t('auth.common.password'), 'password', 100, 'new-password'], ['confirmation', t('auth.common.confirmPassword'), 'password', 100, 'new-password'],
    ].map(([name, label, type, maxLength, autoComplete]) => <label className={styles.field} key={name}>{label}<input name={name} type={type} required={name !== 'phone'} minLength={type === 'password' ? 6 : undefined} maxLength={maxLength} autoComplete={autoComplete} disabled={action.busy} value={draft[name]} onChange={event => setDraft({ ...draft, [name]: event.target.value })} /></label>)}
    <Button type="submit" disabled={action.busy}>{action.busy ? t('auth.common.creating') : t('auth.apiRegisterCustomer.submit')}</Button><Feedback value={action.feedback} />{emailTaken && <Link to={loginLink} state={{ email: draft.email.trim().toLowerCase() }}>{t('auth.apiRegisterCustomer.signInInstead')}</Link>}
  </form></div></AuthLayout>
}
