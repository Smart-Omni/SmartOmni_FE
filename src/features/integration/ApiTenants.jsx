import { Search, RotateCcw, RefreshCw, ShieldCheck, LockKeyholeOpen, LockKeyhole } from 'lucide-react'
import { Pagination } from '@/shared/ui/pagination'
import { t as adminT, useI18n, getLocale } from '@/shared/i18n'
import { adminCode } from './adminLabels'
import adminStyles from './AdminWorkspace.module.css'
import { StatusBadge } from '@/shared/ui/status-badge'
import { useCallback, useEffect, useState } from 'react'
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



function formatCount(value) {
  return value === null || value === undefined ? '—' : new Intl.NumberFormat(getLocale()).format(Number(value))
}

function formatStorageMb(value) {
  if (value === null || value === undefined) return '—'
  const amount = Number(value)
  if (Number.isNaN(amount)) return '—'
  return `${amount.toLocaleString(getLocale(), { maximumFractionDigits: 2 })} MB`
}

export default function ApiTenants({ session }) {
  useI18n()
  // Keep hooks inside the authorized component, so opening a URL never fetches privileged data.
  return session?.role === 'SUPER_ADMIN'
    ? <TenantDirectory />
    : <OwnerPanel title={adminT('admin.text.super_admin_access_required')}><p>{adminT('admin.text.your_account_does_not_have_permission_to_manage_tenants')}</p></OwnerPanel>
}

function TenantDirectory() {
  useI18n()
  const [filters, setFilters] = useState(initialFilters)
  const [query, setQuery] = useState(initialFilters)
  const [page, setPage] = useState(0)
  useEffect(() => {
    if (Object.keys(filters).every(key => filters[key] === query[key])) return
    const timer = setTimeout(() => { setQuery(filters); setPage(0) }, 350)
    return () => clearTimeout(timer)
  }, [filters, query])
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
    <OwnerPanel>
      <form className={`${styles.filters} ${adminStyles.filters}`} onSubmit={handleSearch}>
        <label className={styles.field}><Search size={18} className={adminStyles.filterSearchIcon} aria-hidden="true" /><span className="sr-only">{adminT('admin.text.search_tenants')}</span><input
            type="search"
            value={filters.keyword}
            onChange={event => setFilters(current => ({ ...current, keyword: event.target.value }))}
            placeholder={adminT('admin.text.tenant_name_or_subdomain')}
          />
        </label>
        <label className={styles.field}><span className="sr-only">{adminT('admin.text.status')}</span><select
            value={filters.status}
            onChange={event => setFilters(current => ({ ...current, status: event.target.value }))}
          >
            <option value="">{adminT('admin.text.all_statuses')}</option>
            <option value="ACTIVE">{adminCode("ACTIVE")}</option>
            <option value="LOCKED">{adminCode("LOCKED")}</option>
          </select>
        </label>
        <label className={styles.field}><span className="sr-only">{adminT('admin.text.plan_id')}</span><input
            type="number"
            min="1"
            step="1"
            value={filters.planId}
            onChange={event => setFilters(current => ({ ...current, planId: event.target.value }))}
            placeholder={adminT('admin.text.all_plans')}
          />
        </label>
        <label className={styles.field}><span className="sr-only">{adminT('admin.text.sort')}</span><select
            value={filters.sort}
            onChange={event => setFilters(current => ({ ...current, sort: event.target.value }))}
          >
            <option value="createdAt,desc">{adminT('admin.text.created_date_newest')}</option>
            <option value="createdAt,asc">{adminT('admin.text.created_date_oldest')}</option>
            <option value="name,asc">{adminT('admin.text.name_a_z')}</option>
            <option value="name,desc">{adminT('admin.text.name_z_a')}</option>
            <option value="status,asc">{adminT('admin.text.status')}</option>
          </select>
        </label>
        <div className={adminStyles.filterActions}>
        <Button type="button" variant="secondary" onClick={handleReset} className={adminStyles.iconAction} aria-label={adminT('admin.text.reset')} title={adminT('admin.text.reset')}><RotateCcw size={17} aria-hidden="true" /></Button>
        <Button type="button" variant="outline" onClick={resource.reload} className={adminStyles.iconAction} aria-label={adminT('admin.text.refresh_tenants')} title={adminT('admin.text.refresh_tenants')}><RefreshCw size={17} aria-hidden="true" /></Button>

        </div>

      </form>

      <ResourceState resource={resource} />

      {resource.data && <>
        <DataTable
          label={adminT('admin.text.tenant_directory')}
          headings={[adminT('admin.text.tenant'), adminT('admin.text.subdomain_plan'), adminT('admin.text.usage'), adminT('admin.text.status_lock_info'), adminT('admin.text.created_at'), adminT('admin.text.actions')]}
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
                <p className={styles.note}>{adminT('admin.text.id')}{' '}{tenant.id}</p>
              </td>
              <td>
                {tenant.subdomain && validSubdomain(tenant.subdomain)
                  ? <a href={storefrontUrl(tenant.subdomain)} target="_blank" rel="noreferrer"><code>{tenantDisplayHost(tenant.subdomain)}</code></a>
                  : <code>{tenant.subdomain || '—'}</code>}
                <p className={styles.note}>{adminT('admin.text.plan')}{' '}{planName}</p>
              </td>
              <td>
                <div>{adminT('admin.text.skus')}{' '}<strong>{formatCount(skuCount)}</strong>{' '}{adminT('admin.text.orders')}{' '}<strong>{formatCount(orderCount)}</strong></div>
                <p className={styles.note}>{adminT('admin.text.channels')}{' '}{formatCount(marketplaceCount)}{' '}{adminT('admin.text.storage')}{' '}{formatStorageMb(storageUsedMb)}
                </p>
              </td>
              <td>
                <StatusBadge status={tenant.status}>{adminCode(tenant.status)}</StatusBadge>
                {lockedReason && <p className={styles.note}>{adminT('admin.text.reason')}{' '}{lockedReason}</p>}
                {lockedAt && <p className={styles.note}>{adminT('admin.text.locked_at')}{' '}{dateTime(lockedAt)}</p>}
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
                        if (typeof active !== 'boolean') throw new Error(adminT('admin.text.could_not_determine_tenant_status'))
                        return active
                      },
                      active => adminT('admin.messages.statusChecked', { name, status: adminCode(active ? 'ACTIVE' : 'INACTIVE') }),
                    )}
                   className={adminStyles.iconAction} aria-label={adminT('admin.text.check_status')} title={adminT('admin.text.check_status')}><ShieldCheck size={17} aria-hidden="true" /></Button>
                  {isLocked
                    ? <Button variant="outline" onClick={() => setPending({ tenant, unlock: true })} className={adminStyles.iconAction} aria-label={adminT('admin.text.unlock_tenant')} title={adminT('admin.text.unlock_tenant')}><LockKeyholeOpen size={17} aria-hidden="true" /></Button>
                    : <Button variant="destructive" onClick={() => setPending({ tenant, unlock: false })} className={adminStyles.iconAction} aria-label={adminT('admin.text.lock_tenant')} title={adminT('admin.text.lock_tenant')}><LockKeyhole size={17} aria-hidden="true" /></Button>}
                </div>
              </td>
            </tr>
          })}
        </DataTable>

        {!rows.length && <p className={adminStyles.empty} role="status">{adminT('admin.text.no_tenants_match_your_search')}</p>}

        <footer className={adminStyles.pagination}><span>{adminT('admin.messages.pagination', { page: page + 1, pages: Math.max(1, totalPages), count: totalElements })}</span><Pagination page={page + 1} pageCount={Math.max(1, totalPages)} onPageChange={value => setPage(value - 1)} label={adminT('orders.common.pagination')} previousLabel={adminT('orders.common.previousPage')} nextLabel={adminT('orders.common.nextPage')} pageLabel={value => adminT('orders.common.pageNumber', { page: value })} /></footer>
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
  useI18n()
  const [reason, setReason] = useState('')
  const action = useApiAction()
  const displayName = tenant.name || tenant.companyName || tenant.subdomain

  function submit(event) {
    event.preventDefault()
    action.run(
      async () => {
        if (!unlock && !reason.trim()) throw new Error(adminT('admin.text.please_enter_a_reason_before_locking_this_tenant'))
        return unlock ? tenantApi.unlock(tenant.id) : tenantApi.lock(tenant.id, reason.trim())
      },
      unlock ? adminT('admin.text.tenant_unlocked') : adminT('admin.text.tenant_locked_and_active_sessions_revoked'),
      () => {
        reload()
        close()
      },
    )
  }

  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
    <DialogContent className={`${styles.dialog} ${adminStyles.dialog}`}>
      <DialogTitle>{adminT(unlock ? 'portal.tenants.unlockDialogTitle' : 'portal.tenants.lockDialogTitle', { name: displayName })}</DialogTitle>
      <DialogDescription>
        {unlock
          ? adminT('admin.text.restore_access_to_this_tenant_workspace_and_allow_its_users_to_sign_in_again')
          : adminT('admin.text.locking_this_store_suspends_its_operations_enter_a_reason_to_confirm')}
      </DialogDescription>
      {!unlock && (
        <div
          role="alert"
          style={{
            background: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: 0,
            padding: '12px 14px',
            color: '#991b1b',
            fontSize: 13,
            lineHeight: 1.5,
          }}
        >
          <strong>{adminT('admin.text.session_revocation_warning_token_revoked')}</strong>{adminT('admin.text.locking_this_store_revokes_all_active_sessions')}<code>{adminT('admin.text.token_revoked')}</code>{adminT('admin.text.for_every_user_in_this_store')}{' '}<strong>{displayName}</strong>{adminT('admin.text.and_signs_them_out_immediately')}</div>
      )}
      <form className={styles.form} onSubmit={submit}>
        <fieldset disabled={action.busy} className={styles.form} style={{ border: 0, padding: 0, margin: 0 }}>
          {!unlock && (
            <label className={styles.field}>{adminT('admin.text.lock_reason')}<textarea
                required
                maxLength={500}
                value={reason}
                onChange={event => setReason(event.target.value)}
                placeholder={adminT('admin.text.enter_a_reason_for_locking_the_store')}
              />
            </label>
          )}
          <Feedback value={action.feedback} />
          <div className={styles.actions}>
            <Button type="button" variant="secondary" onClick={close}>{adminT('admin.text.cancel')}</Button>
            <Button type="submit" variant={unlock ? 'default' : 'destructive'}>
              {action.busy ? adminT('admin.text.saving') : unlock ? adminT('admin.text.confirm_unlock') : adminT('admin.text.confirm_lock')}
            </Button>
          </div>
        </fieldset>
      </form>
    </DialogContent>
  </Dialog>
}
