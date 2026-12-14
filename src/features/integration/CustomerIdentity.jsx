import { useState } from 'react'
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
import underline from '@/shared/ui/underline-fields.module.css'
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
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)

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
      <DialogTitle>{pick('Xác minh email', 'Verify email')}</DialogTitle>
      <DialogDescription>{pick('Gửi mã 6 số đến email của bạn rồi nhập mã vào ô bên dưới.', 'Send a 6-digit code to your email, then enter it below.')}</DialogDescription>
      <form className={`${portal.form} ${underline.fields} ${css.verifyForm}`} onSubmit={event => { event.preventDefault(); run(() => usersApi.confirmEmail(code), done) }}>
        <label className={`${portal.field} ${css.verifyField}`}>{pick('Mã xác minh', 'Verification code')}
          <input value={code} required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
            onChange={event => setCode(event.target.value.replace(/\D/g, ''))} />
        </label>
        <Feedback value={feedback} />
        <div className={`${portal.actions} ${css.verifyActions}`}>
          <Button type="button" variant="outline" disabled={busy} onClick={() => run(() => usersApi.sendEmailCode(),
            () => setFeedback({ message: pick('Đã gửi mã. Hãy kiểm tra hộp thư và mục spam.', 'Code sent. Check your inbox and spam folder.') }))}>{pick('Gửi mã', 'Send code')}</Button>
          <Button type="submit" disabled={busy || code.length !== 6}>{pick('Xác nhận', 'Confirm')}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
}
