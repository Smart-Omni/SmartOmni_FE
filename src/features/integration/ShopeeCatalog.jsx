import { StatusBadge } from '@/shared/ui/status-badge'
import { useEffect, useState } from 'react'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { marketplaces, syncPriceSummary } from './marketplaces'
import { DataTable, Feedback, OwnerPanel, SummaryMetrics } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime, useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

export default function ShopeeCatalog({ screen, provider = 'shopee' }) {
  const { t } = useI18n()
  const { name, api } = marketplaces[provider]
  const resource = useApiResource(api.importRuns)
  const action = useApiAction()
  const [report, setReport] = useState(null)
  const runs = resource.data || []
  const running = runs.some(run => ['running', 'queued'].includes(run.status?.toLowerCase()))
  useEffect(() => {
    if (!running && !action.busy) return
    const timer = setInterval(resource.reload, 5000)
    return () => clearInterval(timer)
  }, [running, action.busy, resource.reload])
  return <><OwnerPanel title={screen === 'prices' ? t('channels.catalog.pricesTitle', { name }) : t('channels.catalog.importTitle', { name })}>
    <p>{screen === 'prices' ? t('channels.catalog.pricesDescription', { name }) : t('channels.catalog.importDescription', { name })}</p>
    <div className={styles.actions}><Button disabled={action.busy || running} onClick={() => action.run(api.importProducts, result => t('channels.catalog.importResultFeedback', { status: result.status, created: result.productsCreated, updated: result.productsUpdated, failed: result.productsFailed }), result => { setReport(result); resource.reload() })}>{action.busy ? t('channels.catalog.working') : t('channels.catalog.importProducts', { name })}</Button><Button variant="outline" disabled={action.busy} onClick={() => action.run(api.syncWarehouses, result => t('channels.catalog.warehousesSynced', { count: result.warehouses }))}>{t('channels.catalog.syncWarehouses')}</Button><Button variant="outline" disabled={action.busy} onClick={() => action.run(async () => {
      const result = await api.syncPrices()
      if (result.fetchError) throw new Error(t('channels.catalog.priceFetchFailed', { error: result.fetchError }))
      return result
    }, syncPriceSummary)}>{t('channels.catalog.syncPrices')}</Button><Button variant="outline" onClick={resource.reload}>{t('channels.catalog.refreshHistory')}</Button></div>
    <Feedback value={action.feedback} />{action.busy && <p role="status">{t('channels.catalog.processingStatus')}</p>}
  </OwnerPanel><OwnerPanel title={t('channels.catalog.resultsTitle')}><ResourceState resource={resource} />{!resource.loading && !resource.error && (runs.length ? <DataTable label={t('channels.catalog.historyTableLabel')} headings={[t('channels.catalog.historyHeadings.runStarted'), t('channels.catalog.historyHeadings.status'), t('channels.catalog.historyHeadings.products'), t('channels.catalog.historyHeadings.skuLinks'), t('channels.catalog.historyHeadings.action')]}>{runs.map(run => <tr key={run.id}><td>#{run.id}<p>{dateTime(run.startedAt)}</p></td><td><StatusBadge status={run.status}>{run.status}</StatusBadge><p>{run.errorMessage}</p></td><td>{t('channels.catalog.productsLine1', { seen: run.productsSeen, created: run.productsCreated, updated: run.productsUpdated })}<p>{t('channels.catalog.productsLine2', { skipped: run.productsSkipped, failed: run.productsFailed })}</p></td><td>{t('channels.catalog.skusLine1', { created: run.skusCreated, linked: run.skusLinked, unmatched: run.skusUnmatched })}<p>{t('channels.catalog.skusLine2', { conflicted: run.skusConflicted })}</p></td><td><Button variant="outline" onClick={() => setReport(run)}>{t('channels.catalog.viewDetails')}</Button></td></tr>)}</DataTable> : <p>{t('channels.catalog.emptyHistory')}</p>)}</OwnerPanel>
    {report && <OwnerPanel title={t('channels.catalog.reportTitle', { id: report.id })}><p>{report.status} · {dateTime(report.startedAt)} → {dateTime(report.finishedAt)}</p><SummaryMetrics items={[[t('channels.catalog.metrics.productsSeen'), report.productsSeen], [t('channels.catalog.metrics.created'), report.productsCreated], [t('channels.catalog.metrics.updated'), report.productsUpdated], [t('channels.catalog.metrics.skuLinks'), report.skusLinked]]} />{report.skuLimitReached && <p role="alert">{t('channels.catalog.skuLimitReached')}</p>}{report.errorMessage && <p role="alert" className={styles.error}>{report.errorMessage}</p>}{report.items?.length ? <DataTable label={t('channels.catalog.itemsTableLabel')} headings={[t('channels.catalog.itemsHeadings.itemSku'), t('channels.catalog.itemsHeadings.result'), t('channels.catalog.itemsHeadings.details')]}>{report.items.map((item, index) => <tr key={index}><td>{item.externalProductId} / {item.externalSkuId || '—'}</td><td>{item.outcome}</td><td>{item.message || '—'}</td></tr>)}</DataTable> : <p>{t('channels.catalog.noItemErrors')}</p>}{report.itemsOmitted > 0 && <p>{t('channels.catalog.itemsOmitted', { count: report.itemsOmitted })}</p>}</OwnerPanel>}
  </>
}
