import { useCallback, useState } from 'react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { securityAuditApi } from '@/services/api/securityAudit'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime, useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

const EVENT_TYPES = ['RLS_VIOLATION', 'CROSS_TENANT_TEST', 'LOGIN_FAILURE', 'BRUTE_FORCE_LOCK']
const SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO']
const REVIEW_STATUSES = ['OPEN', 'REVIEWED', 'DISMISSED']

const initialFilters = {
  tenantId: '',
  eventType: '',
  severity: '',
  reviewStatus: '',
  sort: 'detectedAt,desc',
}

function severityBadgeStyle(severity) {
  const normalized = String(severity || '').toUpperCase()
  if (normalized === 'CRITICAL') return { background: '#fee2e2', color: '#991b1b', fontWeight: 700 }
  if (normalized === 'HIGH') return { background: '#ffedd5', color: '#c2410c', fontWeight: 600 }
  if (normalized === 'MEDIUM' || normalized === 'WARNING') return { background: '#fef3c7', color: '#b45309', fontWeight: 600 }
  if (normalized === 'LOW' || normalized === 'INFO') return { background: '#e0f2fe', color: '#0369a1', fontWeight: 600 }
  return { fontWeight: 600 }
}

function reviewStatusBadgeStyle(status) {
  const normalized = String(status || '').toUpperCase()
  if (normalized === 'OPEN') return { background: '#fef3c7', color: '#b45309', fontWeight: 600 }
  if (normalized === 'REVIEWED') return { background: '#dcfce7', color: '#15803d', fontWeight: 600 }
  if (normalized === 'DISMISSED') return { background: '#f1f5f9', color: '#475569', fontWeight: 600 }
  return { fontWeight: 600 }
}

function normalizeLog(item) {
  return {
    id: item.id,
    tenantId: item.tenantId ?? item.tenant_id ?? null,
    tenantName: item.tenantName ?? item.tenant_name ?? '',
    eventType: item.eventType ?? item.event_type ?? '',
    severity: item.severity ?? '',
    details: item.details ?? '',
    sessionTenantId: item.sessionTenantId ?? item.session_tenant_id ?? null,
    tenantViolationCount: item.tenantViolationCount ?? item.tenant_violation_count ?? null,
    reviewStatus: item.reviewStatus ?? item.review_status ?? 'OPEN',
    reviewedBy: item.reviewedBy ?? item.reviewed_by ?? '',
    reviewedAt: item.reviewedAt ?? item.reviewed_at ?? null,
    reviewNote: item.reviewNote ?? item.review_note ?? '',
    detectedAt: item.detectedAt ?? item.detected_at ?? null,
  }
}

export default function ApiSecurityLogs({ session }) {
  // Keep hooks inside the authorized component, so opening a URL never fetches privileged data.
  return session?.role === 'SUPER_ADMIN'
    ? <SecurityLogsDirectory />
    : <OwnerPanel title="Super Admin access required"><p>Your account does not have permission to view security audit logs.</p></OwnerPanel>
}

function SecurityLogsDirectory() {
  const [filters, setFilters] = useState(initialFilters)
  const [query, setQuery] = useState(initialFilters)
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState(null)

  const loader = useCallback(signal => securityAuditApi.list({
    tenantId: query.tenantId.trim(),
    eventType: query.eventType,
    severity: query.severity,
    reviewStatus: query.reviewStatus,
    page,
    size: 20,
    sort: query.sort,
  }, signal), [query, page])

  const resource = useApiResource(loader)
  const rows = (resource.data?.content || []).map(normalizeLog)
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
    <OwnerPanel title="Security & RLS audit logs">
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
          Event type
          <select
            value={filters.eventType}
            onChange={event => setFilters(current => ({ ...current, eventType: event.target.value }))}
          >
            <option value="">All event types</option>
            {EVENT_TYPES.map(type => <option key={type} value={type}>{type}</option>)}
          </select>
        </label>
        <label className={styles.field}>
          Severity
          <select
            value={filters.severity}
            onChange={event => setFilters(current => ({ ...current, severity: event.target.value }))}
          >
            <option value="">All severities</option>
            {SEVERITIES.map(level => <option key={level} value={level}>{level}</option>)}
          </select>
        </label>
        <label className={styles.field}>
          Review status
          <select
            value={filters.reviewStatus}
            onChange={event => setFilters(current => ({ ...current, reviewStatus: event.target.value }))}
          >
            <option value="">All review statuses</option>
            {REVIEW_STATUSES.map(status => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <label className={styles.field}>
          Sort
          <select
            value={filters.sort}
            onChange={event => setFilters(current => ({ ...current, sort: event.target.value }))}
          >
            <option value="detectedAt,desc">Detected at (newest)</option>
            <option value="detectedAt,asc">Detected at (oldest)</option>
            <option value="severity,desc">Severity</option>
            <option value="reviewStatus,asc">Review status</option>
          </select>
        </label>
        <Button type="submit">Search</Button>
        <Button type="button" variant="secondary" onClick={handleReset}>Reset</Button>
        <Button type="button" variant="outline" onClick={resource.reload}>Refresh logs</Button>
      </form>

      <ResourceState resource={resource} />

      {resource.data && <>
        <DataTable
          label="Security audit logs"
          headings={[
            'ID & Detected at',
            'Tenant',
            'Event & Severity',
            'Details & Context',
            'Review status',
            'Actions',
          ]}
        >
          {rows.map(log => <tr key={log.id}>
            <td>
              <strong>#{log.id}</strong>
              <p className={styles.note}>{dateTime(log.detectedAt)}</p>
            </td>
            <td>
              <strong>{log.tenantName || '—'}</strong>
              <p className={styles.note}>Tenant ID: {log.tenantId ?? '—'}</p>
            </td>
            <td>
              <div><code>{log.eventType || '—'}</code></div>
              <p className={styles.note}>
                <span className={styles.status} style={severityBadgeStyle(log.severity)}>{log.severity || '—'}</span>
              </p>
            </td>
            <td>
              <div>{log.details || '—'}</div>
              <p className={styles.note}>
                Session tenant: {log.sessionTenantId ?? '—'} · Violations: {log.tenantViolationCount ?? '—'}
              </p>
            </td>
            <td>
              <span className={styles.status} style={reviewStatusBadgeStyle(log.reviewStatus)}>
                {log.reviewStatus || 'OPEN'}
              </span>
              {(log.reviewedBy || log.reviewedAt) && (
                <p className={styles.note}>
                  {log.reviewedBy || '—'}{log.reviewedAt ? ` · ${dateTime(log.reviewedAt)}` : ''}
                </p>
              )}
              {log.reviewNote && <p className={styles.note}>Note: {log.reviewNote}</p>}
            </td>
            <td>
              <div className={styles.actions}>
                <Button variant="outline" onClick={() => setSelected(log)}>
                  Duyệt / Xử lý
                </Button>
              </div>
            </td>
          </tr>)}
        </DataTable>

        {!rows.length && <p>No security audit logs match your filters.</p>}

        <div className={styles.actions} style={{ marginTop: 16 }}>
          <Button variant="secondary" disabled={page === 0} onClick={() => setPage(current => current - 1)}>Previous page</Button>
          <span>Page {page + 1} of {Math.max(1, totalPages)} · {totalElements} logs</span>
          <Button variant="secondary" disabled={page + 1 >= totalPages} onClick={() => setPage(current => current + 1)}>Next page</Button>
        </div>
      </>}
    </OwnerPanel>

    {selected && (
      <SecurityReviewDialog
        key={selected.id}
        log={selected}
        close={() => setSelected(null)}
        reload={resource.reload}
      />
    )}
  </>
}

function SecurityReviewDialog({ log, close, reload }) {
  const [reviewStatus, setReviewStatus] = useState(
    log.reviewStatus === 'DISMISSED' ? 'DISMISSED' : 'REVIEWED',
  )
  const [reviewNote, setReviewNote] = useState(log.reviewNote || '')
  const action = useApiAction()

  function submit(event) {
    event.preventDefault()
    action.run(
      () => securityAuditApi.review(log.id, {
        reviewStatus,
        reviewNote: reviewNote.trim(),
      }),
      `Security log #${log.id} marked as ${reviewStatus}.`,
      () => {
        reload()
        close()
      },
    )
  }

  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
    <DialogContent className={styles.dialog}>
      <DialogTitle>Duyệt / Xử lý sự kiện bảo mật #{log.id}</DialogTitle>
      <DialogDescription>
        Cập nhật trạng thái xử lý và ghi chú kiểm toán cho bản ghi bảo mật này.
      </DialogDescription>
      <dl className={styles.details}>
        <div>
          <dt>Tenant</dt>
          <dd>{log.tenantName || '—'} (ID: {log.tenantId ?? '—'})</dd>
        </div>
        <div>
          <dt>Event type</dt>
          <dd><code>{log.eventType || '—'}</code> · {log.severity || '—'}</dd>
        </div>
        <div>
          <dt>Session tenant</dt>
          <dd>{log.sessionTenantId ?? '—'} · Violations: {log.tenantViolationCount ?? '—'}</dd>
        </div>
        <div>
          <dt>Detected at</dt>
          <dd>{dateTime(log.detectedAt)}</dd>
        </div>
        <div>
          <dt>Details</dt>
          <dd>{log.details || '—'}</dd>
        </div>
      </dl>
      <form className={styles.form} onSubmit={submit}>
        <fieldset disabled={action.busy} className={styles.form} style={{ border: 0, padding: 0, margin: 0 }}>
          <label className={styles.field}>
            Review status
            <select
              required
              value={reviewStatus}
              onChange={event => setReviewStatus(event.target.value)}
            >
              <option value="REVIEWED">REVIEWED</option>
              <option value="DISMISSED">DISMISSED</option>
            </select>
          </label>
          <label className={styles.field}>
            Review note
            <textarea
              maxLength={1000}
              value={reviewNote}
              onChange={event => setReviewNote(event.target.value)}
              placeholder="Nhập ghi chú kết quả xác minh hoặc biện pháp xử lý..."
            />
          </label>
          <Feedback value={action.feedback} />
          <div className={styles.actions}>
            <Button type="button" variant="secondary" onClick={close}>Cancel</Button>
            <Button type="submit">{action.busy ? 'Saving…' : 'Confirm review'}</Button>
          </div>
        </fieldset>
      </form>
    </DialogContent>
  </Dialog>
}
