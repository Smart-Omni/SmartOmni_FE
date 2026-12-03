import { StatusBadge } from '@/shared/ui/status-badge'
import { useCallback, useState } from 'react'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { tenantApi } from '@/services/api/tenant'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

export default function ApiTenants() {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(0)
  const [pending, setPending] = useState(null)
  const action = useApiAction()
  const loader = useCallback(signal => tenantApi.list({ keyword, page, size: 20 }, signal), [keyword, page])
  const resource = useApiResource(loader)
  return <><OwnerPanel title={t('portal.tenants.title')}><form className={styles.filters} onSubmit={event => { event.preventDefault(); setKeyword(query.trim()); setPage(0); resource.reload() }}><label className={styles.field}>{t('portal.tenants.searchTenants')}<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t('portal.tenants.searchPlaceholder')} /></label><Button type="submit">{t('portal.tenants.search')}</Button><Button type="button" variant="outline" onClick={resource.reload}>{t('portal.tenants.refreshTenants')}</Button></form><ResourceState resource={resource} />{resource.data && <><DataTable label={t('portal.tenants.tableLabel')} headings={[t('portal.tenants.headings.tenant'), t('portal.tenants.headings.subdomain'), t('portal.tenants.headings.status'), t('portal.tenants.headings.actions')]}>{resource.data.content?.map(tenant => <tr key={tenant.id}><td>{tenant.name || tenant.companyName}<p>{t('portal.tenants.idLabel', { id: tenant.id })}</p></td><td>{tenant.subdomain}</td><td><StatusBadge status={tenant.status}>{tenant.status}</StatusBadge></td><td><div className={styles.actions}><Button variant="outline" disabled={action.busy} onClick={() => action.run(async () => { const active = await tenantApi.status(tenant.id); if (typeof active !== 'boolean') throw new Error(t('portal.tenants.statusError')); return active }, active => t(active ? 'portal.tenants.statusActive' : 'portal.tenants.statusInactive', { name: tenant.name || tenant.subdomain }))}>{t('portal.tenants.checkStatus')}</Button>{tenant.status?.toUpperCase() === 'LOCKED' ? <Button variant="outline" onClick={() => setPending({ tenant, unlock: true })}>{t('portal.tenants.unlockTenant')}</Button> : <Button variant="destructive" onClick={() => setPending({ tenant, unlock: false })}>{t('portal.tenants.lockTenant')}</Button>}</div></td></tr>)}</DataTable>{!resource.data.content?.length && <p>{t('portal.tenants.noResults')}</p>}<div className={styles.actions}><Button variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>{t('portal.tenants.previousPage')}</Button><span>{t('portal.tenants.pagination', { page: page + 1, totalPages: Math.max(1, resource.data.totalPages || 0), totalElements: resource.data.totalElements || 0 })}</span><Button variant="secondary" disabled={page + 1 >= (resource.data.totalPages || 0)} onClick={() => setPage(page + 1)}>{t('portal.tenants.nextPage')}</Button></div></>}<Feedback value={action.feedback} /></OwnerPanel>{pending && <TenantAccessDialog key={`${pending.tenant.id}:${pending.unlock}`} {...pending} close={() => setPending(null)} reload={resource.reload} />}</>
}

function TenantAccessDialog({ tenant, unlock, close, reload }) {
  const { t } = useI18n()
  const [reason, setReason] = useState('')
  const action = useApiAction()
  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}><DialogContent className={styles.dialog}><DialogTitle>{t(unlock ? 'portal.tenants.unlockDialogTitle' : 'portal.tenants.lockDialogTitle', { name: tenant.name || tenant.subdomain })}</DialogTitle><DialogDescription>{unlock ? t('portal.tenants.unlockDialogDescription') : t('portal.tenants.lockDialogDescription')}</DialogDescription><form className={styles.form} onSubmit={event => { event.preventDefault(); action.run(async () => { if (!unlock && !reason.trim()) throw new Error(t('portal.tenants.enterReasonError')); return unlock ? tenantApi.unlock(tenant.id) : tenantApi.lock(tenant.id, reason.trim()) }, unlock ? t('portal.tenants.tenantUnlocked') : t('portal.tenants.tenantLocked'), () => { reload(); close() }) }}>{!unlock && <label className={styles.field}>{t('portal.tenants.lockReason')}<textarea required value={reason} onChange={event => setReason(event.target.value)} disabled={action.busy} /></label>}<Feedback value={action.feedback} /><div className={styles.actions}><Button type="button" variant="secondary" onClick={close} disabled={action.busy}>{t('portal.tenants.cancel')}</Button><Button type="submit" disabled={action.busy}>{action.busy ? t('portal.tenants.saving') : unlock ? t('portal.tenants.confirmUnlock') : t('portal.tenants.confirmLock')}</Button></div></form></DialogContent></Dialog>
}
