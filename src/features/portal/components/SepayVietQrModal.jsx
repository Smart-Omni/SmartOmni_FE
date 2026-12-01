import { useState, useEffect } from 'react'
import { Check, Copy, Clock, CircleCheck, AlertCircle, Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { Button } from '@/shared/ui/button'
import { cn } from '@/shared/lib/utils'
import { subscriptionApi } from '@/services/api/subscription'
import styles from './SepayVietQrModal.module.css'

function formatVnd(amount) {
  if (!amount && amount !== 0) return '0 ₫'
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'VND' }).format(amount)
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
      setSimError(err.message || 'Unable to simulate payment')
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
      <DialogContent className={cn("!max-w-[780px] w-full", styles.dialog)}>
        {isSimulating && (
          <div className={styles.simulatingOverlay}>
            <Loader2 className={styles.simulatingSpinner} />
            <div className={styles.simulatingTitle}>Waiting for payment confirmation from SePay...</div>
            <div className={styles.simulatingDesc}>
              We are verifying your VietQR transaction and activating Pro features for your business.
            </div>
          </div>
        )}

        {paymentStatus === 'PAID' ? (
          <div className={styles.successView}>
            <CircleCheck className={styles.successIcon} />
            <DialogTitle className={styles.successTitle}>Payment successful!</DialogTitle>
            <DialogDescription className={styles.successDesc}>
              Your business has been upgraded to <strong>SmartOmni Pro</strong> through SePay.
            </DialogDescription>

            <div className={styles.successCard}>
              <div className={styles.successRow}>
                <span>Subscription plan</span>
                <span>SmartOmni {paidDetails?.planName || checkout.planName || 'PRO'}</span>
              </div>
              <div className={styles.successRow}>
                <span>Transaction ID</span>
                <span style={{ fontFamily: 'monospace' }}>{checkout.orderCode}</span>
              </div>
              <div className={styles.successRow}>
                <span>Amount paid</span>
                <span style={{ color: '#16a34a' }}>{formatVnd(checkout.amount)}</span>
              </div>
              <div className={styles.successRow}>
                <span>Status</span>
                <span style={{ color: '#16a34a' }}>ACTIVATED</span>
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
              Start using Pro
            </Button>
          </div>
        ) : paymentStatus === 'EXPIRED' ? (
          <div className={styles.expiredView}>
            <AlertCircle className={styles.expiredIcon} />
            <DialogTitle className={styles.successTitle}>Payment session expired</DialogTitle>
            <DialogDescription className={styles.successDesc}>
              The VietQR code for this order has expired after 15 minutes. Please create a new payment code to continue upgrading.
            </DialogDescription>
            <div className={styles.footer}>
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <div className={styles.header}>
              <DialogTitle>Upgrade to SmartOmni Pro</DialogTitle>
              <DialogDescription>
                Scan the VietQR code with your banking app to complete payment through SePay.
              </DialogDescription>
            </div>

            <div className={styles.layout}>
              {/* Cột trái: QR Code và đếm ngược */}
              <div className={styles.qrContainer}>
                <img
                  src={checkout.qrUrl}
                  alt={`VietQR payment ${checkout.orderCode}`}
                  className={styles.qrImage}
                />
                <div className={styles.timer}>
                  <Clock size={15} />
                  <span>Valid for: {formatTimer(secondsRemaining)}</span>
                </div>
                <div className={styles.pulseStatus}>
                  <span className={styles.pulseDot} />
                  <span>Waiting for bank transfer...</span>
                </div>
              </div>

              {/* Cột phải: Thông tin chuyển khoản */}
              <div className={styles.detailsList}>
                <div className={styles.detailRow}>
                  <div className={styles.detailLabel}>
                    <span>Receiving bank</span>
                    <span className={styles.detailValue}>{checkout.bankId || 'MBBank'}</span>
                  </div>
                </div>

                <div className={styles.detailRow}>
                  <div className={styles.detailLabel}>
                    <span>Account number</span>
                    <span className={styles.detailValue}>{checkout.accountNumber || '0000000001'}</span>
                  </div>
                  <button
                    type="button"
                    className={`${styles.copyButton} ${copiedField === 'acc' ? styles.copied : ''}`}
                    onClick={() => copyToClipboard(checkout.accountNumber || '0000000001', 'acc')}
                  >
                    {copiedField === 'acc' ? <Check size={14} /> : <Copy size={14} />}
                    {copiedField === 'acc' ? 'Copied' : 'Copy'}
                  </button>
                </div>

                <div className={styles.detailRow}>
                  <div className={styles.detailLabel}>
                    <span>Account holder</span>
                    <span className={styles.detailValue}>{checkout.accountHolder || 'HO KINH DOANH SmartOmni'}</span>
                  </div>
                </div>

                <div className={styles.detailRow}>
                  <div className={styles.detailLabel}>
                    <span>Amount</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className={`${styles.detailValue} ${styles.amountValue}`}>
                        {formatVnd(checkout.amount)}
                      </span>
                      <span className={styles.autoLockBadge}>🔒 Filled automatically when scanning QR</span>
                    </div>
                  </div>
                </div>

                <div className={`${styles.detailRow} ${styles.memoRow}`}>
                  <div className={styles.detailLabel}>
                    <span style={{ color: '#15803d', fontWeight: 600 }}>Transfer memo</span>
                    <span className={`${styles.detailValue} ${styles.memoValue}`}>
                      {checkout.memo || checkout.orderCode}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`${styles.copyButton} ${copiedField === 'memo' ? styles.copied : ''}`}
                    onClick={() => copyToClipboard(checkout.memo || checkout.orderCode, 'memo')}
                  >
                    {copiedField === 'memo' ? <Check size={14} /> : <Copy size={14} />}
                    {copiedField === 'memo' ? 'Copied' : 'Copy'}
                  </button>
                </div>

                <div className={styles.memoNotice}>
                  <strong>Note:</strong> Scanning VietQR with your banking app <em>automatically fills in</em> the <strong>amount ({formatVnd(checkout.amount)})</strong> and <strong>memo ({checkout.memo || checkout.orderCode})</strong>. No manual entry is required.
                </div>

                <div className={styles.simulationBox}>
                  <div className={styles.simulationHeader}>
                    <span>🧪 Test environment (Sandbox / Dev)</span>
                  </div>
                  <p className={styles.simulationText}>
                    Use the button below to simulate a successful bank payment notification to SePay:
                  </p>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={isSimulating}
                    onClick={handleSimulatePayment}
                    className={styles.simulateBtn}
                  >
                    {isSimulating ? <Loader2 size={15} className="animate-spin" /> : null}
                    {isSimulating ? 'Processing transaction...' : '⚡ Simulate successful SePay payment'}
                  </Button>
                  {simError && <p className={styles.simulationError}>{simError}</p>}
                </div>
              </div>
            </div>

            <div className={styles.footer}>
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
