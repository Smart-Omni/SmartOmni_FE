import { useEffect, useState } from 'react'
import { ChevronDown, RefreshCw, Search, X } from 'lucide-react'
import { DropdownMenu, Select } from 'radix-ui'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { StatusBadge } from '@/shared/ui/status-badge'
import { statusTone } from '@/shared/ui/status-tone'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { marketplaces, syncPriceSummary } from './marketplaces'
import { useApiResource } from './useApiResource'
import { dateTime, useApiAction } from './apiHelpers'
import ImportRunDialog from './components/ImportRunDialog'
import { importStatusLabel } from './importStatus'
import ui from '@/features/catalog/ProductsPage.module.css'
import styles from './ImportHistory.module.css'

export default function ShopeeCatalog({ screen, provider = 'shopee', onProviderChange }) {
  const { t } = useI18n()
  const { name, api } = marketplaces[provider]
  const resource = useApiResource(api.importRuns)
  const action = useApiAction()
  const [report, setReport] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('ALL')
  const runs = resource.data || []
  const running = runs.some(run => ['RUNNING', 'QUEUED', 'IN_PROGRESS', 'PROCESSING'].includes(run.status?.toUpperCase()))
  useEffect(() => {
    if (!running && !action.busy) return
    const timer = setInterval(resource.reload, 5000)
    return () => clearInterval(timer)
  }, [running, action.busy, resource.reload])
  const options = ['ALL', 'success', 'processing', 'warning', 'error']
  const visible = runs.filter(run => (filter === 'ALL' || statusTone(run.status) === filter)
    && [run.id, run.status, importStatusLabel(run.status, t), run.errorMessage, dateTime(run.startedAt)].some(value => String(value ?? '').toLowerCase().includes(query.trim().toLowerCase())))
  const clearFilters = () => { setQuery(''); setFilter('ALL') }
  const importProducts = () => action.run(api.importProducts,
    result => t('channels.catalog.importResultFeedback', { status: result.status, created: result.productsCreated ?? 0, updated: result.productsUpdated ?? 0, failed: result.productsFailed ?? 0 }),
    result => { setReport(result); resource.reload() })
  return <div className={ui.page}>
    <section className={ui.surface} aria-labelledby="import-history-title">
      <header className={ui.header}>
        <h1 id="import-history-title">{screen === 'prices' ? t('channels.catalog.pricesTitle', { name }) : t('portal.nav.items.productImportsLog')}</h1>
        <div className={ui.headerActions}>
          <Button variant="outline" disabled={resource.loading || action.busy} onClick={resource.reload}><RefreshCw size={16} aria-hidden="true" />{t('channels.history.refresh')}</Button>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild><Button variant="outline" disabled={action.busy || running} statusTone={action.busy || running ? 'processing' : undefined}><RefreshCw size={16} className={action.busy || running ? 'animate-spin' : undefined} aria-hidden="true" />{t(action.busy || running ? 'channels.catalog.working' : 'channels.history.sync')}<ChevronDown size={14} aria-hidden="true" /></Button></DropdownMenu.Trigger>
            <DropdownMenu.Portal><DropdownMenu.Content className={ui.syncMenu} align="end" sideOffset={8} collisionPadding={16}>
              <DropdownMenu.Item className={ui.syncMenuItem} onSelect={importProducts}><MarketplaceLogo marketplace={provider === 'shopee' ? 'shopee' : 'tiktok'} size={24} decorative /><span>{t('channels.catalog.importProducts', { name })}</span></DropdownMenu.Item>
              <DropdownMenu.Item className={ui.syncMenuItem} onSelect={() => action.run(api.syncWarehouses, result => t('channels.catalog.warehousesSynced', { count: result.warehouses }))}>{t('channels.catalog.syncWarehouses')}</DropdownMenu.Item>
              <DropdownMenu.Item className={ui.syncMenuItem} onSelect={() => action.run(async () => { const result = await api.syncPrices(); if (result.fetchError) throw new Error(t('channels.catalog.priceFetchFailed', { error: result.fetchError })); return result }, syncPriceSummary)}>{t('channels.catalog.syncPrices')}</DropdownMenu.Item>
            </DropdownMenu.Content></DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </header>
      <div className={ui.toolbar}>
        <div className={ui.search}><Search size={16} aria-hidden="true" /><input type="search" placeholder={t('channels.history.search')} aria-label={t('channels.history.search')} value={query} onChange={event => setQuery(event.target.value)} />{query && <Button size="icon-sm" variant="ghost" aria-label={t('catalog.products.actions.clearSearch')} onClick={() => setQuery('')}><X size={14} aria-hidden="true" /></Button>}</div>
        <Select.Root value={filter} onValueChange={setFilter}><Select.Trigger className={ui.stockTrigger} aria-label={t('channels.history.statusFilter')}><Select.Value /><ChevronDown size={14} aria-hidden="true" /></Select.Trigger><Select.Portal><Select.Content className={ui.filterPopup} position="popper" sideOffset={6} collisionPadding={16}><Select.Viewport>{options.map(value => <Select.Item className={ui.filterOption} key={value} value={value}><Select.ItemText>{t('channels.history.filters.' + value)}</Select.ItemText></Select.Item>)}</Select.Viewport></Select.Content></Select.Portal></Select.Root>
        <div className={styles.provider}>
          <Select.Root value={provider} onValueChange={onProviderChange}>
            <Select.Trigger className={ui.stockTrigger} aria-label={t('channels.workspace.marketplaceLabel')}><MarketplaceLogo marketplace={provider === 'shopee' ? 'shopee' : 'tiktok'} size={18} decorative /><span className={styles.providerValue}><Select.Value /></span><ChevronDown size={14} aria-hidden="true" /></Select.Trigger>
            <Select.Portal><Select.Content className={ui.filterPopup} position="popper" sideOffset={6} collisionPadding={16}><Select.Viewport>{Object.entries(marketplaces).map(([key, channel]) => <Select.Item className={ui.filterOption} key={key} value={key}><MarketplaceLogo marketplace={key === 'shopee' ? 'shopee' : 'tiktok'} size={18} decorative /><Select.ItemText>{channel.name}</Select.ItemText></Select.Item>)}</Select.Viewport></Select.Content></Select.Portal>
          </Select.Root>
        </div>
      </div>
      {action.feedback && <p className={styles.feedback} role={action.feedback.error ? 'alert' : 'status'}><StatusBadge tone={action.feedback.error ? 'error' : 'success'}>{t(action.feedback.error ? 'channels.history.actionFailed' : 'channels.history.actionDone')}</StatusBadge><span>{action.feedback.message}</span></p>}
      {resource.loading ? <div className={ui.state} role="status"><RefreshCw className="animate-spin" size={24} aria-hidden="true" /><StatusBadge tone="processing">{t('channels.resourceState.loading')}</StatusBadge></div>
        : resource.error ? <div className={ui.state}><StatusBadge tone="error">{t('channels.history.loadFailed')}</StatusBadge><p role="alert">{resource.error}</p><Button variant="outline" onClick={resource.reload}>{t('channels.resourceState.tryAgain')}</Button></div>
          : !visible.length ? <div className={ui.state}><h2>{t(runs.length ? 'channels.history.noMatches' : 'channels.catalog.emptyHistory')}</h2>{runs.length > 0 && <Button variant="outline" onClick={clearFilters}>{t('catalog.products.actions.clearFilters')}</Button>}</div>
            : <div className={styles.tableScroll}><table className={styles.table} aria-label={t('channels.catalog.historyTableLabel')}>
              <thead><tr>{['runStarted', 'status', 'products', 'skuLinks', 'action'].map(key => <th key={key} scope="col">{t('channels.catalog.historyHeadings.' + key)}</th>)}</tr></thead>
              <tbody>{visible.map(run => <tr key={run.id}>
                <td><strong>#{run.id}</strong><small>{dateTime(run.startedAt)}</small></td>
                <td><StatusBadge status={run.status}>{importStatusLabel(run.status, t)}</StatusBadge>{run.errorMessage && <small className={styles.error}>{run.errorMessage}</small>}</td>
                <td><span>{t('channels.catalog.productsLine1', { seen: run.productsSeen ?? 0, created: run.productsCreated ?? 0, updated: run.productsUpdated ?? 0 })}</span><small>{t('channels.catalog.productsLine2', { skipped: run.productsSkipped ?? 0, failed: run.productsFailed ?? 0 })}</small></td>
                <td><span>{t('channels.catalog.skusLine1', { created: run.skusCreated ?? 0, linked: run.skusLinked ?? 0, unmatched: run.skusUnmatched ?? 0 })}</span><small>{t('channels.catalog.skusLine2', { conflicted: run.skusConflicted ?? 0 })}</small></td>
                <td><Button variant="outline" size="sm" onClick={() => setReport(run)} aria-label={t('channels.history.viewRun', { id: run.id })}>{t('channels.history.details')}</Button></td>
              </tr>)}</tbody>
            </table></div>}
      <footer className={ui.footer}>{t('channels.history.showing', { visible: visible.length, total: runs.length })}</footer>
    </section>
    <ImportRunDialog report={report} onClose={() => setReport(null)} />
  </div>
}
