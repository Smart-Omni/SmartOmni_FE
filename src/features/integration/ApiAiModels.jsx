import { useCallback, useState } from 'react'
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

function statusBadgeStyle(status) {
  const normalized = String(status || '').toUpperCase()
  if (normalized === 'ACTIVE') return { background: '#dcfce7', color: '#15803d', fontWeight: 600 }
  if (normalized === 'TRAINING') return { background: '#dbeafe', color: '#1d4ed8', fontWeight: 600 }
  if (normalized === 'ROLLED_BACK') return { background: '#fee2e2', color: '#dc2626', fontWeight: 600 }
  return { fontWeight: 600 }
}

function formatRmse(value) {
  if (value === null || value === undefined) return '—'
  const numeric = Number(value)
  if (Number.isNaN(numeric)) return String(value)
  return numeric.toFixed(4)
}

function normalizeModel(item) {
  return {
    id: item.id,
    tenantId: item.tenantId ?? item.tenant_id ?? null,
    modelType: item.modelType ?? item.model_type ?? '',
    versionNumber: item.versionNumber ?? item.version_number ?? null,
    rmse: item.rmse ?? null,
    status: item.status ?? '',
    trainedAt: item.trainedAt ?? item.trained_at ?? null,
    createdAt: item.createdAt ?? item.created_at ?? null,
  }
}

export default function ApiAiModels({ session }) {
  // Keep hooks inside the authorized component, so opening a URL never fetches privileged data.
  return session?.role === 'SUPER_ADMIN'
    ? <AiModelDirectory />
    : <OwnerPanel title="Super Admin access required"><p>Your account does not have permission to view AI model versions.</p></OwnerPanel>
}

function AiModelDirectory() {
  const [filters, setFilters] = useState(initialFilters)
  const [query, setQuery] = useState(initialFilters)
  const [page, setPage] = useState(0)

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

  return <OwnerPanel title="AI model versions">
    <form className={styles.filters} onSubmit={handleSearch}>
      <label className={styles.field}>
        Tenant ID
        <input
          type="text"
          value={filters.tenantId}
          onChange={event => setFilters(current => ({ ...current, tenantId: event.target.value }))}
          placeholder="Filter by tenant ID"
        />
      </label>
      <label className={styles.field}>
        Model type
        <select
          value={filters.modelType}
          onChange={event => setFilters(current => ({ ...current, modelType: event.target.value }))}
        >
          <option value="">All model types</option>
          {MODEL_TYPES.map(type => <option key={type} value={type}>{type}</option>)}
        </select>
      </label>
      <label className={styles.field}>
        Status
        <select
          value={filters.status}
          onChange={event => setFilters(current => ({ ...current, status: event.target.value }))}
        >
          <option value="">All statuses</option>
          {MODEL_STATUSES.map(status => <option key={status} value={status}>{status}</option>)}
        </select>
      </label>
      <label className={styles.field}>
        Sort
        <select
          value={filters.sort}
          onChange={event => setFilters(current => ({ ...current, sort: event.target.value }))}
        >
          <option value="trainedAt,desc">Trained at (newest)</option>
          <option value="trainedAt,asc">Trained at (oldest)</option>
          <option value="createdAt,desc">Created at (newest)</option>
          <option value="rmse,asc">RMSE (lowest first)</option>
        </select>
      </label>
      <Button type="submit">Search</Button>
      <Button type="button" variant="secondary" onClick={handleReset}>Reset</Button>
      <Button type="button" variant="outline" onClick={resource.reload}>Refresh models</Button>
    </form>

    <ResourceState resource={resource} />

    {resource.data && <>
      <DataTable
        label="AI model versions"
        headings={[
          'ID',
          'Tenant ID',
          'Model type',
          'Version',
          'RMSE',
          'Status',
          'Trained at',
          'Created at',
        ]}
      >
        {rows.map(model => <tr key={model.id}>
          <td><strong>#{model.id}</strong></td>
          <td>{model.tenantId ?? '—'}</td>
          <td><code>{model.modelType || '—'}</code></td>
          <td>{model.versionNumber !== null ? `v${model.versionNumber}` : '—'}</td>
          <td style={{ fontFamily: 'monospace' }}>{formatRmse(model.rmse)}</td>
          <td>
            <span className={styles.status} style={statusBadgeStyle(model.status)}>
              {model.status || '—'}
            </span>
          </td>
          <td style={{ whiteSpace: 'nowrap' }}>{dateTime(model.trainedAt)}</td>
          <td style={{ whiteSpace: 'nowrap' }}>{dateTime(model.createdAt)}</td>
        </tr>)}
      </DataTable>

      {!rows.length && <p>No AI model versions match your filters.</p>}

      <div className={styles.actions} style={{ marginTop: 16 }}>
        <Button variant="secondary" disabled={page === 0} onClick={() => setPage(current => current - 1)}>Previous page</Button>
        <span>Page {page + 1} of {Math.max(1, totalPages)} · {totalElements} models</span>
        <Button variant="secondary" disabled={page + 1 >= totalPages} onClick={() => setPage(current => current + 1)}>Next page</Button>
      </div>
    </>}
  </OwnerPanel>
}
