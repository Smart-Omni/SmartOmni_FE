import { useState, useEffect } from 'react'
import { Copy, Check, AlertTriangle } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { DataTable, Feedback, OwnerPanel, SummaryMetrics } from '@/features/portal/components/OwnerWorkspaceUI'
import { subscriptionApi } from '@/services/api/subscription'
import SepayVietQrModal from '@/features/portal/components/SepayVietQrModal'
import { useI18n } from '@/shared/i18n'
import styles from '@/features/portal/OwnerWorkspace.module.css'

function money(amount, locale = 'vi-VN') {
  if (!amount && amount !== 0) return '0 ₫'
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(amount)
}

export default function ApiBilling() {
  const { t, locale } = useI18n()
  const [invoices, setInvoices] = useState([])
  const [summary, setSummary] = useState(null)
  const [revision, setRevision] = useState(0)
  const [loadedRevision, setLoadedRevision] = useState(-1)
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [selectedInvoice, setSelectedInvoice] = useState(null)
  const [checkoutData, setCheckoutData] = useState(null)
  const [isCheckingOut, setIsCheckingOut] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [copiedCode, setCopiedCode] = useState(false)

  const loading = loadedRevision !== revision

  useEffect(() => {
    let active = true
    Promise.all([
      subscriptionApi.getInvoices().catch(() => []),
      subscriptionApi.getSummary().catch(() => null),
    ]).then(([list, sum]) => {
      if (!active) return
      if (Array.isArray(list)) setInvoices(list)
      if (sum) setSummary(sum)
      setLoadedRevision(revision)
    })
    return () => { active = false }
  }, [revision])

  const isPro = Boolean(
    summary?.isPro ||
    summary?.pro ||
    summary?.planName === 'PRO' ||
    invoices.some(inv => String(inv.status).toUpperCase() === 'PAID')
  )
  const canRenewEarly = summary?.canRenewEarly
  const daysRemaining = summary?.daysRemaining ?? 0

  const handleUpgrade = async () => {
    setIsCheckingOut(true)
    setFeedback(null)
    try {
      const data = await subscriptionApi.checkout()
      setCheckoutData(data)
    } catch (err) {
      setFeedback({ error: true, message: err.message || t('billing.errors.checkoutFailed') })
    } finally {
      setIsCheckingOut(false)
    }
  }

  const handlePaymentSuccess = () => {
    setFeedback({ message: t('billing.feedback.paymentSuccess') })
    setRevision(value => value + 1)
  }

  const copyToClipboard = async text => {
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
      setCopiedCode(true)
      setTimeout(() => setCopiedCode(false), 2000)
    } catch (err) {
      console.error('Failed to copy:', err)
    }
  }

  const filteredInvoices = invoices.filter(item => statusFilter === 'ALL' || String(item.status).toUpperCase() === statusFilter)

  return (
    <>
      <SummaryMetrics
        items={[
          [t('billing.metrics.currentPlan'), isPro ? t('billing.metrics.proPlanName') : t('billing.metrics.freeTier')],
          [t('billing.metrics.paymentMethod'), t('billing.metrics.automaticVietQr')],
          [t('billing.metrics.totalInvoices'), invoices.length],
        ]}
      />

      {/* Early Renewal Warning Banner (4-5 days before expiry) */}
      {isPro && canRenewEarly && (
        <div style={{
          background: '#fffbeb',
          border: '1px solid #fef3c7',
          borderRadius: 12,
          padding: '16px 20px',
          marginBottom: 20,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 16,
          flexWrap: 'wrap',
          boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
        }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <div style={{
              background: '#fef3c7',
              borderRadius: '50%',
              padding: 8,
              color: '#d97706',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <AlertTriangle size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#92400e', marginBottom: 4 }}>
                <span>{t('billing.earlyRenewal.title', { days: daysRemaining })}</span>
              </div>
              <p style={{ margin: 0, fontSize: 13, color: '#b45309', lineHeight: 1.5 }}>
                {t('billing.earlyRenewal.descBefore')}<strong>{summary?.periodEnd || t('billing.earlyRenewal.upcomingDate')}</strong>{t('billing.earlyRenewal.descAfter')}
              </p>
            </div>
          </div>
          <Button
            style={{ background: '#d97706', color: '#ffffff', fontWeight: 600, flexShrink: 0 }}
            disabled={isCheckingOut}
            onClick={handleUpgrade}
          >
            {isCheckingOut ? t('billing.earlyRenewal.creatingQr') : t('billing.earlyRenewal.renewButton')}
          </Button>
        </div>
      )}

      <OwnerPanel title={t('billing.plans.title')}>
        <p>{t('billing.plans.subtitle')}</p>
        <div className={styles.grid}>
          {/* Free Plan */}
          <article className={styles.plan}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3>{t('billing.plans.free.name')}{!isPro ? t('billing.plans.currentPlanSuffix') : ''}</h3>
              {!isPro && <span style={{ background: '#f1f5f9', color: '#475569', fontSize: '11px', fontWeight: 600, padding: '2px 8px', borderRadius: '4px' }}>{t('billing.plans.activeBadge')}</span>}
            </div>
            <p style={{ fontWeight: 700, fontSize: '18px', color: '#0f172a' }}>0 ₫ <span style={{ fontSize: '13px', fontWeight: 400, color: '#64748b' }}>{t('billing.plans.perMonth')}</span></p>
            <ul>
              <li>{t('billing.plans.free.feature1')}</li>
              <li>{t('billing.plans.free.feature2')}</li>
              <li>{t('billing.plans.free.feature3')}</li>
            </ul>
            <p className={styles.note}>{t('billing.plans.free.note')}</p>
            <Button variant="outline" disabled style={{ color: '#64748b' }}>
              {!isPro ? t('billing.plans.free.activeButton') : t('billing.plans.free.inactiveButton')}
            </Button>
          </article>

          {/* Pro Plan */}
          <article className={styles.plan} style={{ borderColor: isPro ? '#22c55e' : '#2563eb', background: isPro ? 'rgba(34, 197, 94, 0.03)' : 'rgba(37, 99, 235, 0.02)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3>{t('billing.plans.pro.name')}{isPro ? t('billing.plans.currentPlanSuffix') : ''}</h3>
              {isPro && (
                <span style={{
                  background: canRenewEarly ? '#fef3c7' : '#dcfce7',
                  color: canRenewEarly ? '#b45309' : '#15803d',
                  fontSize: '11px',
                  fontWeight: 600,
                  padding: '2px 8px',
                  borderRadius: '4px',
                }}>
                  {canRenewEarly ? t('billing.plans.expiringSoonBadge', { days: daysRemaining }) : t('billing.plans.activeBadge')}
                </span>
              )}
            </div>
            <p style={{ fontWeight: 700, fontSize: '18px', color: '#0f172a' }}>499,000 ₫ <span style={{ fontSize: '13px', fontWeight: 400, color: '#64748b' }}>{t('billing.plans.perMonth')}</span></p>
            <ul>
              <li>{t('billing.plans.pro.feature1')}</li>
              <li>{t('billing.plans.pro.feature2')}</li>
              <li>{t('billing.plans.pro.feature3')}</li>
              <li>{t('billing.plans.pro.feature4')}</li>
              <li>{t('billing.plans.pro.feature5')}</li>
            </ul>
            <p className={styles.note}>{t('billing.plans.pro.note')}</p>
            {isPro ? (
              canRenewEarly ? (
                <Button
                  style={{ background: '#d97706', color: '#ffffff', fontWeight: 600 }}
                  disabled={isCheckingOut}
                  onClick={handleUpgrade}
                >
                  {isCheckingOut ? t('billing.earlyRenewal.creatingQr') : t('billing.plans.pro.renewEarlyButton', { days: daysRemaining })}
                </Button>
              ) : (
                <Button variant="outline" disabled style={{ borderColor: '#22c55e', color: '#15803d' }}>
                  {t('billing.plans.pro.activeButton', { days: daysRemaining })}
                </Button>
              )
            ) : (
              <Button
                style={{ background: '#2563eb', color: '#ffffff' }}
                disabled={isCheckingOut}
                onClick={handleUpgrade}
              >
                {isCheckingOut ? t('billing.earlyRenewal.creatingQr') : t('billing.plans.pro.upgradeButton')}
              </Button>
            )}
          </article>
        </div>
      </OwnerPanel>

      <OwnerPanel title={t('billing.invoices.title')}>
        <div className={styles.filters}>
          <label className={styles.field}>{t('billing.invoices.statusLabel')}
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="ALL">{t('billing.invoices.statusAll')}</option>
              <option value="PAID">{t('billing.invoices.statusPaid')}</option>
              <option value="PENDING">{t('billing.invoices.statusPending')}</option>
              <option value="FAILED">{t('billing.invoices.statusFailed')}</option>
            </select>
          </label>
        </div>

        {loading ? (
          <p>{t('billing.invoices.loading')}</p>
        ) : filteredInvoices.length === 0 ? (
          <p style={{ color: '#64748b', fontSize: '14px', padding: '12px 0' }}>
            {t('billing.invoices.empty')}
          </p>
        ) : (
          <DataTable
            label={t('billing.invoices.tableLabel')}
            headings={[
              t('billing.invoices.headings.invoiceNumber'),
              t('billing.invoices.headings.transferReference'),
              t('billing.invoices.headings.servicePeriod'),
              t('billing.invoices.headings.amount'),
              t('billing.invoices.headings.status'),
              t('billing.invoices.headings.dueDate'),
              t('billing.invoices.headings.actions'),
            ]}
          >
            {filteredInvoices.map(inv => (
              <tr key={inv.id}>
                <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{inv.invoiceNumber || `INV-${inv.id}`}</td>
                <td style={{ fontFamily: 'monospace', fontSize: 13, color: '#15803d', fontWeight: 600 }}>
                  {inv.paymentCode || `PRO000${inv.id}`}
                </td>
                <td>{inv.period || t('billing.invoices.defaultPeriod')}</td>
                <td style={{ fontWeight: 600 }}>{money(inv.amount, locale)}</td>
                <td>
                  <span
                    className={styles.status}
                    style={{
                      color: String(inv.status).toUpperCase() === 'PAID' ? '#15803d' : String(inv.status).toUpperCase() === 'PENDING' ? '#b45309' : '#dc2626',
                      background: String(inv.status).toUpperCase() === 'PAID' ? '#dcfce7' : String(inv.status).toUpperCase() === 'PENDING' ? '#fef3c7' : '#fee2e2',
                    }}
                  >
                    {String(inv.status).toUpperCase()}
                  </span>
                </td>
                <td>{inv.dueDate || '—'}</td>
                <td>
                  <Button variant="outline" size="sm" onClick={() => setSelectedInvoice(inv)}>
                    {t('billing.invoices.detailsButton')}
                  </Button>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </OwnerPanel>

      <Feedback value={feedback} />

      {/* Invoice Details Dialog */}
      <Dialog open={Boolean(selectedInvoice)} onOpenChange={open => { if (!open) setSelectedInvoice(null) }}>
        <DialogContent className={styles.dialog}>
          <DialogTitle>{t('billing.invoices.dialogTitle', { number: selectedInvoice?.invoiceNumber || `INV-${selectedInvoice?.id}` })}</DialogTitle>
          <DialogDescription>{t('billing.invoices.dialogDescription')}</DialogDescription>
          {selectedInvoice && (
            <dl className={styles.details}>
              <div>
                <dt>{t('billing.invoices.fields.invoiceNumber')}</dt>
                <dd style={{ fontFamily: 'monospace', fontWeight: 600 }}>{selectedInvoice.invoiceNumber || `INV-${selectedInvoice.id}`}</dd>
              </div>
              <div>
                <dt>{t('billing.invoices.fields.subscriptionPlan')}</dt>
                <dd>{t('billing.plans.pro.name')}</dd>
              </div>
              <div>
                <dt>{t('billing.invoices.fields.paymentMethod')}</dt>
                <dd>{selectedInvoice.paymentMethod || t('billing.invoices.fields.defaultPaymentMethod')}</dd>
              </div>
              <div>
                <dt>{t('billing.invoices.fields.transferReference')}</dt>
                <dd style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{
                    fontFamily: 'monospace',
                    fontWeight: 700,
                    color: '#15803d',
                    background: '#f0fdf4',
                    padding: '3px 8px',
                    borderRadius: 4,
                    border: '1px solid #bbf7d0',
                  }}>
                    {selectedInvoice.paymentCode || `PRO000${selectedInvoice.id}`}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    style={{ height: 26, padding: '0 8px', fontSize: 12, gap: 4 }}
                    onClick={() => copyToClipboard(selectedInvoice.paymentCode || `PRO000${selectedInvoice.id}`)}
                  >
                    {copiedCode ? <Check size={12} /> : <Copy size={12} />}
                    {copiedCode ? t('billing.invoices.copied') : t('billing.invoices.copy')}
                  </Button>
                </dd>
              </div>
              <div>
                <dt>{t('billing.invoices.fields.sepayTransactionId')}</dt>
                <dd style={{ fontFamily: 'monospace', color: '#0f172a' }}>{selectedInvoice.gatewayTransactionId || '—'}</dd>
              </div>
              <div>
                <dt>{t('billing.invoices.fields.billingPeriod')}</dt>
                <dd>{selectedInvoice.period || t('billing.invoices.defaultPeriod')}</dd>
              </div>
              <div>
                <dt>{t('billing.invoices.fields.amount')}</dt>
                <dd style={{ fontWeight: 600, color: '#16a34a' }}>{money(selectedInvoice.amount, locale)}</dd>
              </div>
              <div>
                <dt>{t('billing.invoices.fields.status')}</dt>
                <dd>
                  <span style={{
                    background: selectedInvoice.status === 'PAID' ? '#dcfce7' : '#fee2e2',
                    color: selectedInvoice.status === 'PAID' ? '#15803d' : '#dc2626',
                    padding: '2px 8px',
                    borderRadius: 4,
                    fontSize: 12,
                    fontWeight: 600,
                  }}>
                    {selectedInvoice.status}
                  </span>
                </dd>
              </div>
              <div>
                <dt>{t('billing.invoices.fields.paidAt')}</dt>
                <dd>{selectedInvoice.paidAt ? new Date(selectedInvoice.paidAt).toLocaleString(locale) : '—'}</dd>
              </div>
              <div>
                <dt>{t('billing.invoices.fields.dueDate')}</dt>
                <dd>{selectedInvoice.dueDate || '—'}</dd>
              </div>
            </dl>
          )}
        </DialogContent>
      </Dialog>

      <SepayVietQrModal
        open={Boolean(checkoutData)}
        checkout={checkoutData}
        onClose={() => setCheckoutData(null)}
        onSuccess={handlePaymentSuccess}
      />
    </>
  )
}
