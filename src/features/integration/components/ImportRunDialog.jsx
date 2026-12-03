import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { StatusBadge } from '@/shared/ui/status-badge'
import { statusTone } from '@/shared/ui/status-tone'
import { useI18n } from '@/shared/i18n'
import { dateTime } from '../apiHelpers'
import { importStatusLabel } from '../importStatus'
import styles from '../ImportHistory.module.css'

export default function ImportRunDialog({ report, onClose }) {
  const { t } = useI18n()
  const titleRef = useRef(null)
  const succeeded = statusTone(report?.status) === 'success' && !report?.errorMessage && !report?.skuLimitReached && !(report?.productsFailed > 0) && !(report?.skusUnmatched > 0) && !(report?.skusConflicted > 0)
  const processing = statusTone(report?.status) === 'processing'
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
      {report.skuLimitReached && <p className={styles.notice} role="alert"><StatusBadge tone="warning">{t('channels.history.limitReached')}</StatusBadge> {t('channels.catalog.skuLimitReached')}</p>}
      {report.errorMessage && <p className={styles.notice} role="alert"><StatusBadge tone="error">{t('channels.history.actionFailed')}</StatusBadge> {report.errorMessage}</p>}
      {report.items?.length ? <div className={styles.dialogTable}><table className={styles.table} aria-label={t('channels.catalog.itemsTableLabel')}><thead><tr>{['itemSku', 'result', 'details'].map(key => <th key={key} scope="col">{t('channels.catalog.itemsHeadings.' + key)}</th>)}</tr></thead><tbody>{report.items.map((item, index) => <tr key={index}><td>{item.externalProductId}<small>{item.externalSkuId || '—'}</small></td><td><StatusBadge status={item.outcome}>{item.outcome}</StatusBadge></td><td>{item.message || '—'}</td></tr>)}</tbody></table></div> : <p className={`${styles.outcome} ${succeeded ? styles.outcomeSuccess : ''}`}>{succeeded ? <CheckCircle2 size={16} aria-hidden="true" /> : <FileText size={16} aria-hidden="true" />}<span>{t(processing ? 'channels.history.detailsPending' : succeeded ? 'channels.catalog.noItemErrors' : 'channels.history.noItemDetails')}</span></p>}
      {report.itemsOmitted > 0 && <p className={styles.notice}>{t('channels.catalog.itemsOmitted', { count: report.itemsOmitted })}</p>}
    </div>}

  </DialogContent></Dialog>
}
import { useRef } from 'react'
import { CheckCircle2, FileText } from 'lucide-react'
