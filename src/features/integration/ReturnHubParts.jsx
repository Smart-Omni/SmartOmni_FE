// Shared presentation for Shopee and TikTok; matches the order workspace.
import { Search, X } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { useI18n } from '@/shared/i18n'
import WorkspaceFilter from './WorkspaceFilter'
import css from './OrderHubWorkspace.module.css'
import demo from './ReturnHubDemo.module.css'

export function KpiGrid({ cards }) {
  return <div className={`${css.metrics} ${demo.metrics}`}>
    {cards.map(({ label, value, hint, tone, active, onClick }) => <div className={css.metric} key={label}>
      <button type="button" className={css.metricLabel} data-liquid-glass-tab="" data-gradient-rim={active ? '' : undefined} aria-pressed={Boolean(active)} onClick={onClick}>{label}</button>
      <strong className={css.metricValue} data-tone={{ kpiAction: 'error', kpiUrgent: 'warning', kpiWarehouse: 'today', kpiDispute: 'processing' }[tone]}>{value}</strong>
      <span>{hint}</span>
    </div>)}
  </div>
}

export function ReturnToolbar({ sourceSelect, tabs, stage, counts, onStageChange, status, onStatusChange, statuses,
  sortBy, onSortChange, sortOptions, query, onQueryChange, placeholder }) {
  const { t } = useI18n()
  return <div className={css.toolbar}>
    <div className={css.search}><Search size={16} /><input type="search" aria-label={t('returns.common.quickSearch')}
      value={query} onChange={event => onQueryChange(event.target.value)} placeholder={placeholder} />
      {query && <Button variant="ghost" size="icon-sm" aria-label={t('orders.workspace.clearSearch')} onClick={() => onQueryChange('')}><X size={14} /></Button>}
    </div>
    <WorkspaceFilter label={t('returns.parts.returnStagesAria')} value={stage} onChange={onStageChange}
      options={tabs.map(tab => ({ value: tab.id, label: `${tab.label} (${counts[tab.id] ?? 0})` }))} />
    <WorkspaceFilter label={t('returns.common.returnStatus')} value={status || 'all'} onChange={value => onStatusChange(value === 'all' ? '' : value)}
      options={[{ value: 'all', label: t('returns.common.allStatuses') }, ...statuses.map(value => ({ value, label: value }))]} />
    <WorkspaceFilter label={t('returns.common.sortBy')} value={sortBy} onChange={onSortChange} options={sortOptions} />
    <div className={css.channel}>{sourceSelect}</div>
  </div>
}
