import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { Button } from '@/shared/ui/button'
import { StatusBadge } from '@/shared/ui/status-badge'
import { useI18n } from '@/shared/i18n'
import { dateTime } from '../apiHelpers'
import { importStatusLabel } from '../importStatus'
import styles from '../ImportHistory.module.css'

export default function ImportRunDialog({ report, onClose }) {
  const { t } = useI18n()
  return <Dialog open={Boolean(report)} onOpenChange={open => { if (!open) onClose() }}><DialogContent className={styles.dialog}>
    <header className={styles.dialogHeader}><DialogTitle>{t('channels.catalog.reportTitle', { id: report?.id ?? '—' })}</DialogTitle><DialogDescription asChild><div><StatusBadge status={report?.status}>{importStatusLabel(report?.status, t)}</StatusBadge><p>{dateTime(report?.startedAt)} → {dateTime(report?.finishedAt)}</p></div></DialogDescription></header>
    {report && <div className={styles.dialogBody}>
      <dl className={styles.metrics}>{[['productsSeen', report.productsSeen], ['created', report.productsCreated], ['updated', report.productsUpdated], ['skuLinks', report.skusLinked]].map(([key, count]) => <div key={key}><dt>{t('channels.catalog.metrics.' + key)}</dt><dd>{count ?? 0}</dd></div>)}</dl>
      {report.skuLimitReached && <p className={styles.notice} role="alert"><StatusBadge tone="warning">{t('channels.history.limitReached')}</StatusBadge> {t('channels.catalog.skuLimitReached')}</p>}
      {report.errorMessage && <p className={styles.notice} role="alert"><StatusBadge tone="error">{t('channels.history.actionFailed')}</StatusBadge> {report.errorMessage}</p>}
      {report.items?.length ? <div className={styles.dialogTable}><table className={styles.table} aria-label={t('channels.catalog.itemsTableLabel')}><thead><tr>{['itemSku', 'result', 'details'].map(key => <th key={key} scope="col">{t('channels.catalog.itemsHeadings.' + key)}</th>)}</tr></thead><tbody>{report.items.map((item, index) => <tr key={index}><td>{item.externalProductId}<small>{item.externalSkuId || '—'}</small></td><td><StatusBadge status={item.outcome}>{item.outcome}</StatusBadge></td><td>{item.message || '—'}</td></tr>)}</tbody></table></div> : <p className={styles.notice}>{t('channels.catalog.noItemErrors')}</p>}
      {report.itemsOmitted > 0 && <p className={styles.notice}>{t('channels.catalog.itemsOmitted', { count: report.itemsOmitted })}</p>}
    </div>}
    <footer className={styles.dialogFooter}><Button variant="outline" onClick={onClose}>{t('channels.history.close')}</Button></footer>
  </DialogContent></Dialog>
}
