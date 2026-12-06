import { useEffect, useId, useRef, useState } from 'react'
import { ArrowLeft, Badge, Check, Users } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import { useDemoSession } from '../hooks/useDemoSession'
import { tenantApi } from '@/services/api/tenant'
import { storefrontUrl, tenantDisplayHost, tenantWebsiteUrl, validSubdomain } from '@/services/api/storefront'
import { t as translateGlobal, useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { AuthLayout } from '../components/AuthLayout'
import { PasswordField } from '../components/PasswordField'
import { Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiAction } from '@/features/integration/apiHelpers'
import styles from '../components/AuthForm.module.css'
import pageStyles from './ApiRegisterOwner.module.css'
import underline from '@/shared/ui/underline-fields.module.css'

const stepKeys = ['owner', 'store', 'review']
const emptyDraft = { adminFullName: '', adminEmail: '', adminPassword: '', confirmPassword: '', companyName: '', subdomain: '' }

async function checkSubdomain(subdomain, signal) {
  try {
    return await tenantApi.checkSubdomain(subdomain, signal)
  } catch (error) {
    throw new Error(translateGlobal('auth.apiRegisterOwner.subdomainCheckFailed'), { cause: error })
  }
}

async function createOwner(details) {
  try {
    return await tenantApi.onboard(details)
  } catch (error) {
    throw new Error(error.status === 409
      ? translateGlobal('auth.apiRegisterOwner.conflictError')
      : translateGlobal('auth.apiRegisterOwner.createFailed'), { cause: error })
  }
}

export default function ApiRegisterOwner() {
  const { t } = useI18n()
  const id = useId()
  const session = useDemoSession()
  const [draft, setDraft] = useState(emptyDraft)
  const [step, setStep] = useState(0)
  const [created, setCreated] = useState(null)
  const [stepError, setStepError] = useState('')
  const [availability, setAvailability] = useState(null)
  const [checkAttempt, setCheckAttempt] = useState(0)
  const heading = useRef(null)
  const action = useApiAction()
  const subdomain = draft.subdomain.trim()
  const valid = validSubdomain(subdomain)
  const currentCheck = availability?.subdomain === subdomain ? availability : null

  useEffect(() => {
    if (step !== 1 || !valid || session) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const result = await checkSubdomain(subdomain, controller.signal)
        if (!controller.signal.aborted) setAvailability({ subdomain, available: result.available === true })
      } catch (error) {
        if (!controller.signal.aborted) setAvailability({ subdomain, error: error.message })
      }
    }, 400)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [step, subdomain, valid, session, checkAttempt])

  useEffect(() => {
    heading.current?.focus()
  }, [step, created])

  function change(event) {
    const { name, value } = event.target
    setDraft(current => ({ ...current, [name]: name === 'subdomain' ? value.toLowerCase() : value }))
    setStepError('')
    if (name === 'subdomain' && value.toLowerCase().trim() !== subdomain) setAvailability(null)
  }

  function goTo(next) {
    if (next === 1) setAvailability(null)
    setStepError('')
    setStep(next)
  }

  function submit(event) {
    event.preventDefault()
    if (step === 0) {
      if (!draft.adminFullName.trim()) return setStepError(t('auth.apiRegisterOwner.enterFullName'))
      if (draft.adminPassword.length < 6 || draft.adminPassword.length > 100) return setStepError(t('auth.apiRegisterOwner.passwordLength'))
      if (draft.adminPassword !== draft.confirmPassword) return setStepError(t('auth.apiRegisterOwner.passwordsMismatch'))
      goTo(1)
      return
    }
    if (step === 1) {
      if (!draft.companyName.trim()) return setStepError(t('auth.apiRegisterOwner.enterStoreName'))
      if (currentCheck?.error) {
        setAvailability(null)
        setCheckAttempt(attempt => attempt + 1)
      } else if (currentCheck?.available) {
        goTo(2)
      }
      return
    }

    const email = draft.adminEmail.trim().toLowerCase()
    action.run(async () => {
      const result = await checkSubdomain(subdomain)
      if (!result.available) throw new Error(t('auth.apiRegisterOwner.subdomainUnavailableSubmit'))
      const tenant = await createOwner({
        companyName: draft.companyName.trim(),
        subdomain,
        admin_email: email,
        admin_full_name: draft.adminFullName.trim(),
        admin_password: draft.adminPassword,
        plan_type: 'FREE',
      })
      return { email, website: tenantWebsiteUrl(tenant.tenantUrl) || storefrontUrl(subdomain) }
    }, t('auth.apiRegisterOwner.createdSuccess'), result => {
      setCreated(result)
      setDraft(emptyDraft)
    })
  }

  function field(name, label, type, autoComplete, maxLength) {
    return <div className={styles.field}>
      <label htmlFor={`${id}-${name}`}>{label}<span className={styles.required} aria-hidden="true">*</span></label>
      <input id={`${id}-${name}`} className={styles.input} aria-label={label} name={name} type={type} required maxLength={maxLength}
        autoComplete={autoComplete} autoCapitalize={type === 'email' ? 'none' : undefined} value={draft[name]} onChange={change} />
    </div>
  }

  const invalidSlug = Boolean(subdomain) && !valid
  const unavailable = currentCheck?.available === false
  const checkMessage = invalidSlug ? t('auth.apiRegisterOwner.subdomainInvalid')
    : valid && (currentCheck?.error || (unavailable ? t('auth.apiRegisterOwner.subdomainUnavailable')
      : currentCheck?.available ? t('auth.apiRegisterOwner.subdomainAvailable') : t('auth.apiRegisterOwner.subdomainChecking')))

  if (session) return <Navigate to={session.role === 'SUPER_ADMIN' ? '/admin/tenants' : session.role === 'CUSTOMER' ? '/customer/profile' : '/merchant/shops'} replace />

  if (created) return <main id="main-content" className={pageStyles.successPage}>
    <section className={pageStyles.successPanel} aria-labelledby={`${id}-success`}>
      <div className={pageStyles.successBadge} aria-hidden="true">
        <Badge size={76} fill="currentColor" />
        <Check size={34} strokeWidth={3} />
      </div>
      <div>
        <h1 id={`${id}-success`} ref={heading} tabIndex={-1}>{t('auth.apiRegisterOwner.successTitle')}</h1>
        <p>{t('auth.apiRegisterOwner.successSubtitle')}</p>
      </div>
      <Button asChild className={pageStyles.signIn}><Link to="/auth/login?setup=1" state={{ email: created.email }}>{t('auth.apiRegisterOwner.continueToSignIn')}</Link></Button>
      {created.website && <a className={pageStyles.storeLink} href={created.website} target="_blank" rel="noreferrer">{t('auth.apiRegisterOwner.openStoreWebsite')}</a>}
    </section>
  </main>

  return <AuthLayout wide formCardClassName={pageStyles.card} showInfoCard={false}
    footer={<>{t('auth.common.alreadyHaveAccount')} <Link to="/auth/login?setup=1">{t('auth.common.signIn')}</Link></>}>
    <div className={pageStyles.wizard}>
      <aside className={pageStyles.sidebar}>
        <p className={pageStyles.title}>{t('auth.apiRegisterOwner.sidebarTitle')}</p>
        <nav aria-label={t('auth.apiRegisterOwner.progressAria')}>
          <p className={pageStyles.mobileProgress}>{t('auth.apiRegisterOwner.mobileProgress', { current: step + 1, total: stepKeys.length })}</p>
          <ol className={pageStyles.steps}>
            {stepKeys.map((key, index) => (
              <li key={key} aria-current={index === step ? 'step' : undefined} data-complete={index < step}>
                <span className={pageStyles.number} aria-hidden="true">{index < step ? <Check size={16} /> : index + 1}</span>
                <span>{t(`auth.apiRegisterOwner.steps.${key}`)}</span>
              </li>
            ))}
          </ol>
        </nav>
      </aside>
      <form onSubmit={submit} className={`${pageStyles.form} ${underline.fields}`} aria-label={t('auth.apiRegisterOwner.formAria')}>
        <h1 ref={heading} tabIndex={-1}>{t(`auth.apiRegisterOwner.steps.${stepKeys[step]}`)}</h1>
        <fieldset disabled={action.busy} className={pageStyles.fields}>
          {step === 0 && <>
            {field('adminFullName', t('auth.common.fullName'), 'text', 'name', 100)}
            {field('adminEmail', t('auth.common.emailAddress'), 'email', 'email', 254)}
            <PasswordField id={`${id}-password`} name="adminPassword" value={draft.adminPassword} onChange={change} showRequired />
            <PasswordField id={`${id}-confirmPassword`} name="confirmPassword" label={t('auth.common.confirmPassword')} value={draft.confirmPassword} onChange={change} showRequired />
          </>}
          {step === 1 && <>
            {field('companyName', t('auth.common.storeName'), 'text', 'organization', 100)}
            <div className={styles.field}>
              <label htmlFor={`${id}-subdomain`}>{t('auth.common.storeSubdomain')}<span className={styles.required} aria-hidden="true">*</span></label>
              <div className={pageStyles.subdomainInput}>
                <input id={`${id}-subdomain`} className={styles.input} aria-label={t('auth.common.storeSubdomain')} name="subdomain" required maxLength={30}
                  autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={invalidSlug || unavailable}
                  aria-describedby={`${id}-subdomain-status`} value={draft.subdomain} onChange={change} />
                {currentCheck?.available && <span className={pageStyles.availableIcon} aria-hidden="true"><Check size={12} strokeWidth={3} /></span>}
              </div>
              <p id={`${id}-subdomain-status`} role="status" className={currentCheck?.available ? 'sr-only' : invalidSlug || unavailable || currentCheck?.error ? styles.error : styles.hint}>{checkMessage}</p>
            </div>
          </>}
          {step === 2 && <dl className={pageStyles.review}>
            <div><dt>{t('auth.common.fullName')}</dt><dd>{draft.adminFullName.trim()}</dd></div>
            <div><dt>{t('auth.common.emailAddress')}</dt><dd>{draft.adminEmail.trim().toLowerCase()}</dd></div>
            <div><dt>{t('auth.common.storeName')}</dt><dd>{draft.companyName.trim()}</dd></div>
            <div><dt>{t('auth.common.storeSubdomain')}</dt><dd>{tenantDisplayHost(subdomain)}</dd></div>
            <div><dt>{t('auth.common.plan')}</dt><dd>{t('auth.common.freePlan')}</dd></div>
          </dl>}
        </fieldset>
        {stepError && <p role="alert" className={styles.error}>{stepError}</p>}
        {step === 2 && <Feedback value={action.feedback} />}
        <div className={pageStyles.actions}>
          {step === 0 ? <Link className={pageStyles.back} to="/auth/register"><Users size={16} aria-hidden="true" />{t('auth.common.backToAccountType')}</Link>
            : <button className={pageStyles.back} type="button" onClick={() => goTo(step - 1)} disabled={action.busy}><ArrowLeft size={16} aria-hidden="true" />{t('auth.common.back')}</button>}
          <Button type="submit" disabled={action.busy || (step === 1 && (!currentCheck || unavailable))}>
            {step === 2 ? (action.busy ? t('auth.common.creating') : t('auth.common.createAccount'))
              : step === 1 && currentCheck?.error ? t('auth.common.tryAgain') : t('auth.common.continue')}
          </Button>
        </div>
      </form>
    </div>
  </AuthLayout>
}
