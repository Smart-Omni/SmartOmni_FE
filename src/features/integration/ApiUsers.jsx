import { Search, SlidersHorizontal, RotateCcw, Plus, RefreshCw, Pencil, UserRoundCog, UserRoundCheck, UserRoundX } from 'lucide-react'
import { adminCode } from './adminLabels'
import adminStyles from './AdminWorkspace.module.css'
import { Pagination } from '@/shared/ui/pagination'
import { StatusBadge } from '@/shared/ui/status-badge'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { usersApi, canManageUsers } from '@/services/api/users'
import { clearApiSession } from '@/services/api/session'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { useApiAction } from './apiHelpers'
import { ResourceState } from './ShopeeShared'
import styles from '@/features/portal/OwnerWorkspace.module.css'

const roles = ['ADMIN', 'TENANT_ADMIN', 'MANAGER', 'CUSTOMER']
// Customers have one SmartOmni account shared by every shop: a shop lists its members read-only and cannot create or edit them.
const staffRoles = roles.filter(role => role !== 'CUSTOMER')

export default function ApiUsers({ session }) {
  const { t } = useI18n()
  // Keep hooks inside the authorized component, so opening a URL never fetches privileged data.
  return canManageUsers(session) ? <UserDirectory session={session} /> : <OwnerPanel title={t('portal.users.unavailableTitle')}><p>{t('portal.users.unavailableMessage')}</p></OwnerPanel>
}

function UserDirectory({ session }) {
  const { t } = useI18n()
  const [filters, setFilters] = useState({ keyword: '', status: '', role: '', sortBy: 'createdAt', sortDir: 'desc' })
  const [query, setQuery] = useState(filters)
  const [page, setPage] = useState(0)
  useEffect(() => {
    if (Object.keys(filters).every(key => filters[key] === query[key])) return
    const timer = setTimeout(() => { setQuery(filters); setPage(0) }, 350)
    return () => clearTimeout(timer)
  }, [filters, query])
  const [dialog, setDialog] = useState(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const loader = useCallback(signal => usersApi.list({ ...query, page, size: 10 }, signal), [query, page])
  const resource = useApiResource(loader)
  return <OwnerPanel>
    <form className={adminStyles.searchToolbar} onSubmit={event => { event.preventDefault(); setQuery({ ...filters }); setPage(0) }}>
      <div className={adminStyles.searchField}>
        <Search size={18} aria-hidden="true" />
        <input type="search" aria-label={t('portal.users.searchUsers')} placeholder={t('portal.users.searchUsers')} value={filters.keyword} onChange={event => setFilters({ ...filters, keyword: event.target.value })} />
      </div>
      <Button type="button" variant="outline" onClick={() => setFiltersOpen(true)} className={adminStyles.iconAction} aria-label={t('admin.text.filters')} title={t('admin.text.filters')}><SlidersHorizontal size={17} aria-hidden="true" /></Button>
      <Button type="button" onClick={() => setDialog({ type: 'create' })} className={adminStyles.iconAction} aria-label={t('portal.users.createUser')} title={t('portal.users.createUser')}><Plus size={18} aria-hidden="true" /></Button>
      <Button type="button" variant="outline" onClick={resource.reload} className={adminStyles.iconAction} aria-label={t('portal.users.refreshUsers')} title={t('portal.users.refreshUsers')}><RefreshCw size={17} aria-hidden="true" /></Button>
    </form>
    <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
      <DialogContent className={`${adminStyles.dialog} ${adminStyles.filterDialog}`} aria-describedby={undefined}>
        <DialogTitle>{t('admin.text.filters')}</DialogTitle>
        <div className={adminStyles.filterFields}>
    <label className={styles.field}>{t('portal.users.status')}<select value={filters.status} onChange={event => setFilters({ ...filters, status: event.target.value })}><option value="">{t('portal.users.allStatuses')}</option><option value="ACTIVE">{adminCode('ACTIVE')}</option><option value="DISABLED">{adminCode('DISABLED')}</option></select></label>
    <label className={styles.field}>{t('portal.users.role')}<select value={filters.role} onChange={event => setFilters({ ...filters, role: event.target.value })}><option value="">{t('portal.users.allRoles')}</option>{roles.map(role => <option key={role} value={role}>{adminCode(role)}</option>)}</select></label>
    <label className={styles.field}>{t('portal.users.sortBy')}<select value={filters.sortBy} onChange={event => setFilters({ ...filters, sortBy: event.target.value })}><option value="createdAt">{t('portal.users.sortCreatedAt')}</option><option value="email">{t('portal.users.sortEmail')}</option><option value="fullName">{t('portal.users.sortFullName')}</option></select></label>
    <label className={styles.field}>{t('portal.users.sortDirection')}<select value={filters.sortDir} onChange={event => setFilters({ ...filters, sortDir: event.target.value })}><option value="desc">{t('portal.users.sortDesc')}</option><option value="asc">{t('portal.users.sortAsc')}</option></select></label>
        </div>
        <Button type="button" variant="outline" className={adminStyles.iconAction} aria-label={t('admin.text.reset')} title={t('admin.text.reset')} onClick={() => setFilters({ keyword: filters.keyword, status: '', role: '', sortBy: 'createdAt', sortDir: 'desc' })}><RotateCcw size={17} aria-hidden="true" /></Button>
      </DialogContent>
    </Dialog><ResourceState resource={resource} />{resource.data && <>
    <DataTable label={t('portal.users.tableLabel')} headings={[t('portal.users.headings.user'), t('portal.users.headings.role'), t('portal.users.headings.status'), t('portal.users.headings.actions')]}>{resource.data.content?.map(user => <tr key={user.id}><td>{user.full_name || user.fullName || user.email}<p>{user.email}</p></td><td style={{ whiteSpace: 'nowrap' }}>{adminCode(user.role)}</td><td style={{ whiteSpace: 'nowrap' }}><StatusBadge status={user.status}>{adminCode(user.status)}</StatusBadge></td><td>{user.role === 'CUSTOMER' ? <p>{t('portal.users.customerReadOnly')}</p> : <div className={styles.actions}><Button variant="outline" aria-label={t('portal.users.editAria', { email: user.email })} onClick={() => setDialog({ type: 'edit', user })} className={adminStyles.iconAction} title={t('portal.users.editAria', { email: user.email })}><Pencil size={17} aria-hidden="true" /></Button><Button variant="outline" aria-label={t('portal.users.assignRoleAria', { email: user.email })} onClick={() => setDialog({ type: 'roles', user })} className={adminStyles.iconAction} title={t('portal.users.assignRoleAria', { email: user.email })}><UserRoundCog size={17} aria-hidden="true" /></Button><Button variant="outline" aria-label={t(user.status === 'DISABLED' ? 'portal.users.enableAria' : 'portal.users.disableAria', { email: user.email })} onClick={() => setDialog({ type: 'status', user })} className={adminStyles.iconAction} title={t(user.status === 'DISABLED' ? 'portal.users.enableAria' : 'portal.users.disableAria', { email: user.email })}>{user.status === 'DISABLED' ? <UserRoundCheck size={17} aria-hidden="true" /> : <UserRoundX size={17} aria-hidden="true" />}</Button></div>}</td></tr>)}</DataTable>
    {!resource.data.content?.length && <p className={adminStyles.empty} role="status">{t('portal.users.noResults')}</p>}
    <footer className={adminStyles.pagination}><span>{t('admin.messages.pagination', { page: page + 1, pages: Math.max(1, resource.data.total_pages || resource.data.totalPages || 0), count: resource.data.total_elements || resource.data.totalElements || 0 })}</span><Pagination page={page + 1} pageCount={Math.max(1, resource.data.total_pages || resource.data.totalPages || 0)} onPageChange={value => setPage(value - 1)} label={t('orders.common.pagination')} previousLabel={t('orders.common.previousPage')} nextLabel={t('orders.common.nextPage')} pageLabel={value => t('orders.common.pageNumber', { page: value })} /></footer>
  </>}{dialog && <UserDialog key={`${dialog.type}:${dialog.user?.id || 'new'}`} {...dialog} session={session} close={() => setDialog(null)} reload={resource.reload} />}</OwnerPanel>
}

function UserDialog({ type, user, session, close, reload }) {
  const { t } = useI18n()
  const [draft, setDraft] = useState({ email: '', password: '', full_name: user?.full_name || user?.fullName || '', phone: user?.phone || '', avatar: user?.avatar || '', role: user?.role || 'MANAGER' })
  const action = useApiAction()
  const navigate = useNavigate()
  const status = user?.status === 'DISABLED' ? 'ACTIVE' : 'DISABLED'
  const title = {
    create: t('portal.users.dialogTitles.create'),
    edit: t('portal.users.dialogTitles.edit'),
    roles: t('portal.users.dialogTitles.roles'),
    status: status === 'ACTIVE' ? t('portal.users.dialogTitles.enable') : t('portal.users.dialogTitles.disable'),
  }[type]
  const change = event => setDraft({ ...draft, [event.target.name]: event.target.value })
  function submit(event) {
    event.preventDefault()
    action.run(() => {
      if (type === 'status') return usersApi.status(user.id, status)
      if (type === 'roles') return usersApi.roles(user.id, draft.role)
      const body = { full_name: draft.full_name.trim(), phone: draft.phone.trim(), avatar: draft.avatar.trim() }
      return type === 'create' ? usersApi.create({ ...body, email: draft.email.trim().toLowerCase(), password: draft.password, role: draft.role }) : usersApi.update(user.id, body)
    }, t('portal.users.userSaved'), () => {
      if (String(user?.id) === String(session.id) && (type === 'roles' || (type === 'status' && status === 'DISABLED'))) {
        clearApiSession(); navigate('/auth/login', { replace: true }); return
      }
      reload(); close()
    })
  }
  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}><DialogContent className={`${styles.dialog} ${styles.merchantDialog} ${adminStyles.dialog} ${adminStyles.formDialog}`}><DialogTitle>{title}</DialogTitle><DialogDescription>{type === 'create' ? t('portal.users.createDescription') : `${t('portal.users.actionDescription', { title, email: user.email })}${type === 'roles' ? ` ${t('portal.users.roleChangeNote')}` : type === 'status' && status === 'DISABLED' ? ` ${t('portal.users.disableNote')}` : ''}`}</DialogDescription><form className={styles.form} onSubmit={submit}><fieldset disabled={action.busy} className={`${styles.form} ${['create', 'edit'].includes(type) ? adminStyles.userFields : ''}`} style={{ border: 0, padding: 0, margin: 0 }}>
    {type === 'create' && <><label className={styles.field}>{t('portal.users.emailAddress')}<input name="email" type="email" required value={draft.email} onChange={change} autoComplete="off" /></label><label className={styles.field}>{t('portal.users.initialPassword')}<input name="password" type="password" required minLength={6} maxLength={100} value={draft.password} onChange={change} autoComplete="new-password" /></label></>}
    {['create', 'edit'].includes(type) && <><label className={styles.field}>{t('portal.users.fullName')}<input name="full_name" required maxLength={100} value={draft.full_name} onChange={change} /></label><label className={styles.field}>{t('portal.users.phone')}<input name="phone" type="tel" maxLength={50} value={draft.phone} onChange={change} /></label><label className={styles.field}>{t('portal.users.avatarUrl')}<input name="avatar" type="url" maxLength={500} value={draft.avatar} onChange={change} /></label></>}
    {['create', 'roles'].includes(type) && <label className={styles.field}>{t('portal.users.accountRole')}<select name="role" value={draft.role} onChange={change} required>{!staffRoles.includes(draft.role) && <option value="">{t('portal.users.selectRole')}</option>}{staffRoles.map(role => <option key={role} value={role}>{adminCode(role)}</option>)}</select></label>}
    <div className={adminStyles.dialogActions}><Button type="submit" variant={type === 'status' && status === 'DISABLED' ? 'destructive' : 'default'}>{action.busy ? t('portal.users.saving') : t('portal.users.confirmAction', { action: title.toLowerCase() })}</Button></div>
  </fieldset><Feedback value={action.feedback} /></form></DialogContent></Dialog>
}
