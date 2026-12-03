import { useCallback, useState } from 'react'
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

function statusBadgeStyle(status) {
  const normalized = String(status || '').toUpperCase()
  if (normalized === 'OPEN') return { background: '#fef3c7', color: '#b45309', fontWeight: 600 }
  if (normalized === 'IN_PROGRESS') return { background: '#dbeafe', color: '#1d4ed8', fontWeight: 600 }
  if (normalized === 'RESOLVED') return { background: '#dcfce7', color: '#15803d', fontWeight: 600 }
  return { fontWeight: 600 }
}

function priorityBadgeStyle(priority) {
  const normalized = String(priority || '').toUpperCase()
  if (normalized === 'URGENT' || normalized === 'CRITICAL') return { background: '#fee2e2', color: '#991b1b', fontWeight: 700 }
  if (normalized === 'HIGH') return { background: '#ffedd5', color: '#c2410c', fontWeight: 600 }
  if (normalized === 'MEDIUM') return { background: '#fef3c7', color: '#b45309', fontWeight: 600 }
  return { background: '#f1f5f9', color: '#475569', fontWeight: 600 }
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
  // Keep hooks inside the authorized component, so opening a URL never fetches privileged data.
  return session?.role === 'SUPER_ADMIN'
    ? <SupportTicketDirectory />
    : <OwnerPanel title="Super Admin access required"><p>Your account does not have permission to manage support tickets.</p></OwnerPanel>
}

function SupportTicketDirectory() {
  const [filters, setFilters] = useState(initialFilters)
  const [query, setQuery] = useState(initialFilters)
  const [page, setPage] = useState(0)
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
    <OwnerPanel title="Support tickets">
      <form className={styles.filters} onSubmit={handleSearch}>
        <label className={styles.field}>
          Status
          <select
            value={filters.status}
            onChange={event => setFilters(current => ({ ...current, status: event.target.value }))}
          >
            <option value="">All statuses</option>
            {TICKET_STATUSES.map(status => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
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
          Assigned to
          <input
            type="text"
            value={filters.assignedTo}
            onChange={event => setFilters(current => ({ ...current, assignedTo: event.target.value }))}
            placeholder="Assignee ID"
          />
        </label>
        <label className={styles.field}>
          Security related
          <select
            value={filters.isSecurityRelated}
            onChange={event => setFilters(current => ({ ...current, isSecurityRelated: event.target.value }))}
          >
            <option value="">All tickets</option>
            <option value="true">Security related only</option>
            <option value="false">Non-security only</option>
          </select>
        </label>
        <label className={styles.field}>
          Sort
          <select
            value={filters.sort}
            onChange={event => setFilters(current => ({ ...current, sort: event.target.value }))}
          >
            <option value="createdAt,desc">Created at (newest)</option>
            <option value="createdAt,asc">Created at (oldest)</option>
            <option value="slaDueAt,asc">SLA due (earliest)</option>
            <option value="priority,desc">Priority</option>
          </select>
        </label>
        <Button type="submit">Search</Button>
        <Button type="button" variant="secondary" onClick={handleReset}>Reset</Button>
        <Button type="button" variant="outline" onClick={resource.reload}>Refresh tickets</Button>
      </form>

      <ResourceState resource={resource} />

      {resource.data && <>
        <DataTable
          label="Support tickets"
          headings={[
            'Ticket & Tenant',
            'Subject & Description',
            'Priority & Status',
            'Security & Assignment',
            'SLA & Timeline',
            'Actions',
          ]}
        >
          {rows.map(ticket => <tr
            key={ticket.id}
            style={ticket.overdue ? { background: '#fef2f2' } : undefined}
          >
            <td>
              <strong>#{ticket.id}</strong>
              <div>{ticket.tenantName || '—'}</div>
              <p className={styles.note}>Tenant ID: {ticket.tenantId ?? '—'}</p>
            </td>
            <td>
              <strong>{ticket.subject || '—'}</strong>
              <p className={styles.note}>{ticket.description || '—'}</p>
              {ticket.resolutionNote && (
                <p className={styles.note}><strong>Resolution:</strong> {ticket.resolutionNote}</p>
              )}
            </td>
            <td>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                <span className={styles.status} style={priorityBadgeStyle(ticket.priority)}>
                  {ticket.priority || '—'}
                </span>
                <span className={styles.status} style={statusBadgeStyle(ticket.status)}>
                  {ticket.status || 'OPEN'}
                </span>
              </div>
              {ticket.overdue && (
                <span
                  className={styles.status}
                  style={{ background: '#dc2626', color: '#ffffff', fontWeight: 700 }}
                >
                  OVERDUE SLA
                </span>
              )}
            </td>
            <td>
              <div>Assigned to: <strong>{ticket.assignedTo ?? 'Unassigned'}</strong></div>
              <p className={styles.note}>
                Security related:{' '}
                <strong style={{ color: ticket.isSecurityRelated ? '#dc2626' : undefined }}>
                  {ticket.isSecurityRelated ? 'Yes' : 'No'}
                </strong>
              </p>
              {ticket.securityAuditLogId !== null && (
                <p className={styles.note}>Audit Log ID: #{ticket.securityAuditLogId}</p>
              )}
            </td>
            <td>
              <div style={{ color: ticket.overdue ? '#b91c1c' : undefined, fontWeight: ticket.overdue ? 600 : 400 }}>
                SLA due: {dateTime(ticket.slaDueAt)}
              </div>
              <p className={styles.note}>Created: {dateTime(ticket.createdAt)}</p>
              {ticket.resolvedAt && <p className={styles.note}>Resolved: {dateTime(ticket.resolvedAt)}</p>}
            </td>
            <td>
              <div className={styles.actions}>
                <Button
                  variant="outline"
                  disabled={action.busy}
                  onClick={() => action.run(
                    () => supportTicketsApi.assign(ticket.id),
                    `Đã nhận xử lý phiếu #${ticket.id}.`,
                    () => resource.reload(),
                  )}
                >
                  Nhận xử lý (Assign to me)
                </Button>
                <Button
                  variant="outline"
                  disabled={action.busy}
                  onClick={() => setSelected(ticket)}
                >
                  Cập nhật trạng thái
                </Button>
              </div>
            </td>
          </tr>)}
        </DataTable>

        {!rows.length && <p>No support tickets match your filters.</p>}

        <div className={styles.actions} style={{ marginTop: 16 }}>
          <Button variant="secondary" disabled={page === 0} onClick={() => setPage(current => current - 1)}>Previous page</Button>
          <span>Page {page + 1} of {Math.max(1, totalPages)} · {totalElements} tickets</span>
          <Button variant="secondary" disabled={page + 1 >= totalPages} onClick={() => setPage(current => current + 1)}>Next page</Button>
        </div>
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
      `Phiếu hỗ trợ #${ticket.id} đã cập nhật sang ${status}.`,
      () => {
        reload()
        close()
      },
    )
  }

  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
    <DialogContent className={styles.dialog}>
      <DialogTitle>Cập nhật trạng thái phiếu #{ticket.id}</DialogTitle>
      <DialogDescription>
        Chuyển trạng thái xử lý, ghi chú kết quả giải quyết và liên kết nhật ký bảo mật (nếu có).
      </DialogDescription>
      <dl className={styles.details}>
        <div>
          <dt>Tenant</dt>
          <dd>{ticket.tenantName || '—'} (ID: {ticket.tenantId ?? '—'})</dd>
        </div>
        <div>
          <dt>Subject</dt>
          <dd>{ticket.subject || '—'}</dd>
        </div>
        <div>
          <dt>SLA due</dt>
          <dd style={ticket.overdue ? { color: '#dc2626', fontWeight: 600 } : undefined}>
            {dateTime(ticket.slaDueAt)}{ticket.overdue ? ' (OVERDUE)' : ''}
          </dd>
        </div>
      </dl>
      <form className={styles.form} onSubmit={submit}>
        <fieldset disabled={action.busy} className={styles.form} style={{ border: 0, padding: 0, margin: 0 }}>
          <label className={styles.field}>
            Trạng thái mới
            <select
              required
              value={status}
              onChange={event => setStatus(event.target.value)}
            >
              <option value="IN_PROGRESS">IN_PROGRESS</option>
              <option value="RESOLVED">RESOLVED</option>
            </select>
          </label>
          <label className={styles.field}>
            Ghi chú xử lý (resolutionNote)
            <textarea
              maxLength={2000}
              value={resolutionNote}
              onChange={event => setResolutionNote(event.target.value)}
              placeholder="Nhập phương án hoặc kết quả xử lý cho phiếu hỗ trợ..."
            />
          </label>
          <label className={styles.field}>
            <input
              type="checkbox"
              checked={isSecurityRelated}
              onChange={event => setIsSecurityRelated(event.target.checked)}
            />
            Liên quan đến bảo mật (isSecurityRelated)
          </label>
          {isSecurityRelated && (
            <label className={styles.field}>
              Security Audit Log ID (tùy chọn)
              <input
                type="number"
                min="1"
                step="1"
                value={securityAuditLogId}
                onChange={event => setSecurityAuditLogId(event.target.value)}
                placeholder="Nhập ID bản ghi Security Audit liên quan"
              />
            </label>
          )}
          <Feedback value={action.feedback} />
          <div className={styles.actions}>
            <Button type="button" variant="secondary" onClick={close}>Cancel</Button>
            <Button type="submit">{action.busy ? 'Saving…' : 'Confirm update'}</Button>
          </div>
        </fieldset>
      </form>
    </DialogContent>
  </Dialog>
}
