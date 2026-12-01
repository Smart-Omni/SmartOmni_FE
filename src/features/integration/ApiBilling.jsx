import { useState, useEffect } from 'react'
import { Sparkles, Copy, Check, AlertTriangle } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { DataTable, Feedback, OwnerPanel, SummaryMetrics } from '@/features/portal/components/OwnerWorkspaceUI'
import { subscriptionApi } from '@/services/api/subscription'
import SepayVietQrModal from '@/features/portal/components/SepayVietQrModal'
import styles from '@/features/portal/OwnerWorkspace.module.css'

function money(amount) {
  if (!amount && amount !== 0) return '0 ₫'
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(amount)
}

export default function ApiBilling() {
  const [invoices, setInvoices] = useState([])
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [selectedInvoice, setSelectedInvoice] = useState(null)
  const [checkoutData, setCheckoutData] = useState(null)
  const [isCheckingOut, setIsCheckingOut] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [copiedCode, setCopiedCode] = useState(false)

  const loadData = async () => {
    try {
      setLoading(true)
      const [list, sum] = await Promise.all([
        subscriptionApi.getInvoices().catch(() => []),
        subscriptionApi.getSummary().catch(() => null),
      ])
      if (Array.isArray(list)) {
        setInvoices(list)
      }
      if (sum) {
        setSummary(sum)
      }
    } catch (err) {
      console.warn('Could not load billing data:', err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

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
      setFeedback({ error: true, message: err.message || 'Unable to start SePay checkout. Please try again.' })
    } finally {
      setIsCheckingOut(false)
    }
  }

  const handlePaymentSuccess = () => {
    setFeedback({ message: 'Your payment for SmartOmni Pro via SePay was successful.' })
    loadData()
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
          ['Current plan', isPro ? 'SmartOmni Pro' : 'Free Tier'],
          ['Payment method', 'Automatic VietQR (SePay)'],
          ['Total invoices', invoices.length],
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
                <span>Your SmartOmni Pro plan expires soon ({daysRemaining} days remaining)</span>
              </div>
              <p style={{ margin: 0, fontSize: 13, color: '#b45309', lineHeight: 1.5 }}>
                Your current billing period ends on <strong>{summary?.periodEnd || 'an upcoming date'}</strong>. Renew early to extend your subscription without interrupting AI assistance or marketplace connections.
              </p>
            </div>
          </div>
          <Button
            style={{ background: '#d97706', color: '#ffffff', fontWeight: 600, flexShrink: 0 }}
            disabled={isCheckingOut}
            onClick={handleUpgrade}
          >
            {isCheckingOut ? 'Creating VietQR...' : 'Renew Pro (499,000 ₫)'}
          </Button>
        </div>
      )}

      <OwnerPanel title="Plans & upgrades">
        <p>Choose a plan that fits your business. Upgrade to Pro to unlock all marketplace connections and AI assistance.</p>
        <div className={styles.grid}>
          {/* Free Plan */}
          <article className={styles.plan}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3>Free{!isPro ? ' · Current plan' : ''}</h3>
              {!isPro && <span style={{ background: '#f1f5f9', color: '#475569', fontSize: '11px', fontWeight: 600, padding: '2px 8px', borderRadius: '4px' }}>ACTIVE</span>}
            </div>
            <p style={{ fontWeight: 700, fontSize: '18px', color: '#0f172a' }}>0 ₫ <span style={{ fontSize: '13px', fontWeight: 400, color: '#64748b' }}>/ month</span></p>
            <ul>
              <li>Up to 100 products / SKUs</li>
              <li>Up to 1 marketplace connection</li>
              <li>Basic order and inventory management</li>
            </ul>
            <p className={styles.note}>A basic plan to get started.</p>
            <Button variant="outline" disabled style={{ color: '#64748b' }}>
              {!isPro ? 'Active' : 'Free plan'}
            </Button>
          </article>

          {/* Pro Plan */}
          <article className={styles.plan} style={{ borderColor: isPro ? '#22c55e' : '#2563eb', background: isPro ? 'rgba(34, 197, 94, 0.03)' : 'rgba(37, 99, 235, 0.02)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3>SmartOmni Pro{isPro ? ' · Current plan' : ''}</h3>
              {isPro && (
                <span style={{
                  background: canRenewEarly ? '#fef3c7' : '#dcfce7',
                  color: canRenewEarly ? '#b45309' : '#15803d',
                  fontSize: '11px',
                  fontWeight: 600,
                  padding: '2px 8px',
                  borderRadius: '4px',
                }}>
                  {canRenewEarly ? `EXPIRING SOON (${daysRemaining} days)` : 'ACTIVE'}
                </span>
              )}
            </div>
            <p style={{ fontWeight: 700, fontSize: '18px', color: '#0f172a' }}>499,000 ₫ <span style={{ fontSize: '13px', fontWeight: 400, color: '#64748b' }}>/ month</span></p>
            <ul>
              <li>Unlimited SKUs and products</li>
              <li>Automatic connections to Shopee and TikTok Shop</li>
              <li>AI Advisor for inventory forecasts and shopping trends</li>
              <li>Real-time inventory and price synchronization</li>
              <li>Automatic VietQR payments via SePay</li>
            </ul>
            <p className={styles.note}>A professional plan for multichannel sellers.</p>
            {isPro ? (
              canRenewEarly ? (
                <Button
                  style={{ background: '#d97706', color: '#ffffff', fontWeight: 600 }}
                  disabled={isCheckingOut}
                  onClick={handleUpgrade}
                >
                  {isCheckingOut ? 'Creating VietQR...' : `Renew Pro early (${daysRemaining} days remaining)`}
                </Button>
              ) : (
                <Button variant="outline" disabled style={{ borderColor: '#22c55e', color: '#15803d' }}>
                  Pro plan active ({daysRemaining} days remaining)
                </Button>
              )
            ) : (
              <Button
                style={{ background: '#2563eb', color: '#ffffff' }}
                disabled={isCheckingOut}
                onClick={handleUpgrade}
              >
                {isCheckingOut ? 'Creating VietQR...' : 'Upgrade to SmartOmni Pro (499,000 ₫)'}
              </Button>
            )}
          </article>
        </div>
      </OwnerPanel>

      <OwnerPanel title="Invoice history">
        <div className={styles.filters}>
          <label className={styles.field}>Invoice status
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="ALL">All statuses</option>
              <option value="PAID">Paid (PAID)</option>
              <option value="PENDING">Pending (PENDING)</option>
              <option value="FAILED">Failed (FAILED)</option>
            </select>
          </label>
        </div>

        {loading ? (
          <p>Loading invoices...</p>
        ) : filteredInvoices.length === 0 ? (
          <p style={{ color: '#64748b', fontSize: '14px', padding: '12px 0' }}>
            No invoices yet. Subscription invoices will be issued and stored here automatically after a successful payment.
          </p>
        ) : (
          <DataTable label="Invoice history" headings={['Invoice number', 'Transfer reference', 'Service period', 'Amount', 'Status', 'Due date', 'Actions']}>
            {filteredInvoices.map(inv => (
              <tr key={inv.id}>
                <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{inv.invoiceNumber || `INV-${inv.id}`}</td>
                <td style={{ fontFamily: 'monospace', fontSize: 13, color: '#15803d', fontWeight: 600 }}>
                  {inv.paymentCode || `PRO000${inv.id}`}
                </td>
                <td>{inv.period || '1 month'}</td>
                <td style={{ fontWeight: 600 }}>{money(inv.amount)}</td>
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
                    Details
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
          <DialogTitle>{`Invoice details ${selectedInvoice?.invoiceNumber || `INV-${selectedInvoice?.id}`}`}</DialogTitle>
          <DialogDescription>Subscription invoice details and bank reconciliation references for SmartOmni.</DialogDescription>
          {selectedInvoice && (
            <dl className={styles.details}>
              <div>
                <dt>Invoice number</dt>
                <dd style={{ fontFamily: 'monospace', fontWeight: 600 }}>{selectedInvoice.invoiceNumber || `INV-${selectedInvoice.id}`}</dd>
              </div>
              <div>
                <dt>Subscription plan</dt>
                <dd>SmartOmni Pro</dd>
              </div>
              <div>
                <dt>Payment method</dt>
                <dd>{selectedInvoice.paymentMethod || 'SePay bank transfer (VietQR)'}</dd>
              </div>
              <div>
                <dt>Transfer reference (memo)</dt>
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
                    {copiedCode ? 'Copied' : 'Copy'}
                  </Button>
                </dd>
              </div>
              <div>
                <dt>SePay transaction ID</dt>
                <dd style={{ fontFamily: 'monospace', color: '#0f172a' }}>{selectedInvoice.gatewayTransactionId || '—'}</dd>
              </div>
              <div>
                <dt>Billing period</dt>
                <dd>{selectedInvoice.period || '1 month'}</dd>
              </div>
              <div>
                <dt>Amount</dt>
                <dd style={{ fontWeight: 600, color: '#16a34a' }}>{money(selectedInvoice.amount)}</dd>
              </div>
              <div>
                <dt>Status</dt>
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
                <dt>Paid at</dt>
                <dd>{selectedInvoice.paidAt ? new Date(selectedInvoice.paidAt).toLocaleString('en-US') : '—'}</dd>
              </div>
              <div>
                <dt>Due date</dt>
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
