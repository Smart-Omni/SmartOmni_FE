import { Search, RotateCcw, RefreshCw } from 'lucide-react'
import adminStyles from './AdminWorkspace.module.css'
import { Pagination } from '@/shared/ui/pagination'
import { t as adminT, useI18n } from '@/shared/i18n'
import { adminCode } from './adminLabels'
import { StatusBadge } from '@/shared/ui/status-badge'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/shared/ui/button'
import { aiModelsApi } from '@/services/api/aiModels'
import { DataTable, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

const MODEL_TYPES = ['DEMAND_FORECASTING', 'RECOMMENDATION']
const MODEL_STATUSES = ['TRAINING', 'ACTIVE', 'ROLLED_BACK']

const initialFilters = {
  tenantId: '',
  modelType: '',
  status: '',
  sort: 'trainedAt,desc',
}

function formatMetric(value, digits = 4) {
  if (value === null || value === undefined) return '—'
  const numeric = Number(value)
  if (Number.isNaN(numeric)) return String(value)
  return numeric.toFixed(digits)
}

function normalizeModel(item) {
  return {
    id: item.id,
    tenantId: item.tenantId ?? item.tenant_id ?? null,
    modelType: item.modelType ?? item.model_type ?? '',
    versionNumber: item.versionNumber ?? item.version_number ?? null,
    algorithm: item.algorithm ?? null,
    rmse: item.rmse ?? null,
    baselineRmse: item.baselineRmse ?? item.baseline_rmse ?? null,
    mae: item.mae ?? null,
    wape: item.wape ?? null,
    rollbackReason: item.rollbackReason ?? item.rollback_reason ?? null,
    status: item.status ?? '',
    trainedAt: item.trainedAt ?? item.trained_at ?? null,
    createdAt: item.createdAt ?? item.created_at ?? null,
  }
}

export default function ApiAiModels({ session }) {
  useI18n()
  // Keep hooks inside the authorized component, so opening a URL never fetches privileged data.
  return session?.role === 'SUPER_ADMIN'
    ? <AiModelDirectory />
    : <OwnerPanel title={adminT('admin.text.super_admin_access_required')}><p>{adminT('admin.text.your_account_does_not_have_permission_to_view_ai_model_versions')}</p></OwnerPanel>
}

function AiModelDirectory() {
  useI18n()
  const [filters, setFilters] = useState(initialFilters)
  const [query, setQuery] = useState(initialFilters)
  const [page, setPage] = useState(0)
  useEffect(() => {
    if (Object.keys(filters).every(key => filters[key] === query[key])) return
    const timer = setTimeout(() => { setQuery(filters); setPage(0) }, 350)
    return () => clearTimeout(timer)
  }, [filters, query])

  const loader = useCallback(signal => aiModelsApi.list({
    tenantId: query.tenantId.trim(),
    modelType: query.modelType,
    status: query.status,
    page,
    size: 20,
    sort: query.sort,
  }, signal), [query, page])

  const resource = useApiResource(loader)
  const rows = (resource.data?.content || []).map(normalizeModel)
  const totalPages = resource.data?.totalPages ?? resource.data?.total_pages ?? 0
  const totalElements = resource.data?.totalElements ?? resource.data?.total_elements ?? 0

  function handleSearch(event) {
    event.preventDefault()
    setQuery({ ...filters })
    setPage(0)
  }

  function handleReset() {
    setFilters(initialFilters)
    setQuery(initialFilters)
    setPage(0)
  }

  return <OwnerPanel>
    <form className={`${styles.filters} ${adminStyles.filters}`} onSubmit={handleSearch}>
      <label className={styles.field}><Search size={18} className={adminStyles.filterSearchIcon} aria-hidden="true" /><span className="sr-only">{adminT('admin.text.tenant_id')}</span><input
          type="text"
          value={filters.tenantId}
          onChange={event => setFilters(current => ({ ...current, tenantId: event.target.value }))}
          placeholder={adminT('admin.text.filter_by_tenant_id')}
        />
      </label>
      <label className={styles.field}><span className="sr-only">{adminT('admin.text.model_type')}</span><select
          value={filters.modelType}
          onChange={event => setFilters(current => ({ ...current, modelType: event.target.value }))}
        >
          <option value="">{adminT('admin.text.all_model_types')}</option>
          {MODEL_TYPES.map(type => <option key={type} value={type}>{adminCode(type)}</option>)}
        </select>
      </label>
      <label className={styles.field}><span className="sr-only">{adminT('admin.text.status')}</span><select
          value={filters.status}
          onChange={event => setFilters(current => ({ ...current, status: event.target.value }))}
        >
          <option value="">{adminT('admin.text.all_statuses')}</option>
          {MODEL_STATUSES.map(status => <option key={status} value={status}>{adminCode(status)}</option>)}
        </select>
      </label>
      <label className={styles.field}><span className="sr-only">{adminT('admin.text.sort')}</span><select
          value={filters.sort}
          onChange={event => setFilters(current => ({ ...current, sort: event.target.value }))}
        >
          <option value="trainedAt,desc">{adminT('admin.text.trained_at_newest')}</option>
          <option value="trainedAt,asc">{adminT('admin.text.trained_at_oldest')}</option>
          <option value="createdAt,desc">{adminT('admin.text.created_at_newest')}</option>
          <option value="rmse,asc">{adminT('admin.text.rmse_lowest_first')}</option>
        </select>
      </label>
      <div className={adminStyles.filterActions}>
      <Button type="button" variant="secondary" onClick={handleReset} className={adminStyles.iconAction} aria-label={adminT('admin.text.reset')} title={adminT('admin.text.reset')}><RotateCcw size={17} aria-hidden="true" /></Button>
      <Button type="button" variant="outline" onClick={resource.reload} className={adminStyles.iconAction} aria-label={adminT('admin.text.refresh_models')} title={adminT('admin.text.refresh_models')}><RefreshCw size={17} aria-hidden="true" /></Button>

      </div>

    </form>

    <ResourceState resource={resource} />

    {resource.data && <>
      <DataTable
        label={adminT('admin.text.ai_model_versions')}
        headings={[
          adminT('admin.text.id'),
          adminT('admin.text.tenant_id'),
          adminT('admin.text.model_type'),
          adminT('admin.text.version'),
          adminT('admin.text.rmse'),
          'Baseline RMSE',
          'MAE / WAPE',
          adminT('admin.text.status'),
          adminT('admin.text.trained_at'),
          adminT('admin.text.created_at'),
        ]}
      >
        {rows.map(model => <tr key={model.id}>
          <td><strong>#{model.id}</strong></td>
          <td>{model.tenantId ?? '—'}</td>
          <td>
            <code>{model.modelType || '—'}</code>
            {model.algorithm && <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{model.algorithm}</div>}
          </td>
          <td>{model.versionNumber !== null ? (String(model.versionNumber).startsWith('v') ? model.versionNumber : `v${model.versionNumber}`) : '—'}</td>
          <td style={{ fontFamily: 'monospace' }}>{formatMetric(model.rmse, 4)}</td>
          <td style={{ fontFamily: 'monospace' }}>{formatMetric(model.baselineRmse, 4)}</td>
          <td style={{ fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
            {model.mae != null || model.wape != null
              ? `${formatMetric(model.mae, 2)} / ${model.wape != null ? `${formatMetric(model.wape, 1)}%` : '—'}`
              : '—'}
          </td>
          <td>
            <StatusBadge status={model.status} tone={model.status === 'TRAINING' ? 'processing' : model.status === 'ROLLED_BACK' ? 'error' : undefined}>
              {adminCode(model.status)}
            </StatusBadge>
            {model.rollbackReason && <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{model.rollbackReason}</div>}
          </td>
          <td style={{ whiteSpace: 'nowrap' }}>{dateTime(model.trainedAt)}</td>
          <td style={{ whiteSpace: 'nowrap' }}>{dateTime(model.createdAt)}</td>
        </tr>)}
      </DataTable>

      {!rows.length && <p className={adminStyles.empty} role="status">{adminT('admin.text.no_ai_model_versions_match_your_filters')}</p>}

      <footer className={adminStyles.pagination}><span>{adminT('admin.messages.pagination', { page: page + 1, pages: Math.max(1, totalPages), count: totalElements })}</span><Pagination page={page + 1} pageCount={Math.max(1, totalPages)} onPageChange={value => setPage(value - 1)} label={adminT('orders.common.pagination')} previousLabel={adminT('orders.common.previousPage')} nextLabel={adminT('orders.common.nextPage')} pageLabel={value => adminT('orders.common.pageNumber', { page: value })} /></footer>
    </>}
  </OwnerPanel>
}
