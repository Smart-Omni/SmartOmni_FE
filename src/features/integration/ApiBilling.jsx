import { StatusBadge } from '@/shared/ui/status-badge'
import { useState, useEffect } from 'react'
import { Copy, Check } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { subscriptionApi } from '@/services/api/subscription'
import SepayVietQrModal from '@/features/portal/components/SepayVietQrModal'
import { useI18n } from '@/shared/i18n'
import { LoadingState } from '@/shared/ui/loading-state'
import WorkspaceFilter from './WorkspaceFilter'
import styles from './ApiBilling.module.css'
import workspace from './OrderHubWorkspace.module.css'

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

  const invoiceHeadings = ['invoiceNumber', 'transferReference', 'servicePeriod', 'amount', 'status', 'dueDate', 'actions']
  const invoiceStatusLabel = status => {
    const key = { PAID: 'paidLabel', PENDING: 'pendingLabel', FAILED: 'failedLabel' }[String(status).toUpperCase()]
    return key ? t('billing.invoices.' + key) : String(status).toUpperCase()
  }

  return (
    <div className={styles.billing}>
      <section className={styles.overview} aria-labelledby="billing-title">
        <header className={workspace.header}><h1 id="billing-title">{t('portal.nav.items.subscriptionBilling')}</h1></header>
      <dl className={styles.summary} aria-label={t('billing.summary.label')}>
        <div><dt>{t('billing.metrics.currentPlan')}</dt><dd>{loading ? '—' : isPro ? t('billing.metrics.proPlanName') : t('billing.metrics.freeTier')}</dd></div>
        <div><dt>{t('billing.summary.periodEnd')}</dt><dd>{loading ? '—' : isPro ? summary?.periodEnd || '—' : t('billing.summary.freePeriod')}</dd></div>
        <div className={styles.paymentMethod}><dt>{t('billing.metrics.paymentMethod')}</dt><dd>{t('billing.metrics.automaticVietQr')}</dd></div>
      </dl>

      {isPro && canRenewEarly && <div className={styles.renewal}>
        <div><strong>{t('billing.earlyRenewal.title', { days: daysRemaining })}</strong>
          <p>{t('billing.summary.renewalDescription')}</p></div>
        <Button variant="outline" disabled={isCheckingOut} onClick={handleUpgrade}>
          {isCheckingOut ? t('billing.earlyRenewal.creatingQr') : t('billing.earlyRenewal.renewButton')}
        </Button>
      </div>}
      {feedback && <div className={styles.feedback}><Feedback value={feedback} /></div>}

      <section className={styles.invoices} aria-labelledby="billing-invoices-title">
        <header className={styles.sectionHeader}>
          <div><h2 id="billing-invoices-title">{t('billing.invoices.title')}</h2>
            <p>{t('billing.invoices.description')}</p></div>
          <WorkspaceFilter label={t('billing.invoices.statusLabel')} value={statusFilter} onChange={setStatusFilter}
            options={['ALL', 'PAID', 'PENDING', 'FAILED'].map(value => ({ value, label: t('billing.invoices.' + { ALL: 'statusAll', PAID: 'paidLabel', PENDING: 'pendingLabel', FAILED: 'failedLabel' }[value]) }))} />
        </header>
        {loading ? <LoadingState title={t('billing.invoices.loading')} /> : filteredInvoices.length === 0
          ? <p className={styles.empty}>{t(invoices.length ? 'billing.invoices.noMatches' : 'billing.invoices.empty')}</p>
          : <div className={styles.tableWrap}><table className={styles.table} aria-label={t('billing.invoices.tableLabel')}>
            <thead><tr>{invoiceHeadings.map(key => <th key={key} scope="col">{t('billing.invoices.headings.' + key)}</th>)}</tr></thead>
            <tbody>{filteredInvoices.map(inv => <tr key={inv.id}>
              <td data-label={t('billing.invoices.headings.invoiceNumber')}><strong>{inv.invoiceNumber || `INV-${inv.id}`}</strong></td>
              <td data-label={t('billing.invoices.headings.transferReference')}>{inv.paymentCode || `PRO000${inv.id}`}</td>
              <td data-label={t('billing.invoices.headings.servicePeriod')}>{inv.period || t('billing.invoices.defaultPeriod')}</td>
              <td data-label={t('billing.invoices.headings.amount')} className={styles.amount}>{money(inv.amount, locale)}</td>
              <td data-label={t('billing.invoices.headings.status')}><StatusBadge status={String(inv.status).toUpperCase()}>{invoiceStatusLabel(inv.status)}</StatusBadge></td>
              <td data-label={t('billing.invoices.headings.dueDate')}>{inv.dueDate || '—'}</td>
              <td className={styles.invoiceActions}><Button variant="outline" size="sm" onClick={() => setSelectedInvoice(inv)}>{t('billing.invoices.detailsButton')}</Button></td>
            </tr>)}</tbody>
          </table></div>}
        {!loading && <p className={styles.invoiceCount}>{t('billing.invoices.count', { count: filteredInvoices.length, total: invoices.length })}</p>}
      </section>

      </section>

      <section className={styles.plans} aria-label={t('billing.plans.title')}>
        {[false, true].map(pro => <article key={String(pro)} className={`${styles.plan} ${pro ? styles.pro : ''}`} data-gradient-rim={pro ? '' : undefined} aria-label={t(`billing.plans.${pro ? 'pro' : 'free'}.name`)}>
          <header className={styles.planHeader}>
            <h2>{t(`billing.plans.${pro ? 'pro' : 'free'}.name`)}</h2>
            {!loading && pro === isPro && <span className={styles.activeBadge}>{pro && canRenewEarly ? t('billing.plans.expiringSoonBadge', { days: daysRemaining }) : t('billing.plans.activeBadge')}</span>}
          </header>
          <p className={styles.planDescription}>{t(`billing.plans.${pro ? 'pro' : 'free'}.note`)}</p>
          <p className={styles.price}>{money(pro ? 499000 : 0, locale)} <span>{t('billing.plans.perMonth')}</span></p>
          <ul className={styles.features}>{Array.from({ length: pro ? 5 : 3 }, (_, i) => <li key={i}><Check size={16} aria-hidden="true" /><span>{t(`billing.plans.${pro ? 'pro' : 'free'}.feature${i + 1}`)}</span></li>)}</ul>
          <div className={styles.planActions}>
            {pro ? <Button className={styles.proButton} variant="outline" disabled={loading || isCheckingOut || (isPro && !canRenewEarly)} onClick={handleUpgrade}>
              {isCheckingOut ? t('billing.earlyRenewal.creatingQr') : isPro ? canRenewEarly ? t('billing.plans.pro.renewEarlyButton', { days: daysRemaining }) : t('billing.plans.pro.activeButton', { days: daysRemaining }) : t('billing.plans.pro.upgradeButton')}
            </Button> : <Button variant="outline" disabled>{t(isPro ? 'billing.plans.free.inactiveButton' : 'billing.plans.free.activeButton')}</Button>}
          </div>
        </article>)}
      </section>

      <Dialog open={Boolean(selectedInvoice)} onOpenChange={open => { if (!open) setSelectedInvoice(null) }}>
        <DialogContent className={styles.dialog}>
          <DialogTitle>{t('billing.invoices.dialogTitle', { number: selectedInvoice?.invoiceNumber || `INV-${selectedInvoice?.id}` })}</DialogTitle>
          <DialogDescription>{t('billing.invoices.dialogDescription')}</DialogDescription>
          {selectedInvoice && <dl className={styles.details}>
            <div><dt>{t('billing.invoices.fields.invoiceNumber')}</dt><dd>{selectedInvoice.invoiceNumber || `INV-${selectedInvoice.id}`}</dd></div>
            <div><dt>{t('billing.invoices.fields.subscriptionPlan')}</dt><dd>{t('billing.plans.pro.name')}</dd></div>
            <div><dt>{t('billing.invoices.fields.paymentMethod')}</dt><dd>{selectedInvoice.paymentMethod || t('billing.invoices.fields.defaultPaymentMethod')}</dd></div>
            <div><dt>{t('billing.invoices.fields.transferReference')}</dt><dd className={styles.copyReference}><code>{selectedInvoice.paymentCode || `PRO000${selectedInvoice.id}`}</code>
              <Button type="button" variant="outline" size="sm" onClick={() => copyToClipboard(selectedInvoice.paymentCode || `PRO000${selectedInvoice.id}`)}>
                {copiedCode ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}{t(copiedCode ? 'billing.invoices.copied' : 'billing.invoices.copy')}
              </Button></dd></div>
            <div><dt>{t('billing.invoices.fields.sepayTransactionId')}</dt><dd>{selectedInvoice.gatewayTransactionId || '—'}</dd></div>
            <div><dt>{t('billing.invoices.fields.billingPeriod')}</dt><dd>{selectedInvoice.period || t('billing.invoices.defaultPeriod')}</dd></div>
            <div><dt>{t('billing.invoices.fields.amount')}</dt><dd>{money(selectedInvoice.amount, locale)}</dd></div>
            <div><dt>{t('billing.invoices.fields.status')}</dt><dd><StatusBadge status={String(selectedInvoice.status).toUpperCase()}>{invoiceStatusLabel(selectedInvoice.status)}</StatusBadge></dd></div>
            <div><dt>{t('billing.invoices.fields.paidAt')}</dt><dd>{selectedInvoice.paidAt ? new Date(selectedInvoice.paidAt).toLocaleString(locale) : '—'}</dd></div>
            <div><dt>{t('billing.invoices.fields.dueDate')}</dt><dd>{selectedInvoice.dueDate || '—'}</dd></div>
          </dl>}
        </DialogContent>
      </Dialog>
      <SepayVietQrModal open={Boolean(checkoutData)} checkout={checkoutData} onClose={() => setCheckoutData(null)} onSuccess={handlePaymentSuccess} />
    </div>
  )
}
