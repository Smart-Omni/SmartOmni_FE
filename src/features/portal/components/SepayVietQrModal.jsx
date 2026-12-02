import { useState, useEffect } from 'react'
import { Check, Copy, Clock, CircleCheck, AlertCircle, Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { Button } from '@/shared/ui/button'
import { subscriptionApi } from '@/services/api/subscription'
import { useI18n } from '@/shared/i18n'
import styles from './SepayVietQrModal.module.css'

function formatVnd(amount, locale = 'vi-VN') {
  if (!amount && amount !== 0) return '0 ₫'
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND' }).format(amount)
}

function formatTimer(seconds) {
  const m = Math.floor(Math.max(0, seconds) / 60)
  const s = Math.max(0, seconds) % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function SepayVietQrModal({ checkout, open, onClose, onSuccess }) {
  if (!open || !checkout) return null
  return <VietQrPaymentSession key={checkout.orderCode} checkout={checkout} onClose={onClose} onSuccess={onSuccess} />
}

function VietQrPaymentSession({ checkout, onClose, onSuccess }) {
  const { t, locale } = useI18n()
  const [copiedField, setCopiedField] = useState(null)
  const [initialSeconds] = useState(() => {
    const remaining = Math.floor((new Date(checkout.expiresAt).getTime() - Date.now()) / 1000)
    return remaining > 0 ? Math.min(remaining, 900) : 900
  })
  const [secondsRemaining, setSecondsRemaining] = useState(initialSeconds)
  const [paymentStatus, setPaymentStatus] = useState('PENDING')
  const [paidDetails, setPaidDetails] = useState(null)
  const [isSimulating, setIsSimulating] = useState(false)
  const [simError, setSimError] = useState(null)

  const handleSimulatePayment = async () => {
    if (!checkout?.orderCode) return
    setIsSimulating(true)
    setSimError(null)
    try {
      // 1. Gửi lệnh giả lập SePay webhook xử lý giao dịch
      await subscriptionApi.simulatePayment(checkout.orderCode)
      // 2. Độ trễ thực tế (~2.2s) mô phỏng thời gian SePay chuyển tiếp Webhook đến máy chủ
      await new Promise(resolve => setTimeout(resolve, 2200))
      // 3. Tra cứu lại trạng thái đơn hàng
      const res = await subscriptionApi.getOrderStatus(checkout.orderCode)
      // 4. Lập tức chuyển giao diện modal sang màn hình chúc mừng thanh toán thành công
      setPaymentStatus('PAID')
      const successData = res?.status === 'PAID' ? res : { ...res, status: 'PAID', planName: 'PRO' }
      setPaidDetails(successData)
    } catch (err) {
      console.error('Simulation error:', err)
      setSimError(err.message || t('billing.sepayModal.simulateError'))
    } finally {
      setIsSimulating(false)
    }
  }

  useEffect(() => {
    if (paymentStatus !== 'PENDING') return
    let active = true
    let polling = false
    let remaining = initialSeconds

    // 1. Countdown timer
    const countdownInterval = setInterval(() => {
      remaining = Math.max(0, remaining - 1)
      setSecondsRemaining(remaining)
      if (remaining === 0) {
        active = false
        clearInterval(countdownInterval)
        clearInterval(pollTimer)
        setPaymentStatus('EXPIRED')
      }
    }, 1000)

    // 2. Status polling
    const pollStatus = async () => {
      if (!active || polling) return
      polling = true
      try {
        const res = await subscriptionApi.getOrderStatus(checkout.orderCode)
        if (!active) return
        if (res?.status === 'PAID') {
          active = false
          clearInterval(countdownInterval)
          clearInterval(pollTimer)
          setPaymentStatus('PAID')
          setPaidDetails(res)
        } else if (res?.status === 'EXPIRED' || res?.status === 'FAILED') {
          active = false
          clearInterval(countdownInterval)
          clearInterval(pollTimer)
          setPaymentStatus(res.status)
        }
      } catch (err) {
        // Silently continue polling on intermittent network errors
        if (active) console.warn('SePay status polling check:', err.message)
      } finally {
        polling = false
      }
    }

    const pollTimer = setInterval(pollStatus, 2500)

    return () => {
      active = false
      clearInterval(countdownInterval)
      clearInterval(pollTimer)
    }
  }, [checkout.orderCode, initialSeconds, paymentStatus])

  const copyToClipboard = async (text, fieldName) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(String(text))
      } else {
        const textarea = document.createElement('textarea')
        textarea.value = String(text)
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        document.body.removeChild(textarea)
      }
      setCopiedField(fieldName)
      setTimeout(() => setCopiedField(null), 2000)
    } catch (err) {
      console.error('Failed to copy to clipboard:', err)
    }
  }

  return (
    <Dialog open onOpenChange={val => {
      if (!val) {
        if (paymentStatus === 'PAID' && onSuccess) {
          onSuccess(paidDetails || { status: 'PAID', planName: 'PRO' })
        }
        onClose()
      }
    }}>
      <DialogContent className={styles.dialog}>
        {isSimulating && (
          <div className={styles.simulatingOverlay}>
            <Loader2 className={styles.simulatingSpinner} />
            <div className={styles.simulatingTitle}>{t('billing.sepayModal.simulatingTitle')}</div>
            <div className={styles.simulatingDesc}>
              {t('billing.sepayModal.simulatingDesc')}
            </div>
          </div>
        )}

        {paymentStatus === 'PAID' ? (
          <div className={styles.successView}>
            <CircleCheck className={styles.successIcon} />
            <DialogTitle className={styles.successTitle}>{t('billing.sepayModal.successTitle')}</DialogTitle>
            <DialogDescription className={styles.successDesc}>
              {t('billing.sepayModal.successDescBefore')}<strong>SmartOmni Pro</strong>{t('billing.sepayModal.successDescAfter')}
            </DialogDescription>

            <div className={styles.successCard}>
              <div className={styles.successRow}>
                <span>{t('billing.sepayModal.subscriptionPlan')}</span>
                <span>SmartOmni {paidDetails?.planName || checkout.planName || 'PRO'}</span>
              </div>
              <div className={styles.successRow}>
                <span>{t('billing.sepayModal.transactionId')}</span>
                <span style={{ fontFamily: 'monospace' }}>{checkout.orderCode}</span>
              </div>
              <div className={styles.successRow}>
                <span>{t('billing.sepayModal.amountPaid')}</span>
                <span>{formatVnd(checkout.amount, locale)}</span>
              </div>
              <div className={styles.successRow}>
                <span>{t('billing.sepayModal.status')}</span>
                <span>{t('billing.sepayModal.statusActivated')}</span>
              </div>
            </div>

            <Button
              onClick={() => {
                if (onSuccess) {
                  onSuccess(paidDetails || { status: 'PAID', planName: 'PRO' })
                }
                onClose()
              }}
              style={{ minWidth: 160 }}
            >
              {t('billing.sepayModal.startUsingPro')}
            </Button>
          </div>
        ) : paymentStatus === 'EXPIRED' ? (
          <div className={styles.expiredView}>
            <AlertCircle className={styles.expiredIcon} />
            <DialogTitle className={styles.successTitle}>{t('billing.sepayModal.expiredTitle')}</DialogTitle>
            <DialogDescription className={styles.successDesc}>
              {t('billing.sepayModal.expiredDesc')}
            </DialogDescription>
            <div className={styles.footer}>
              <Button variant="outline" onClick={onClose}>
                {t('billing.sepayModal.close')}
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <div className={styles.header}>
              <DialogTitle>{t('billing.sepayModal.upgradeTitle')}</DialogTitle>
              <DialogDescription>
                {t('billing.sepayModal.upgradeDesc')}
              </DialogDescription>
            </div>

            <div className={styles.layout}>
              {/* Cột trái: QR Code và đếm ngược */}
              <div className={styles.qrContainer}>
                <img
                  src={checkout.qrUrl}
                  alt={t('billing.sepayModal.qrAlt', { orderCode: checkout.orderCode })}
                  className={styles.qrImage}
                />
                <div className={styles.timer}>
                  <Clock size={15} />
                  <span>{t('billing.sepayModal.validFor', { time: formatTimer(secondsRemaining) })}</span>
                </div>
                <div className={styles.pulseStatus}>
                  <span className={styles.pulseDot} />
                  <span>{t('billing.sepayModal.waitingTransfer')}</span>
                </div>
              </div>

              {/* Cột phải: Thông tin chuyển khoản */}
              <div className={styles.detailsList}>
                <div className={styles.detailRow}>
                  <div className={styles.detailLabel}>
                    <span>{t('billing.sepayModal.receivingBank')}</span>
                    <span className={styles.detailValue}>{checkout.bankId || 'MBBank'}</span>
                  </div>
                </div>

                <div className={styles.detailRow}>
                  <div className={styles.detailLabel}>
                    <span>{t('billing.sepayModal.accountNumber')}</span>
                    <span className={styles.detailValue}>{checkout.accountNumber || '0000000001'}</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={`${styles.copyButton} ${copiedField === 'acc' ? styles.copied : ''}`}
                    onClick={() => copyToClipboard(checkout.accountNumber || '0000000001', 'acc')}
                  >
                    {copiedField === 'acc' ? <Check size={14} /> : <Copy size={14} />}
                    {copiedField === 'acc' ? t('billing.sepayModal.copied') : t('billing.sepayModal.copy')}
                  </Button>
                </div>

                <div className={styles.detailRow}>
                  <div className={styles.detailLabel}>
                    <span>{t('billing.sepayModal.accountHolder')}</span>
                    <span className={styles.detailValue}>{checkout.accountHolder || 'HO KINH DOANH SmartOmni'}</span>
                  </div>
                </div>

                <div className={styles.detailRow}>
                  <div className={styles.detailLabel}>
                    <span>{t('billing.sepayModal.amount')}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className={`${styles.detailValue} ${styles.amountValue}`}>
                        {formatVnd(checkout.amount, locale)}
                      </span>
                      <span className={styles.autoLockBadge}>{t('billing.sepayModal.autoLockBadge')}</span>
                    </div>
                  </div>
                </div>

                <div className={`${styles.detailRow} ${styles.memoRow}`}>
                  <div className={styles.detailLabel}>
                    <span>{t('billing.sepayModal.transferMemo')}</span>
                    <span className={`${styles.detailValue} ${styles.memoValue}`}>
                      {checkout.memo || checkout.orderCode}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={`${styles.copyButton} ${copiedField === 'memo' ? styles.copied : ''}`}
                    onClick={() => copyToClipboard(checkout.memo || checkout.orderCode, 'memo')}
                  >
                    {copiedField === 'memo' ? <Check size={14} /> : <Copy size={14} />}
                    {copiedField === 'memo' ? t('billing.sepayModal.copied') : t('billing.sepayModal.copy')}
                  </Button>
                </div>

                <div className={styles.memoNotice}>
                  {t('billing.sepayModal.memoNotice')}
                </div>

                <details className={styles.simulationBox}>
                  <summary className={styles.simulationHeader}>{t('billing.sepayModal.simulationHeader')}</summary>
                  <p className={styles.simulationText}>
                    {t('billing.sepayModal.simulationText')}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isSimulating}
                    onClick={handleSimulatePayment}
                    className={styles.simulateBtn}
                  >
                    {isSimulating ? <Loader2 size={15} className="animate-spin" /> : null}
                    {isSimulating ? t('billing.sepayModal.processingTransaction') : t('billing.sepayModal.simulateButton')}
                  </Button>
                  {simError && <p className={styles.simulationError}>{simError}</p>}
                </details>
              </div>
            </div>

            <div className={styles.footer}>
              <Button variant="outline" onClick={onClose}>
                {t('billing.sepayModal.cancel')}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
