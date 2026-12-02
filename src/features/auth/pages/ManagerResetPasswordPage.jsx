import { useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { AuthLayout } from '../components/AuthLayout'
import { getDemoSession, signOutDemo } from '../lib/demoSession'
import { requestAccountDemoReset, resetManagerDemoPassword } from '../lib/managerDemoReset'
import styles from '@/features/portal/OwnerWorkspace.module.css'
import { apiMode } from '@/services/api/config'
import ApiResetPassword from './ApiResetPassword'

export default function ManagerResetPasswordPage() {
  return apiMode ? <ApiResetPassword /> : <DemoResetPassword />
}

function DemoResetPassword() {
  const { t } = useI18n()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const accountType = ['owner', 'admin'].includes(params.get('account')) ? params.get('account') : 'manager'
  const label = t(`auth.managerResetPassword.roles.${accountType}`)
  const role = { owner: 'TENANT_OWNER', admin: 'SUPER_ADMIN', manager: 'TENANT_MANAGER' }[accountType]
  const token = params.get('token')
  const [email, setEmail] = useState(location.state?.email || '')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [previewToken, setPreviewToken] = useState(null)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  function submit(event) {
    event.preventDefault()
    setError('')
    if (!token) { setPreviewToken(requestAccountDemoReset(email, role)); return }
    try {
      const accountId = resetManagerDemoPassword(token, password, confirmation)
      if (getDemoSession()?.id === accountId) signOutDemo()
      setPassword(''); setConfirmation(''); setDone(true)
    } catch (failure) { setPassword(''); setConfirmation(''); setError(failure.message) }
  }
  return <AuthLayout showBackLink={false} footer={<Link to="/auth/login">{t('auth.common.backToSignIn')}</Link>}><div className={styles.page}><div className={styles.heading}><h1>{done ? t('auth.managerResetPassword.doneTitle') : token ? t('auth.managerResetPassword.setNewTitle', { label }) : t('auth.managerResetPassword.resetTitle', { label })}</h1><p>{t('auth.managerResetPassword.subtitle', { label: label.toLowerCase() })}</p></div>
    {done ? <p role="status">{t('auth.managerResetPassword.doneMessage')}</p> : <form className={styles.form} onSubmit={submit}>{token ? <><label className={styles.field}>{t('auth.apiResetPassword.newPassword')}<input required type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} /></label><label className={styles.field}>{t('auth.apiResetPassword.confirmNewPassword')}<input required type="password" autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)} /></label></> : <><label className={styles.field}>{t('auth.managerResetPassword.accountType')}<select value={accountType} onChange={event => { setParams({ account: event.target.value }); setPreviewToken(null); setError(''); setEmail('') }}><option value="manager">{t('auth.managerResetPassword.roleOptions.manager')}</option><option value="owner">{t('auth.managerResetPassword.roleOptions.owner')}</option><option value="admin">{t('auth.managerResetPassword.roleOptions.admin')}</option></select></label><label className={styles.field}>{t('auth.managerResetPassword.roleEmail', { label })}<input required type="email" autoComplete="email" value={email} onChange={event => { setEmail(event.target.value); setPreviewToken(null) }} /></label></>}{error && <p role="alert" className={styles.error}>{error}</p>}<div className={styles.actions}><Button type="submit">{token ? t('auth.managerResetPassword.updateDemoPassword') : t('auth.managerResetPassword.requestDemoReset')}</Button></div></form>}
    {!token && <p role="status">{previewToken ? t('auth.managerResetPassword.eligibleNotice', { label }) : t('auth.managerResetPassword.noEmailSent')}</p>}
    {!token && previewToken && <Button variant="outline" onClick={() => { setParams({ token: previewToken, account: accountType }); setPreviewToken(null); setError('') }}>{t('auth.managerResetPassword.openDemoLink')}</Button>}
    {token && !done && <Button variant="secondary" onClick={() => { setParams({ account: accountType }); setError(''); setPassword(''); setConfirmation('') }}>{t('auth.managerResetPassword.requestNewLink')}</Button>}
  </div></AuthLayout>
}
