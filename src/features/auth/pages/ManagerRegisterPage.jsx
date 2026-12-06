import { useEffect, useId, useRef, useState } from 'react'
import { ArrowLeft, Check, Info, Mail, Users } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { apiMode } from '@/services/api/config'
import { authApi } from '@/services/api/auth'
import { AuthLayout } from '../components/AuthLayout'
import { FormField } from '../components/FormField'
import { GoogleContinue } from '../components/GoogleContinue'
import { PasswordField } from '../components/PasswordField'
import { useValidatedForm } from '../hooks/useValidatedForm'
import styles from '../components/AuthForm.module.css'
import pageStyles from './ManagerRegisterPage.module.css'
import wizard from './ApiRegisterOwner.module.css'
import underline from '@/shared/ui/underline-fields.module.css'
import { validateField } from '../lib/validation'

const stepKeys = ['personal', 'security', 'review']

// Matches the backend's @Size(min = 6) on RegisterRequest.password.
const MIN_PASSWORD_LENGTH = 6

export function ManagerRegisterPage() {
  const { t } = useI18n()
  const id = useId()
  const navigate = useNavigate()
  const [preview, setPreview] = useState(false)
  const [googleNotice, setGoogleNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const [step, setStep] = useState(0)
  const heading = useRef(null)
  const form = useValidatedForm({ fullName: '', email: '', password: '', confirmPassword: '' })
  useEffect(() => { heading.current?.focus() }, [preview, step])

  async function registerWithApi() {
    if (form.values.password.length < MIN_PASSWORD_LENGTH) {
      setFailure({ message: t('auth.managerRegister.passwordTooShort', { min: MIN_PASSWORD_LENGTH }) })
      return
    }
    const email = form.values.email.trim().toLowerCase()
    setBusy(true)
    try {
      await authApi.register({ full_name: form.values.fullName.trim(), email, password: form.values.password, role: 'MANAGER' })
      navigate('/merchant/invitations', { replace: true })
    } catch (error) {
      setBusy(false)
      if (error.status === 409 || error.code === 'EMAIL_ALREADY_EXISTS') setFailure({ message: t('auth.managerRegister.emailExists'), loginEmail: email })
      else if (error.status === 400 && error.message) setFailure({ message: error.message })
      else setFailure({ message: t('auth.managerRegister.registerFailed') })
    }
  }

  function submit(event) {
    if (busy) { event.preventDefault(); return }
    event.preventDefault()
    setFailure(null)
    if (step === 0) {
      const names = ['fullName', 'email']
      names.forEach(name => form.blur({ target: { name } }))
      const invalid = names.find(name => validateField(name, form.values[name], form.values))
      if (invalid) { event.currentTarget.elements.namedItem(invalid)?.focus(); return }
      setStep(1)
      return
    }
    if (!form.check(event)) return
    if (form.values.password.length < MIN_PASSWORD_LENGTH) {
      setFailure({ message: t('auth.managerRegister.passwordTooShort', { min: MIN_PASSWORD_LENGTH }) })
      return
    }
    if (step === 1) { setStep(2); return }
    if (apiMode) { registerWithApi(); return }
    form.clearCredentials()
    setPreview(true)
  }
  return <AuthLayout wide showInfoCard={false} formCardClassName={wizard.card}
    footer={<>{t('auth.common.alreadyHaveAccount')} <Link to="/auth/login">{t('auth.common.signIn')}</Link></>}>
    {preview ? <div className={`${styles.container} ${pageStyles.container}`}>
      <div className={pageStyles.previewIcon}><Mail size={28} aria-hidden="true" /></div>
      <div className={styles.intro}><p className={styles.eyebrow}>{t('auth.managerRegister.previewEyebrow')}</p>
        <h1 ref={heading} tabIndex={-1}>{t('auth.managerRegister.previewTitle')}</h1>
        <p className={styles.subtitle}>{t('auth.managerRegister.previewSubtitle')}</p>
      </div>
      <ol className={pageStyles.nextSteps} aria-label={t('auth.managerRegister.nextStepsAria')}>
        <li><span>1</span><div><strong>{t('auth.managerRegister.step1Title')}</strong><p>{t('auth.managerRegister.step1Copy')}</p></div></li>
        <li><span>2</span><div><strong>{t('auth.managerRegister.step2Title')}</strong><p>{t('auth.managerRegister.step2Copy')}</p></div></li>
        <li><span>3</span><div><strong>{t('auth.managerRegister.step3Title')}</strong><p>{t('auth.managerRegister.step3Copy')}</p></div></li>
      </ol>
      <Button variant="outline" className={styles.submit} onClick={() => setPreview(false)}>{t('auth.common.backToRegistration')}</Button>
    </div> : <div className={wizard.wizard}>
      <aside className={wizard.sidebar}>
        <p className={wizard.title}>{t('auth.managerRegister.title')}</p>
        <nav aria-label={t('auth.managerRegister.formAria')}>
          <p className={wizard.mobileProgress}>{t('auth.apiRegisterCustomer.mobileProgress', { current: step + 1, total: stepKeys.length })}</p>
          <ol className={wizard.steps}>{stepKeys.map((key, index) => <li key={key} aria-current={index === step ? 'step' : undefined} data-complete={index < step}>
            <span className={wizard.number} aria-hidden="true">{index < step ? <Check size={16} /> : index + 1}</span>
            <span>{t('auth.apiRegisterCustomer.steps.' + key)}</span>
          </li>)}</ol>
        </nav>
      </aside>
      <form className={`${wizard.form} ${underline.fields}`} noValidate onSubmit={submit} aria-label={t('auth.managerRegister.formAria')} aria-busy={busy}>
        <h1 ref={heading} tabIndex={-1}>{t('auth.apiRegisterCustomer.steps.' + stepKeys[step])}</h1>
        <fieldset className={wizard.fields} disabled={busy}>
        {step === 0 && <>
        <FormField showRequired name="fullName" label={t('auth.common.fullName')} autoComplete="name" placeholder={t('auth.common.fullNamePlaceholder')} value={form.values.fullName} error={form.errors.fullName} onChange={form.change} onBlur={form.blur} />
        <FormField showRequired name="email" label={t('auth.common.emailAddress')} type="email" autoComplete="email" placeholder={t('auth.common.emailPlaceholder')} value={form.values.email} error={form.errors.email} onChange={form.change} onBlur={form.blur} />
        </>}
        {step === 1 && <>
        <PasswordField showRequired id={`${id}-password`} value={form.values.password} error={form.errors.password} onChange={form.change} onBlur={form.blur} />
        <PasswordField showRequired id={`${id}-confirm`} name="confirmPassword" label={t('auth.common.confirmPassword')} value={form.values.confirmPassword} error={form.errors.confirmPassword} onChange={form.change} onBlur={form.blur} />
        </>}
        {step === 2 && <dl className={wizard.review}>
          <div><dt>{t('auth.common.fullName')}</dt><dd>{form.values.fullName.trim()}</dd></div>
          <div><dt>{t('auth.common.emailAddress')}</dt><dd>{form.values.email.trim().toLowerCase()}</dd></div>
        </dl>}
        </fieldset>
        <div className={styles.notice} role="alert" aria-live="assertive" aria-atomic="true">
          {failure && <div className={styles.noticeContent}><Info size={18} aria-hidden="true" /><p>
            {failure.message}
            {failure.loginEmail && <> <Link to="/auth/login" state={{ email: failure.loginEmail }}>{t('auth.managerRegister.goToLogin')}</Link></>}
          </p></div>}
        </div>
        {!apiMode && <div>
          <GoogleContinue onContinue={() => setGoogleNotice(t('auth.google.notConnectedRegister'))} />
          <div role="status" aria-live="polite" className={pageStyles.googleNotice}>{googleNotice}</div>
        </div>}
        <div className={wizard.actions}>
          {step === 0 ? <Link className={wizard.back} to="/auth/register"><Users size={16} aria-hidden="true" />{t('auth.common.backToAccountType')}</Link>
            : <button className={wizard.back} type="button" disabled={busy} onClick={() => { setFailure(null); setStep(current => current - 1) }}><ArrowLeft size={16} aria-hidden="true" />{t('auth.common.back')}</button>}
          <Button type="submit" disabled={busy}>{busy ? t('auth.common.creating') : t(step === 2 ? 'auth.common.createAccount' : 'auth.common.continue')}</Button>
        </div>
      </form>
    </div>}
  </AuthLayout>
}
