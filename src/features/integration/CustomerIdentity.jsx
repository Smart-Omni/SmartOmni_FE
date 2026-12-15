import { useRef, useState } from 'react'
import { MailCheck } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import portal from '@/features/portal/OwnerWorkspace.module.css'
import { loyaltyApi } from '@/services/api/loyalty'
import { usersApi } from '@/services/api/users'
import { useI18n } from '@/shared/i18n'
import { useApiAction } from './apiHelpers'
import toggle from '@/shared/ui/setting-toggle.module.css'
import css from './CustomerIdentity.module.css'

/** The customer's member code at this shop, email verification and contact sharing. */
export function MemberIdentity({ profile, reload, verify }) {
  const { t } = useI18n()
  const action = useApiAction()
  return <div className={css.identity}>
    {profile.memberCode && <p className={css.code}><span>{t('loyalty.identity.memberCode')}</span><code>{profile.memberCode}</code></p>}
    {profile.emailVerified === false && <div className={css.verify} role="note">
      <span className={css.verifyMark}><MailCheck size={17} aria-hidden="true" /></span>
      <p>{t('loyalty.identity.verifyNote')}</p>
      <Button size="sm" variant="outline" className={css.verifyButton} onClick={verify}>{t('loyalty.identity.verifyEmail')}</Button>
    </div>}
    {profile.contactConsent !== undefined && <label className={`${toggle.control} ${css.consent}`}>
      <input type="checkbox" checked={profile.contactConsent} disabled={action.busy}
        onChange={event => { const granted = event.target.checked; action.run(() => loyaltyApi.consent(granted), '', reload) }} />
      <span>{t('loyalty.identity.contactConsent')}</span>
    </label>}
    <Feedback value={action.feedback?.error ? action.feedback : null} />
  </div>
}

/** Sending is always an explicit click, so opening the dialog never spends one of the limited emails. */
export function EmailVerificationDialog({ close, done }) {
  const { t } = useI18n()
  const [digits, setDigits] = useState(Array(6).fill(''))
  const inputs = useRef([])
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const code = digits.join('')

  function fillDigits(value, index) {
    const numbers = value.replace(/\D/g, '')
    if (!numbers) {
      setDigits(previous => previous.map((digit, position) => position === index ? '' : digit))
      return
    }
    const start = numbers.length === 6 ? 0 : index
    setDigits(previous => {
      const next = [...previous]
      for (let offset = 0; offset < numbers.length && start + offset < 6; offset++) next[start + offset] = numbers[offset]
      return next
    })
    inputs.current[Math.min(start + numbers.length, 5)]?.focus()
  }

  function onDigitKeyDown(event, index) {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      event.preventDefault()
      setDigits(previous => previous.map((digit, position) => position === index - 1 ? '' : digit))
      inputs.current[index - 1]?.focus()
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()
      inputs.current[index - 1]?.focus()
    } else if (event.key === 'ArrowRight' && index < 5) {
      event.preventDefault()
      inputs.current[index + 1]?.focus()
    }
  }

  const messages = {
    OTP_RESEND_COOLDOWN: t('loyalty.emailVerification.errors.OTP_RESEND_COOLDOWN'),
    OTP_SEND_LIMIT: t('loyalty.emailVerification.errors.OTP_SEND_LIMIT'),
    EMAIL_SEND_FAILED: t('loyalty.emailVerification.errors.EMAIL_SEND_FAILED'),
    OTP_EXPIRED: t('loyalty.emailVerification.errors.OTP_EXPIRED'),
    OTP_TOO_MANY_ATTEMPTS: t('loyalty.emailVerification.errors.OTP_TOO_MANY_ATTEMPTS'),
    OTP_INVALID: t('loyalty.emailVerification.errors.OTP_INVALID'),
  }

  async function run(request, after) {
    setBusy(true); setFeedback(null)
    try { await request(); after() } catch (error) {
      // Already verified in another tab: nothing left to do here.
      if (error.code === 'EMAIL_ALREADY_VERIFIED') done()
      else setFeedback({ error: true, message: messages[error.code] || error.message })
    } finally { setBusy(false) }
  }

  return <Dialog open onOpenChange={open => { if (!open && !busy) close() }}>
    <DialogContent className={`${portal.dialog} ${css.verifyDialog}`}>
      <div className={css.verifyHeading}>
        <span className={css.verifyIcon}><MailCheck size={24} aria-hidden="true" /></span>
        <DialogTitle>{t('loyalty.identity.verifyEmail')}</DialogTitle>
        <DialogDescription>{sent
          ? t('loyalty.emailVerification.descriptionSent')
          : t('loyalty.emailVerification.descriptionBefore')}</DialogDescription>
      </div>
      <form className={`${portal.form} ${css.verifyForm}`} onSubmit={event => { event.preventDefault(); if (code.length === 6) run(() => usersApi.confirmEmail(code), done) }}>
        <div className={css.verifyField}>
          <span id="verification-code-label" className={css.srOnly}>{t('loyalty.emailVerification.codeLabel')}</span>
          <div className={css.codeInputs} role="group" aria-labelledby="verification-code-label">
            {digits.map((digit, index) => <input key={index} ref={element => { inputs.current[index] = element }}
              value={digit} type="text" inputMode="numeric" autoComplete={index === 0 ? 'one-time-code' : 'off'}
              aria-label={t('loyalty.emailVerification.digitLabel', { index: index + 1 })} disabled={busy}
              onFocus={event => event.target.select()}
              onChange={event => fillDigits(event.target.value, index)}
              onKeyDown={event => onDigitKeyDown(event, index)}
              onPaste={event => { event.preventDefault(); fillDigits(event.clipboardData.getData('text'), index) }} />)}
          </div>
        </div>
        <Feedback value={feedback} />
        <div className={css.verifyActions}>
          <Button type="submit" disabled={busy || code.length !== 6}>{t('loyalty.emailVerification.confirm')}</Button>
          <div className={css.sendRow}>
            <span>{sent ? t('loyalty.emailVerification.noEmail') : t('loyalty.emailVerification.noCode')}</span>
            <Button type="button" variant="outline" disabled={busy} onClick={() => run(() => usersApi.sendEmailCode(),
              () => { setSent(true); setDigits(Array(6).fill('')); setFeedback({ message: t('loyalty.emailVerification.sentFeedback') }); inputs.current[0]?.focus() })}>{sent ? t('loyalty.emailVerification.resendCode') : t('loyalty.emailVerification.sendCode')}</Button>
          </div>
        </div>
      </form>
    </DialogContent>
  </Dialog>
}
