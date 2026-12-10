import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { Select } from 'radix-ui'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { authApi } from '@/services/api/auth'
import { loyaltyApi } from '@/services/api/loyalty'
import { currentShopSubdomain, linkedShopSubdomain } from '@/services/api/storefront'
import { ApiError } from '@/services/api/client'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { AuthLayout } from '../components/AuthLayout'
import { PasswordField } from '../components/PasswordField'
import { Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiAction } from '@/features/integration/apiHelpers'
import styles from '../components/AuthForm.module.css'
import wizard from './ApiRegisterOwner.module.css'
import pageStyles from './ApiRegisterCustomer.module.css'
import { CountryFlag } from '@/shared/components/CountryFlag'
import underline from '@/shared/ui/underline-fields.module.css'

const stepKeys = ['personal', 'security', 'review']
const countries = [
  { code: 'VN', dial: '+84' }, { code: 'SG', dial: '+65' }, { code: 'TH', dial: '+66' },
  { code: 'US', dial: '+1' }, { code: 'GB', dial: '+44' }, { code: 'JP', dial: '+81' }, { code: 'KR', dial: '+82' },
]

export default function ApiRegisterCustomer() {
  const { t, pick } = useI18n()
  const id = useId()
  const heading = useRef(null)
  const [params] = useSearchParams()
  const [draft, setDraft] = useState({ full_name: '', email: '', phone: '', password: '', confirmPassword: '' })
  const [step, setStep] = useState(0)
  const [error, setError] = useState('')
  const [countryCode, setCountryCode] = useState('VN')
  const [consent, setConsent] = useState(false)
  const [emailTaken, setEmailTaken] = useState(false)
  const linkedShop = linkedShopSubdomain(params)
  // Consent is per shop, so it is only asked when signing up for one.
  const shop = linkedShop || currentShopSubdomain()
  const loginLink = `/auth/login?account=customer${linkedShop ? `&subdomain=${linkedShop}` : ''}`
  const navigate = useNavigate()
  const action = useApiAction()
  const country = countries.find(item => item.code === countryCode)
  const phoneDigits = draft.phone.replace(/\D/g, '').replace(/^0+/, '')
  const phone = draft.phone.trim() ? country.dial + phoneDigits : ''

  useEffect(() => { heading.current?.focus() }, [step])

  function change(event) {
    const { name, value } = event.target
    setDraft(current => ({ ...current, [name]: value }))
    setEmailTaken(false)
    setError('')
  }

  function goTo(next) {
    setError('')
    setStep(next)
  }

  function submit(event) {
    event.preventDefault()
    if (action.busy) return
    if (step === 0) {
      if (!draft.full_name.trim()) return setError(t('auth.apiRegisterCustomer.enterFullName'))
      if (draft.phone.trim() && (!/^[\d\s().-]+$/.test(draft.phone) || !phoneDigits)) return setError(t('auth.apiRegisterCustomer.invalidPhone'))
      goTo(1)
      return
    }
    if (draft.password.length < 6 || draft.password.length > 100) return setError(t('auth.apiRegisterCustomer.passwordLength'))
    if (draft.password !== draft.confirmPassword) return setError(t('auth.apiRegisterCustomer.passwordsMismatch'))
    if (step === 1) {
      goTo(2)
      return
    }
    setEmailTaken(false)
    action.run(async () => {
      try {
        const account = await authApi.register({ full_name: draft.full_name.trim(), email: draft.email.trim().toLowerCase(), phone, subdomain: linkedShop || undefined, password: draft.password })
        // The account exists now: a failed consent call must not block it, the customer can retry on the rewards page.
        if (consent && shop) await loyaltyApi.consent(true).catch(() => {})
        return account
      } catch (error) {
        if (error instanceof ApiError && error.code === 'EMAIL_ALREADY_EXISTS') setEmailTaken(true)
        throw error
      }
    },
      t('auth.apiRegisterCustomer.createdSuccess'), () => navigate('/customer/profile', { replace: true }))
  }

  function field(name, label, type, maxLength, autoComplete, placeholder) {
    return <div className={styles.field}>
      <label htmlFor={id + '-' + name}>{label}{name !== 'phone' && <span className={styles.required} aria-hidden="true">*</span>}</label>
      <input id={id + '-' + name} className={styles.input} aria-label={label} name={name} type={type} required={name !== 'phone'} maxLength={maxLength}
        autoComplete={autoComplete} autoCapitalize={type === 'email' ? 'none' : undefined} spellCheck={type === 'email' ? false : undefined}
        placeholder={placeholder} value={draft[name]} onChange={change} />
    </div>
  }

  return <AuthLayout wide showInfoCard={false} formCardClassName={wizard.card + ' ' + pageStyles.card}
    footer={<>{t('auth.common.alreadyHaveAccount')} <Link to={loginLink}>{t('auth.common.signIn')}</Link></>}>
    <div className={wizard.wizard}>
      <aside className={wizard.sidebar}>
        <p className={wizard.title}>{t('auth.apiRegisterCustomer.title')}</p>
        <nav aria-label={t('auth.apiRegisterCustomer.progressAria')}>
          <p className={wizard.mobileProgress}>{t('auth.apiRegisterCustomer.mobileProgress', { current: step + 1, total: stepKeys.length })}</p>
          <ol className={wizard.steps}>
            {stepKeys.map((key, index) => <li key={key} aria-current={index === step ? 'step' : undefined} data-complete={index < step}>
              <span className={wizard.number} aria-hidden="true">{index < step ? <Check size={16} /> : index + 1}</span>
              <span>{t('auth.apiRegisterCustomer.steps.' + key)}</span>
            </li>)}
          </ol>
        </nav>
      </aside>
      <form className={`${wizard.form} ${underline.fields}`} onSubmit={submit} aria-label={t('auth.apiRegisterCustomer.title')}>
        <h1 ref={heading} tabIndex={-1}>{t('auth.apiRegisterCustomer.steps.' + stepKeys[step])}</h1>
        <fieldset className={wizard.fields} disabled={action.busy}>
          {step === 0 && <>
            {field('full_name', t('auth.common.fullName'), 'text', 100, 'name', t('auth.common.fullNamePlaceholder'))}
            {field('email', t('auth.common.emailAddress'), 'email', 254, 'email', t('auth.common.emailPlaceholder'))}
            <div className={styles.field}>
              <label htmlFor={id + '-phone'}>{t('auth.apiRegisterCustomer.phoneOptional')}</label>
              <div className={pageStyles.phoneControl}>
                <Select.Root value={countryCode} onValueChange={setCountryCode} disabled={action.busy}>
                  <Select.Trigger className={pageStyles.countryTrigger} aria-label={t('auth.apiRegisterCustomer.countryCode')}>
                    <CountryFlag code={country.code} className={pageStyles.flag} /><span>{country.dial}</span><ChevronDown size={14} aria-hidden="true" />
                  </Select.Trigger>
                  <Select.Portal>
                    <Select.Content className={pageStyles.countryPopup} position="popper" sideOffset={6} align="start" collisionPadding={16}>
                      <Select.Viewport>
                        {countries.map(item => <Select.Item className={pageStyles.countryOption} value={item.code} key={item.code}>
                          <CountryFlag code={item.code} className={pageStyles.flag} />
                          <Select.ItemText>{t('auth.apiRegisterCustomer.countries.' + item.code)}</Select.ItemText>
                          <span className={pageStyles.dialCode}>{item.dial}</span>
                          <Select.ItemIndicator className={pageStyles.selectedCountry}><Check size={14} /></Select.ItemIndicator>
                        </Select.Item>)}
                      </Select.Viewport>
                    </Select.Content>
                  </Select.Portal>
                </Select.Root>
                <input id={id + '-phone'} className={styles.input} name="phone" type="tel" inputMode="tel" maxLength={25} autoComplete="tel-national"
                  placeholder="090 123 4567" value={draft.phone} onChange={change} />
              </div>
            </div>
          </>}
          {step === 1 && <>
            <p className={styles.hint}>{t('auth.apiRegisterCustomer.globalAccountHint')}</p>
            <PasswordField id={id + '-password'} name="password" value={draft.password} onChange={change} showRequired />
            <PasswordField id={id + '-confirmation'} name="confirmPassword" label={t('auth.common.confirmPassword')} value={draft.confirmPassword} onChange={change} showRequired />
          </>}
          {step === 2 && <dl className={wizard.review}>
            <div><dt>{t('auth.common.fullName')}</dt><dd>{draft.full_name.trim()}</dd></div>
            <div><dt>{t('auth.common.emailAddress')}</dt><dd>{draft.email.trim().toLowerCase()}</dd></div>
            {phone && <div><dt>{t('auth.apiRegisterCustomer.phone')}</dt><dd>{phone}</dd></div>}
            {linkedShop && <div><dt>{t('auth.common.storeSubdomain')}</dt><dd>{linkedShop}</dd></div>}
          </dl>}
          {step === 2 && shop && <label className={pageStyles.consent}>
            <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
            <span>{pick('Tôi đồng ý cho cửa hàng xem email và số điện thoại của tôi để chăm sóc khách hàng (không bắt buộc).', 'I agree to let this shop see my email and phone number for customer care (optional).')}</span>
          </label>}
        </fieldset>
        {error && <p className={styles.error} role="alert">{error}</p>}
        {step === 2 && <><Feedback value={action.feedback} />{emailTaken && <p className={styles.hint}><Link to={loginLink} state={{ email: draft.email.trim().toLowerCase() }}>{t('auth.apiRegisterCustomer.signInInstead')}</Link></p>}</>}
        <div className={wizard.actions}>
          {step === 0 ? <Link className={wizard.back} to="/auth/register">{t('auth.common.backToAccountType')}</Link>
            : <button className={wizard.back} type="button" onClick={() => goTo(step - 1)} disabled={action.busy}>{t('auth.common.back')}</button>}
          <Button type="submit" disabled={action.busy}>{action.busy ? t('auth.common.creating') : t(step === 2 ? 'auth.common.createAccount' : 'auth.common.continue')}</Button>
        </div>
      </form>
    </div>
  </AuthLayout>
}
