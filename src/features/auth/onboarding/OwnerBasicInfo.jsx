import { useEffect, useId, useRef, useState } from 'react'
import { CheckCircle2, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { AuthLayout } from '../components/AuthLayout'
import { FormField } from '../components/FormField'
import { PasswordField } from '../components/PasswordField'
import { useValidatedForm } from '../hooks/useValidatedForm'
import styles from '../components/AuthForm.module.css'
import underline from '@/shared/ui/underline-fields.module.css'
import pageStyles from '../pages/ManagerRegisterPage.module.css'
import registration from './TenantRegistration.module.css'

export function OwnerBasicInfo() {
  const { t } = useI18n()
  const id = useId()
  const [complete, setComplete] = useState(false)
  const heading = useRef(null)
  const form = useValidatedForm({ fullName: '', email: '', password: '', confirmPassword: '' })
  useEffect(() => { if (complete) heading.current?.focus() }, [complete])
  function submit(event) {
    if (!form.check(event)) return
    form.clearCredentials()
    setComplete(true)
  }
  return <AuthLayout compact showInfoCard={false} footer={<>{t('auth.common.alreadyHaveAccount')} <Link to="/auth/login?setup=1">{t('auth.common.signIn')}</Link></>}>
    <div className={styles.container + ' ' + pageStyles.container}>
      {complete ? <>
        <div className={pageStyles.previewIcon}><CheckCircle2 size={28} aria-hidden="true" /></div>
        <div className={styles.intro}><p className={styles.eyebrow}>{t('auth.ownerBasicInfo.completeEyebrow')}</p><h1 ref={heading} tabIndex={-1}>{t('auth.ownerBasicInfo.completeTitle')}</h1><p className={styles.subtitle}>{t('auth.ownerBasicInfo.completeSubtitle')}</p></div>
        <p className={styles.hint} role="status">{t('auth.ownerBasicInfo.completeStatus')}</p>
        <div className={registration.successActions}><Button variant="outline" onClick={() => setComplete(false)}>{t('auth.common.backToRegistration')}</Button><Button asChild className={styles.submit}><Link to="/auth/login?setup=1">{t('auth.ownerBasicInfo.continueToSignIn')}</Link></Button></div>
      </> : <>
        <div className={styles.intro + ' ' + pageStyles.intro}><p className={styles.eyebrow}>{t('auth.ownerBasicInfo.eyebrow')}</p><h1>{t('auth.ownerBasicInfo.title')}</h1><p className={styles.subtitle}>{t('auth.ownerBasicInfo.subtitle')}</p></div>
        <form className={`${underline.fields} ${styles.registrationForm}`} noValidate onSubmit={submit} aria-label={t('auth.ownerBasicInfo.formAria')}>
          <FormField name="fullName" label={t('auth.common.fullName')} autoComplete="name" placeholder={t('auth.common.fullNamePlaceholder')} value={form.values.fullName} error={form.errors.fullName} onChange={form.change} onBlur={form.blur} />
          <FormField name="email" label={t('auth.common.emailAddress')} type="email" autoComplete="email" placeholder={t('auth.common.emailPlaceholder')} value={form.values.email} error={form.errors.email} onChange={form.change} onBlur={form.blur} />
          <PasswordField id={id + '-password'} value={form.values.password} error={form.errors.password} onChange={form.change} onBlur={form.blur} />
          <PasswordField id={id + '-confirm'} name="confirmPassword" label={t('auth.common.confirmPassword')} value={form.values.confirmPassword} error={form.errors.confirmPassword} onChange={form.change} onBlur={form.blur} />
          <div className={pageStyles.actions}><Link className={pageStyles.back} to="/auth/register"><Users size={16} aria-hidden="true" />{t('auth.common.backToAccountType')}</Link><Button className={styles.submit} type="submit">{t('auth.common.createAccount')}</Button></div>
        </form>
        <p className={styles.hint}>{t('auth.ownerBasicInfo.previewHint')}</p>
      </>}
    </div>
  </AuthLayout>
}
