import { useCallback, useState } from 'react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { tenantApi } from '@/services/api/tenant'
import { storefrontUrl, tenantDisplayHost, validSubdomain } from '@/services/api/storefront'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime, useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

const initialFilters = {
  keyword: '',
  status: '',
  planId: '',
  sort: 'createdAt,desc',
}

const numberFormat = new Intl.NumberFormat('vi-VN')

function formatCount(value) {
  return value === null || value === undefined ? '—' : numberFormat.format(Number(value))
}

function formatStorageMb(value) {
  if (value === null || value === undefined) return '—'
  const amount = Number(value)
  if (Number.isNaN(amount)) return '—'
  return `${amount.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} MB`
}

function statusBadgeStyle(status) {
  const normalized = String(status || '').toUpperCase()
  if (normalized === 'LOCKED') return { background: '#fee2e2', color: '#dc2626', fontWeight: 600 }
  if (normalized === 'ACTIVE') return { background: '#dcfce7', color: '#15803d', fontWeight: 600 }
  return { fontWeight: 600 }
}

export default function ApiTenants({ session }) {
  // Keep hooks inside the authorized component, so opening a URL never fetches privileged data.
  return session?.role === 'SUPER_ADMIN'
    ? <TenantDirectory />
    : <OwnerPanel title="Super Admin access required"><p>Your account does not have permission to manage tenants.</p></OwnerPanel>
}

function TenantDirectory() {
  const [filters, setFilters] = useState(initialFilters)
  const [query, setQuery] = useState(initialFilters)
  const [page, setPage] = useState(0)
  const [pending, setPending] = useState(null)
  const action = useApiAction()

  const loader = useCallback(signal => tenantApi.list({
    keyword: query.keyword.trim(),
    status: query.status,
    planId: query.planId ? Number(query.planId) : '',
    page,
    size: 20,
    sort: query.sort,
  }, signal), [query, page])

  const resource = useApiResource(loader)
  const rows = resource.data?.content || []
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

  return <>
    <OwnerPanel title="Tenant directory">
      <form className={styles.filters} onSubmit={handleSearch}>
        <label className={styles.field}>
          Search tenants
          <input
            type="search"
            value={filters.keyword}
            onChange={event => setFilters(current => ({ ...current, keyword: event.target.value }))}
            placeholder="Tenant name or subdomain"
          />
        </label>
        <label className={styles.field}>
          Status
          <select
            value={filters.status}
            onChange={event => setFilters(current => ({ ...current, status: event.target.value }))}
          >
            <option value="">All statuses</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="LOCKED">LOCKED</option>
          </select>
        </label>
        <label className={styles.field}>
          Plan ID
          <input
            type="number"
            min="1"
            step="1"
            value={filters.planId}
            onChange={event => setFilters(current => ({ ...current, planId: event.target.value }))}
            placeholder="All plans"
          />
        </label>
        <label className={styles.field}>
          Sort
          <select
            value={filters.sort}
            onChange={event => setFilters(current => ({ ...current, sort: event.target.value }))}
          >
            <option value="createdAt,desc">Created date (newest)</option>
            <option value="createdAt,asc">Created date (oldest)</option>
            <option value="name,asc">Name (A–Z)</option>
            <option value="name,desc">Name (Z–A)</option>
            <option value="status,asc">Status</option>
          </select>
        </label>
        <Button type="submit">Search</Button>
        <Button type="button" variant="secondary" onClick={handleReset}>Reset</Button>
        <Button type="button" variant="outline" onClick={resource.reload}>Refresh tenants</Button>
      </form>

      <ResourceState resource={resource} />

      {resource.data && <>
        <DataTable
          label="Tenant directory"
          headings={['Tenant', 'Subdomain & Plan', 'Usage', 'Status & Lock info', 'Created at', 'Actions']}
        >
          {rows.map(tenant => {
            const name = tenant.name || tenant.companyName || '—'
            const planName = tenant.planName ?? tenant.plan_name ?? '—'
            const skuCount = tenant.skuCount ?? tenant.sku_count
            const orderCount = tenant.orderCount ?? tenant.order_count
            const marketplaceCount = tenant.marketplaceConnectionsCount ?? tenant.marketplace_connections_count
            const storageUsedMb = tenant.storageUsedMb ?? tenant.storage_used_mb
            const lockedReason = tenant.lockedReason ?? tenant.locked_reason
            const lockedAt = tenant.lockedAt ?? tenant.locked_at
            const createdAt = tenant.createdAt ?? tenant.created_at
            const isLocked = String(tenant.status || '').toUpperCase() === 'LOCKED'

            return <tr key={tenant.id}>
              <td>
                <strong>{name}</strong>
                <p className={styles.note}>ID: {tenant.id}</p>
              </td>
              <td>
                {tenant.subdomain && validSubdomain(tenant.subdomain)
                  ? <a href={storefrontUrl(tenant.subdomain)} target="_blank" rel="noreferrer"><code>{tenantDisplayHost(tenant.subdomain)}</code></a>
                  : <code>{tenant.subdomain || '—'}</code>}
                <p className={styles.note}>Plan: {planName}</p>
              </td>
              <td>
                <div>SKUs: <strong>{formatCount(skuCount)}</strong> · Orders: <strong>{formatCount(orderCount)}</strong></div>
                <p className={styles.note}>
                  Channels: {formatCount(marketplaceCount)} · Storage: {formatStorageMb(storageUsedMb)}
                </p>
              </td>
              <td>
                <span className={styles.status} style={statusBadgeStyle(tenant.status)}>{tenant.status || '—'}</span>
                {lockedReason && <p className={styles.note}>Reason: {lockedReason}</p>}
                {lockedAt && <p className={styles.note}>Locked at: {dateTime(lockedAt)}</p>}
              </td>
              <td style={{ whiteSpace: 'nowrap' }}>{dateTime(createdAt)}</td>
              <td>
                <div className={styles.actions}>
                  <Button
                    variant="outline"
                    disabled={action.busy}
                    onClick={() => action.run(
                      async () => {
                        const active = await tenantApi.status(tenant.id)
                        if (typeof active !== 'boolean') throw new Error('Could not determine tenant status.')
                        return active
                      },
                      active => `${name}: ${active ? 'active' : 'inactive'}.`,
                    )}
                  >
                    Check status
                  </Button>
                  {isLocked
                    ? <Button variant="outline" onClick={() => setPending({ tenant, unlock: true })}>Unlock tenant</Button>
                    : <Button variant="destructive" onClick={() => setPending({ tenant, unlock: false })}>Lock tenant</Button>}
                </div>
              </td>
            </tr>
          })}
        </DataTable>

        {!rows.length && <p>No tenants match your search.</p>}

        <div className={styles.actions} style={{ marginTop: 16 }}>
          <Button variant="secondary" disabled={page === 0} onClick={() => setPage(current => current - 1)}>Previous page</Button>
          <span>Page {page + 1} of {Math.max(1, totalPages)} · {totalElements} tenants</span>
          <Button variant="secondary" disabled={page + 1 >= totalPages} onClick={() => setPage(current => current + 1)}>Next page</Button>
        </div>
      </>}

      <Feedback value={action.feedback} />
    </OwnerPanel>

    {pending && (
      <TenantAccessDialog
        key={`${pending.tenant.id}:${pending.unlock}`}
        {...pending}
        close={() => setPending(null)}
        reload={resource.reload}
      />
    )}
  </>
}

function TenantAccessDialog({ tenant, unlock, close, reload }) {
  const [reason, setReason] = useState('')
  const action = useApiAction()
  const displayName = tenant.name || tenant.companyName || tenant.subdomain

  function submit(event) {
    event.preventDefault()
    action.run(
      async () => {
        if (!unlock && !reason.trim()) throw new Error('Please enter a reason before locking this tenant.')
        return unlock ? tenantApi.unlock(tenant.id) : tenantApi.lock(tenant.id, reason.trim())
      },
      unlock ? 'Tenant unlocked.' : 'Tenant locked and active sessions revoked.',
      () => {
        reload()
        close()
      },
    )
  }

  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
    <DialogContent className={styles.dialog}>
      <DialogTitle>{unlock ? 'Unlock' : 'Lock'} tenant {displayName}?</DialogTitle>
      <DialogDescription>
        {unlock
          ? 'Restore access to this tenant workspace and allow its users to sign in again.'
          : 'Khóa Tenant này sẽ tạm dừng toàn bộ hoạt động của cửa hàng. Vui lòng nhập lý do trước khi xác nhận.'}
      </DialogDescription>
      {!unlock && (
        <div
          role="alert"
          style={{
            background: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: 8,
            padding: '12px 14px',
            color: '#991b1b',
            fontSize: 13,
            lineHeight: 1.5,
          }}
        >
          <strong>Cảnh báo thu hồi phiên tự động (TOKEN_REVOKED):</strong> Việc khóa Tenant sẽ tự động thu hồi toàn bộ phiên đăng nhập hiện tại (<code>TOKEN_REVOKED</code>) của tất cả người dùng thuộc cửa hàng <strong>{displayName}</strong> và buộc họ đăng xuất ngay lập tức.
        </div>
      )}
      <form className={styles.form} onSubmit={submit}>
        <fieldset disabled={action.busy} className={styles.form} style={{ border: 0, padding: 0, margin: 0 }}>
          {!unlock && (
            <label className={styles.field}>
              Lock reason
              <textarea
                required
                maxLength={500}
                value={reason}
                onChange={event => setReason(event.target.value)}
                placeholder="Nhập lý do khóa tenant (ví dụ: vi phạm bảo mật, quá hạn thanh toán...)"
              />
            </label>
          )}
          <Feedback value={action.feedback} />
          <div className={styles.actions}>
            <Button type="button" variant="secondary" onClick={close}>Cancel</Button>
            <Button type="submit" variant={unlock ? 'default' : 'destructive'}>
              {action.busy ? 'Saving…' : unlock ? 'Confirm unlock' : 'Confirm lock'}
            </Button>
          </div>
        </fieldset>
      </form>
    </DialogContent>
  </Dialog>
}
