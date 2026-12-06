import { Search, RotateCcw, RefreshCw, UserRoundPlus, PencilLine } from 'lucide-react'
import { Pagination } from '@/shared/ui/pagination'
import { t as adminT, useI18n } from '@/shared/i18n'
import { adminCode } from './adminLabels'
import adminStyles from './AdminWorkspace.module.css'
import { StatusBadge } from '@/shared/ui/status-badge'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { supportTicketsApi } from '@/services/api/supportTickets'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime, useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

const TICKET_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED']

const initialFilters = {
  status: '',
  tenantId: '',
  assignedTo: '',
  isSecurityRelated: '',
  sort: 'createdAt,desc',
}

function normalizeTicket(item) {
  return {
    id: item.id,
    tenantId: item.tenantId ?? item.tenant_id ?? null,
    tenantName: item.tenantName ?? item.tenant_name ?? '',
    subject: item.subject ?? '',
    description: item.description ?? '',
    priority: item.priority ?? '',
    status: item.status ?? 'OPEN',
    isSecurityRelated: Boolean(item.isSecurityRelated ?? item.is_security_related ?? item.securityRelated),
    securityAuditLogId: item.securityAuditLogId ?? item.security_audit_log_id ?? null,
    assignedTo: item.assignedTo ?? item.assigned_to ?? null,
    slaDueAt: item.slaDueAt ?? item.sla_due_at ?? null,
    overdue: Boolean(item.overdue ?? item.isOverdue ?? item.is_overdue),
    resolutionNote: item.resolutionNote ?? item.resolution_note ?? '',
    createdAt: item.createdAt ?? item.created_at ?? null,
    resolvedAt: item.resolvedAt ?? item.resolved_at ?? null,
  }
}

export default function ApiSupportTickets({ session }) {
  useI18n()
  // Keep hooks inside the authorized component, so opening a URL never fetches privileged data.
  return session?.role === 'SUPER_ADMIN'
    ? <SupportTicketDirectory />
    : <OwnerPanel title={adminT('admin.text.super_admin_access_required')}><p>{adminT('admin.text.your_account_does_not_have_permission_to_manage_support_tickets')}</p></OwnerPanel>
}

function SupportTicketDirectory() {
  useI18n()
  const [filters, setFilters] = useState(initialFilters)
  const [query, setQuery] = useState(initialFilters)
  const [page, setPage] = useState(0)
  useEffect(() => {
    if (Object.keys(filters).every(key => filters[key] === query[key])) return
    const timer = setTimeout(() => { setQuery(filters); setPage(0) }, 350)
    return () => clearTimeout(timer)
  }, [filters, query])
  const [selected, setSelected] = useState(null)
  const action = useApiAction()

  const loader = useCallback(signal => supportTicketsApi.list({
    status: query.status,
    tenantId: query.tenantId.trim(),
    assignedTo: query.assignedTo.trim(),
    isSecurityRelated: query.isSecurityRelated === '' ? '' : query.isSecurityRelated === 'true',
    page,
    size: 20,
    sort: query.sort,
  }, signal), [query, page])

  const resource = useApiResource(loader)
  const rows = (resource.data?.content || []).map(normalizeTicket)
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
        <label className={styles.field}><Search size={18} className={adminStyles.filterSearchIcon} aria-hidden="true" /><span className="sr-only">{adminT('admin.text.status')}</span><select
            value={filters.status}
            onChange={event => setFilters(current => ({ ...current, status: event.target.value }))}
          >
            <option value="">{adminT('admin.text.all_statuses')}</option>
            {TICKET_STATUSES.map(status => <option key={status} value={status}>{adminCode(status)}</option>)}
          </select>
        </label>
        <label className={styles.field}><span className="sr-only">{adminT('admin.text.tenant_id')}</span><input
            type="text"
            value={filters.tenantId}
            onChange={event => setFilters(current => ({ ...current, tenantId: event.target.value }))}
            placeholder={adminT('admin.text.filter_by_tenant_id')}
          />
        </label>
        <label className={styles.field}><span className="sr-only">{adminT('admin.text.assigned_to')}</span><input
            type="text"
            value={filters.assignedTo}
            onChange={event => setFilters(current => ({ ...current, assignedTo: event.target.value }))}
            placeholder={adminT('admin.text.assignee_id')}
          />
        </label>
        <label className={styles.field}><span className="sr-only">{adminT('admin.text.security_related')}</span><select
            value={filters.isSecurityRelated}
            onChange={event => setFilters(current => ({ ...current, isSecurityRelated: event.target.value }))}
          >
            <option value="">{adminT('admin.text.all_tickets')}</option>
            <option value="true">{adminT('admin.text.security_related_only')}</option>
            <option value="false">{adminT('admin.text.non_security_only')}</option>
          </select>
        </label>
        <label className={styles.field}><span className="sr-only">{adminT('admin.text.sort')}</span><select
            value={filters.sort}
            onChange={event => setFilters(current => ({ ...current, sort: event.target.value }))}
          >
            <option value="createdAt,desc">{adminT('admin.text.created_at_newest')}</option>
            <option value="createdAt,asc">{adminT('admin.text.created_at_oldest')}</option>
            <option value="slaDueAt,asc">{adminT('admin.text.sla_due_earliest')}</option>
            <option value="priority,desc">{adminT('admin.text.priority')}</option>
          </select>
        </label>
        <div className={adminStyles.filterActions}>
        <Button type="button" variant="secondary" onClick={handleReset} className={adminStyles.iconAction} aria-label={adminT('admin.text.reset')} title={adminT('admin.text.reset')}><RotateCcw size={17} aria-hidden="true" /></Button>
        <Button type="button" variant="outline" onClick={resource.reload} className={adminStyles.iconAction} aria-label={adminT('admin.text.refresh_tickets')} title={adminT('admin.text.refresh_tickets')}><RefreshCw size={17} aria-hidden="true" /></Button>

        </div>

      </form>

      <ResourceState resource={resource} />

      {resource.data && <>
        <DataTable
          label={adminT('admin.text.support_tickets')}
          headings={[
            adminT('admin.text.ticket_tenant'),
            adminT('admin.text.subject_description'),
            adminT('admin.text.priority_status'),
            adminT('admin.text.security_assignment'),
            adminT('admin.text.sla_timeline'),
            adminT('admin.text.actions'),
          ]}
        >
          {rows.map(ticket => <tr
            key={ticket.id}
            style={ticket.overdue ? { background: '#fef2f2' } : undefined}
          >
            <td>
              <strong>#{ticket.id}</strong>
              <div>{ticket.tenantName || '—'}</div>
              <p className={styles.note}>{adminT('admin.text.tenant_id')}{' '}{ticket.tenantId ?? '—'}</p>
            </td>
            <td>
              <strong>{ticket.subject || '—'}</strong>
              <p className={styles.note}>{ticket.description || '—'}</p>
              {ticket.resolutionNote && (
                <p className={styles.note}><strong>{adminT('admin.text.resolution')}</strong> {ticket.resolutionNote}</p>
              )}
            </td>
            <td>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                <StatusBadge tone={['URGENT', 'CRITICAL', 'HIGH'].includes(ticket.priority) ? 'error' : 'warning'}>
                  {adminCode(ticket.priority)}
                </StatusBadge>
                <StatusBadge status={ticket.status}>
                  {adminCode(ticket.status || 'OPEN')}
                </StatusBadge>
              </div>
              {ticket.overdue && (
                <StatusBadge tone="error">{adminT('admin.text.overdue_sla')}</StatusBadge>
              )}
            </td>
            <td>
              <div>{adminT('admin.text.assigned_to')}{' '}<strong>{ticket.assignedTo ?? adminCode('UNASSIGNED')}</strong></div>
              <p className={styles.note}>{adminT('admin.text.security_related')}{' '}
                <strong style={{ color: ticket.isSecurityRelated ? '#dc2626' : undefined }}>
                  {ticket.isSecurityRelated ? adminT('admin.text.yes') : adminT('admin.text.no')}
                </strong>
              </p>
              {ticket.securityAuditLogId !== null && (
                <p className={styles.note}>{adminT('admin.text.audit_log_id')}{' '}{ticket.securityAuditLogId}</p>
              )}
            </td>
            <td>
              <div style={{ color: ticket.overdue ? '#b91c1c' : undefined, fontWeight: ticket.overdue ? 600 : 400 }}>{adminT('admin.text.sla_due')}{' '}{dateTime(ticket.slaDueAt)}
              </div>
              <p className={styles.note}>{adminT('admin.text.created')}{' '}{dateTime(ticket.createdAt)}</p>
              {ticket.resolvedAt && <p className={styles.note}>{adminT('admin.text.resolved')}{' '}{dateTime(ticket.resolvedAt)}</p>}
            </td>
            <td>
              <div className={styles.actions}>
                <Button
                  variant="outline"
                  disabled={action.busy}
                  onClick={() => action.run(
                    () => supportTicketsApi.assign(ticket.id),
                    adminT('admin.messages.assigned', { id: ticket.id }),
                    () => resource.reload(),
                  )}
                 className={adminStyles.iconAction} aria-label={adminT('admin.text.assign_to_me')} title={adminT('admin.text.assign_to_me')}><UserRoundPlus size={17} aria-hidden="true" /></Button>
                <Button
                  variant="outline"
                  disabled={action.busy}
                  onClick={() => setSelected(ticket)}
                 className={adminStyles.iconAction} aria-label={adminT('admin.text.update_status')} title={adminT('admin.text.update_status')}><PencilLine size={17} aria-hidden="true" /></Button>
              </div>
            </td>
          </tr>)}
        </DataTable>

        {!rows.length && <p className={adminStyles.empty} role="status">{adminT('admin.text.no_support_tickets_match_your_filters')}</p>}

        <footer className={adminStyles.pagination}><span>{adminT('admin.messages.pagination', { page: page + 1, pages: Math.max(1, totalPages), count: totalElements })}</span><Pagination page={page + 1} pageCount={Math.max(1, totalPages)} onPageChange={value => setPage(value - 1)} label={adminT('orders.common.pagination')} previousLabel={adminT('orders.common.previousPage')} nextLabel={adminT('orders.common.nextPage')} pageLabel={value => adminT('orders.common.pageNumber', { page: value })} /></footer>
      </>}

      <Feedback value={action.feedback} />
    </OwnerPanel>

    {selected && (
      <TicketStatusDialog
        key={selected.id}
        ticket={selected}
        close={() => setSelected(null)}
        reload={resource.reload}
      />
    )}
  </>
}

function TicketStatusDialog({ ticket, close, reload }) {
  useI18n()
  const [status, setStatus] = useState(
    ticket.status === 'RESOLVED' ? 'RESOLVED' : 'IN_PROGRESS',
  )
  const [resolutionNote, setResolutionNote] = useState(ticket.resolutionNote || '')
  const [isSecurityRelated, setIsSecurityRelated] = useState(Boolean(ticket.isSecurityRelated))
  const [securityAuditLogId, setSecurityAuditLogId] = useState(
    ticket.securityAuditLogId !== null && ticket.securityAuditLogId !== undefined
      ? String(ticket.securityAuditLogId)
      : '',
  )
  const action = useApiAction()

  function submit(event) {
    event.preventDefault()
    action.run(
      () => supportTicketsApi.updateStatus(ticket.id, {
        status,
        resolutionNote: resolutionNote.trim(),
        isSecurityRelated,
        securityAuditLogId: isSecurityRelated ? securityAuditLogId.trim() : undefined,
      }),
      adminT('admin.messages.ticketUpdated', { id: ticket.id, status: adminCode(status) }),
      () => {
        reload()
        close()
      },
    )
  }

  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
    <DialogContent className={`${styles.dialog} ${adminStyles.dialog}`}>
      <DialogTitle>{adminT('admin.text.update_ticket')}{' '}{ticket.id}</DialogTitle>
      <DialogDescription>{adminT('admin.text.update_the_status_resolution_notes_and_linked_security_log')}</DialogDescription>
      <dl className={styles.details}>
        <div>
          <dt>{adminT('admin.text.tenant')}</dt>
          <dd>{ticket.tenantName || '—'}{adminT('admin.text.id')}{' '}{ticket.tenantId ?? '—'})</dd>
        </div>
        <div>
          <dt>{adminT('admin.text.subject')}</dt>
          <dd>{ticket.subject || '—'}</dd>
        </div>
        <div>
          <dt>{adminT('admin.text.sla_due')}</dt>
          <dd style={ticket.overdue ? { color: '#dc2626', fontWeight: 600 } : undefined}>
            {dateTime(ticket.slaDueAt)}{ticket.overdue ? adminT('admin.text.overdue') : ''}
          </dd>
        </div>
      </dl>
      <form className={styles.form} onSubmit={submit}>
        <fieldset disabled={action.busy} className={styles.form} style={{ border: 0, padding: 0, margin: 0 }}>
          <label className={styles.field}>{adminT('admin.text.new_status')}<select
              required
              value={status}
              onChange={event => setStatus(event.target.value)}
            >
              <option value="IN_PROGRESS">{adminCode("IN_PROGRESS")}</option>
              <option value="RESOLVED">{adminCode("RESOLVED")}</option>
            </select>
          </label>
          <label className={styles.field}>{adminT('admin.text.resolution_note')}<textarea
              maxLength={2000}
              value={resolutionNote}
              onChange={event => setResolutionNote(event.target.value)}
              placeholder={adminT('admin.text.enter_a_resolution_or_handling_notes')}
            />
          </label>
          <label className={styles.field}>
            <input
              type="checkbox"
              checked={isSecurityRelated}
              onChange={event => setIsSecurityRelated(event.target.checked)}
            />{adminT('admin.text.security_related')}</label>
          {isSecurityRelated && (
            <label className={styles.field}>{adminT('admin.text.security_audit_log_id_optional')}<input
                type="number"
                min="1"
                step="1"
                value={securityAuditLogId}
                onChange={event => setSecurityAuditLogId(event.target.value)}
                placeholder={adminT('admin.text.enter_a_related_security_audit_log_id')}
              />
            </label>
          )}
          <Feedback value={action.feedback} />
          <div className={styles.actions}>
            <Button type="button" variant="secondary" onClick={close}>{adminT('admin.text.cancel')}</Button>
            <Button type="submit">{action.busy ? adminT('admin.text.saving') : adminT('admin.text.confirm_update')}</Button>
          </div>
        </fieldset>
      </form>
    </DialogContent>
  </Dialog>
}
