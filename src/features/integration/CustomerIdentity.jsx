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
  const { pick } = useI18n()
  const action = useApiAction()
  return <div className={css.identity}>
    {profile.memberCode && <p className={css.code}><span>{pick('Mã thành viên', 'Member code')}</span><code>{profile.memberCode}</code></p>}
    {profile.emailVerified === false && <div className={css.verify} role="note">
      <p>{pick('Xác minh email để tích điểm và nhận voucher.', 'Verify your email to earn points and get vouchers.')}</p>
      <Button size="sm" onClick={verify}><MailCheck size={16} aria-hidden="true" />{pick('Xác minh email', 'Verify email')}</Button>
    </div>}
    {profile.contactConsent !== undefined && <label className={`${toggle.control} ${css.consent}`}>
      <input type="checkbox" checked={profile.contactConsent} disabled={action.busy}
        onChange={event => { const granted = event.target.checked; action.run(() => loyaltyApi.consent(granted), '', reload) }} />
      <span>{pick('Cho phép cửa hàng này xem email và số điện thoại của tôi để chăm sóc khách hàng.', 'Let this shop see my email and phone number for customer care.')}</span>
    </label>}
    <Feedback value={action.feedback?.error ? action.feedback : null} />
  </div>
}

/** Sending is always an explicit click, so opening the dialog never spends one of the limited emails. */
export function EmailVerificationDialog({ close, done }) {
  const { pick } = useI18n()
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
    OTP_RESEND_COOLDOWN: pick('Vui lòng đợi 60 giây trước khi gửi lại mã.', 'Wait 60 seconds before requesting another code.'),
    OTP_SEND_LIMIT: pick('Bạn đã yêu cầu quá nhiều mã. Vui lòng thử lại sau một giờ.', 'Too many codes requested. Try again in an hour.'),
    EMAIL_SEND_FAILED: pick('Chưa gửi được email. Vui lòng thử lại sau.', 'The email could not be sent. Try again later.'),
    OTP_EXPIRED: pick('Mã đã hết hạn. Hãy gửi lại mã mới.', 'The code has expired. Request a new one.'),
    OTP_TOO_MANY_ATTEMPTS: pick('Bạn đã nhập sai quá nhiều lần. Hãy gửi lại mã mới.', 'Too many wrong attempts. Request a new code.'),
    OTP_INVALID: pick('Mã không đúng.', 'The code is incorrect.'),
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
        <DialogTitle>{pick('Xác minh email', 'Verify email')}</DialogTitle>
        <DialogDescription>{sent
          ? pick('Nhập mã 6 số đã gửi đến email của bạn.', 'Enter the 6-digit code sent to your email.')
          : pick('Gửi mã 6 số đến email của bạn để bắt đầu xác minh.', 'Send a 6-digit code to your email to begin verification.')}</DialogDescription>
      </div>
      <form className={`${portal.form} ${css.verifyForm}`} onSubmit={event => { event.preventDefault(); if (code.length === 6) run(() => usersApi.confirmEmail(code), done) }}>
        <div className={css.verifyField}>
          <span id="verification-code-label" className={css.srOnly}>{pick('Mã xác minh', 'Verification code')}</span>
          <div className={css.codeInputs} role="group" aria-labelledby="verification-code-label">
            {digits.map((digit, index) => <input key={index} ref={element => { inputs.current[index] = element }}
              value={digit} type="text" inputMode="numeric" autoComplete={index === 0 ? 'one-time-code' : 'off'}
              aria-label={pick(`Số ${index + 1}`, `Digit ${index + 1}`)} disabled={busy}
              onFocus={event => event.target.select()}
              onChange={event => fillDigits(event.target.value, index)}
              onKeyDown={event => onDigitKeyDown(event, index)}
              onPaste={event => { event.preventDefault(); fillDigits(event.clipboardData.getData('text'), index) }} />)}
          </div>
        </div>
        <Feedback value={feedback} />
        <div className={css.verifyActions}>
          <Button type="submit" disabled={busy || code.length !== 6}>{pick('Xác nhận', 'Confirm')}</Button>
          <div className={css.sendRow}>
            <span>{sent ? pick('Chưa nhận được email?', "Didn't receive the email?") : pick('Chưa có mã?', "Don't have a code?")}</span>
            <Button type="button" variant="outline" disabled={busy} onClick={() => run(() => usersApi.sendEmailCode(),
              () => { setSent(true); setDigits(Array(6).fill('')); setFeedback({ message: pick('Đã gửi mã. Hãy kiểm tra hộp thư và mục spam.', 'Code sent. Check your inbox and spam folder.') }); inputs.current[0]?.focus() })}>{sent ? pick('Gửi lại mã', 'Resend code') : pick('Gửi mã', 'Send code')}</Button>
          </div>
        </div>
      </form>
    </DialogContent>
  </Dialog>
}
