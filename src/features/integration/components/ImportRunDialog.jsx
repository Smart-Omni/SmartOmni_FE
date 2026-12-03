import { useRef } from 'react'
import { AlertCircle, CheckCircle2, FileText } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { Button } from '@/shared/ui/button'
import { StatusBadge } from '@/shared/ui/status-badge'
import { statusTone } from '@/shared/ui/status-tone'
import { useI18n } from '@/shared/i18n'
import { dateTime } from '../apiHelpers'
import { importStatusLabel } from '../importStatus'
import styles from '../ImportHistory.module.css'

export default function ImportRunDialog({ report, provider = 'shopee', onClose }) {
  const { t } = useI18n()
  const titleRef = useRef(null)
  const hasIdentifier = value => value != null && !['', '-', '—'].includes(String(value).trim())
  const itemDetails = (report?.items || []).filter(item => hasIdentifier(item.externalProductId) || hasIdentifier(item.externalSkuId))
  const systemErrors = (report?.items || []).filter(item => !hasIdentifier(item.externalProductId) && !hasIdentifier(item.externalSkuId) && isFailure(item.outcome))
  const warehouseFailed = systemErrors.some(item => item.outcome?.toUpperCase() === 'WAREHOUSE_SYNC_FAILED')
  const errorMessage = report?.errorMessage || systemErrors.find(item => item.message)?.message
  const hasError = Boolean(errorMessage || systemErrors.length)
  const diagnosticMessages = [...new Set([report?.errorMessage, ...systemErrors.map(item => item.message)].filter(Boolean))]
  const diagnosticCodes = [...new Set(systemErrors.map(item => item.outcome).filter(Boolean))]
  const technicalError = /(?:httpStatus|requestId|transient)=/i.test(errorMessage || '')
  const succeeded = statusTone(report?.status) === 'success' && !hasError && !report?.skuLimitReached && !(report?.productsFailed > 0) && !(report?.skusUnmatched > 0) && !(report?.skusConflicted > 0)
  const processing = statusTone(report?.status) === 'processing'
  const needsReconnect = /connection needs reauthori[sz]ation/i.test(errorMessage || '')
  const channelName = provider === 'tiktok-shop' ? 'TikTok Shop' : 'Shopee'
  return <Dialog open={Boolean(report)} onOpenChange={open => { if (!open) onClose() }}><DialogContent className={styles.dialog} onOpenAutoFocus={event => { event.preventDefault(); titleRef.current?.focus() }}>
    <header className={styles.dialogHeader}>
      <DialogTitle ref={titleRef} tabIndex={-1}>{t('channels.catalog.reportTitle', { id: report?.id ?? '—' })}</DialogTitle>
      <StatusBadge status={report?.status}>{importStatusLabel(report?.status, t)}</StatusBadge>
      <DialogDescription className="sr-only">{t('channels.catalog.itemsTableLabel')}</DialogDescription>
    </header>
    {report && <div className={styles.dialogBody}>
      {(report.startedAt || report.finishedAt) && <dl className={styles.times}>
        <div><dt>{t('channels.history.startedAt')}</dt><dd>{dateTime(report.startedAt)}</dd></div>
        <div><dt>{t('channels.history.finishedAt')}</dt><dd>{dateTime(report.finishedAt)}</dd></div>
      </dl>}
      <dl className={styles.metrics}>{[['productsSeen', report.productsSeen], ['created', report.productsCreated], ['updated', report.productsUpdated], ['skuLinks', report.skusLinked]].map(([key, count]) => <div key={key}><dt>{t('channels.catalog.metrics.' + key)}</dt><dd>{count ?? 0}</dd></div>)}</dl>
      {report.skuLimitReached && <ReportIssue tone="warning" title={t('channels.history.limitReached')}>{t('channels.catalog.skuLimitReached')}</ReportIssue>}
      {hasError && <ReportIssue title={t(needsReconnect ? 'channels.history.reconnectTitle' : warehouseFailed ? 'channels.history.warehouseFailedTitle' : 'channels.history.importFailedTitle', { name: channelName })} action={(needsReconnect || warehouseFailed) && <Button asChild variant="outline" size="sm"><Link to={provider === 'tiktok-shop' ? '/merchant/shops?marketplace=tiktok-shop' : '/merchant/shops'} onClick={onClose}>{t('channels.history.checkConnection')}</Link></Button>} diagnostics={(technicalError || systemErrors.length > 0) && <details className={styles.diagnostics}><summary>{t('channels.history.errorDetails')}</summary>{diagnosticCodes.length > 0 && <p>{diagnosticCodes.join(' · ')}</p>}{diagnosticMessages.map(message => <p key={message}>{message}</p>)}</details>}>
        {needsReconnect ? t('channels.history.reconnectBody') : warehouseFailed ? t('channels.history.warehouseFailedBody') : technicalError || !errorMessage ? t('channels.history.systemFailureBody') : errorMessage}
      </ReportIssue>}
      {itemDetails.length ? <div className={styles.dialogTable}><table className={styles.table} aria-label={t('channels.catalog.itemsTableLabel')}><thead><tr>{['itemSku', 'result', 'details'].map(key => <th key={key} scope="col">{t('channels.catalog.itemsHeadings.' + key)}</th>)}</tr></thead><tbody>{itemDetails.map((item, index) => <tr key={index}><td>{item.externalProductId || '—'}<small>{item.externalSkuId || '—'}</small></td><td><StatusBadge status={item.outcome} tone={isFailure(item.outcome) ? 'error' : undefined}>{item.outcome}</StatusBadge></td><td>{item.message || '—'}</td></tr>)}</tbody></table></div> : !hasError && !report.skuLimitReached && <p className={`${styles.outcome} ${succeeded ? styles.outcomeSuccess : ''}`}>{succeeded ? <CheckCircle2 size={16} aria-hidden="true" /> : <FileText size={16} aria-hidden="true" />}<span>{t(processing ? 'channels.history.detailsPending' : succeeded ? 'channels.catalog.noItemErrors' : 'channels.history.noItemDetails')}</span></p>}
      {report.itemsOmitted > 0 && <p className={styles.notice}>{t('channels.catalog.itemsOmitted', { count: report.itemsOmitted })}</p>}
    </div>}

  </DialogContent></Dialog>
}

function ReportIssue({ title, tone = 'error', action, diagnostics, children }) {
  return <div className={styles.reportIssue} data-tone={tone} role="alert">
    <AlertCircle size={18} aria-hidden="true" />
    <div><h3>{title}</h3><p>{children}</p>{action && <div className={styles.issueAction}>{action}</div>}{diagnostics}</div>
  </div>
}

function isFailure(outcome) {
  const code = String(outcome || '').toUpperCase()
  return code === 'FAILED' || code === 'ERROR' || code.endsWith('_FAILED') || code.endsWith('_ERROR')
}
