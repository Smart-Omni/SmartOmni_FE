import { useId, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { authApi } from '@/services/api/auth'
import { clearApiSession } from '@/services/api/session'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { AuthLayout } from '../components/AuthLayout'
import { Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiAction } from '@/features/integration/apiHelpers'
import styles from '../components/AuthForm.module.css'
import pageStyles from './ApiResetPassword.module.css'

export default function ApiResetPassword() {
  const { t } = useI18n()
  const id = useId()
  const [params] = useSearchParams()
  const location = useLocation()
  const token = params.get('token')
  const [email, setEmail] = useState(location.state?.email || '')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [done, setDone] = useState(false)
  const action = useApiAction()
  function submit(event) {
    event.preventDefault()
    action.run(async () => {
      if (!token) return authApi.forgotPassword(email.trim())
      if (password !== confirmation) throw new Error(t('auth.apiResetPassword.passwordsMismatch'))
      await authApi.resetPassword(token, password, confirmation)
      clearApiSession(); setPassword(''); setConfirmation('')
    }, token ? t('auth.apiResetPassword.updatedSuccess') : t('auth.apiResetPassword.requestedSuccess'), () => setDone(true))
  }
  return <AuthLayout formCardClassName={pageStyles.card} footer={<Link to="/auth/login">{t('auth.common.backToSignIn')}</Link>}>
    <div className={styles.container}>
      <div className={styles.intro}><h1>{token ? t('auth.apiResetPassword.setNewTitle') : t('auth.apiResetPassword.resetTitle')}</h1></div>
      {!done && <form className={styles.loginForm} onSubmit={submit}>
        {token ? <>
          <div className={styles.field}>
            <label htmlFor={`${id}-password`}>{t('auth.apiResetPassword.newPassword')}</label>
            <input id={`${id}-password`} className={styles.input} required minLength={6} maxLength={100} type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} />
          </div>
          <div className={styles.field}>
            <label htmlFor={`${id}-confirmation`}>{t('auth.apiResetPassword.confirmNewPassword')}</label>
            <input id={`${id}-confirmation`} className={styles.input} required minLength={6} maxLength={100} type="password" autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)} />
          </div>
        </> : <div className={styles.field}>
          <label htmlFor={`${id}-email`}>{t('auth.common.emailAddress')}</label>
          <input id={`${id}-email`} className={styles.input} required type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder={t('auth.common.emailPlaceholder')} value={email} onChange={event => setEmail(event.target.value)} />
        </div>}
        <div className={styles.actions}><Button className={styles.submit} type="submit" disabled={action.busy}>{action.busy ? t('auth.common.submitting') : token ? t('auth.apiResetPassword.updatePassword') : t('auth.apiResetPassword.requestReset')}</Button></div>
      </form>}
      <Feedback value={action.feedback} />
    </div>
  </AuthLayout>
}
