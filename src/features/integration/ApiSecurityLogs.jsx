import { Search, RotateCcw, RefreshCw, ClipboardCheck } from 'lucide-react'
import { Pagination } from '@/shared/ui/pagination'
import { t as adminT, useI18n } from '@/shared/i18n'
import { adminCode } from './adminLabels'
import adminStyles from './AdminWorkspace.module.css'
import { StatusBadge } from '@/shared/ui/status-badge'
import { useCallback, useEffect, useState } from 'react'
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
  useI18n()
  // Keep hooks inside the authorized component, so opening a URL never fetches privileged data.
  return session?.role === 'SUPER_ADMIN'
    ? <SecurityLogsDirectory />
    : <OwnerPanel title={adminT('admin.text.super_admin_access_required')}><p>{adminT('admin.text.your_account_does_not_have_permission_to_view_security_audit_logs')}</p></OwnerPanel>
}

function SecurityLogsDirectory() {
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
    <OwnerPanel>
      <form className={`${styles.filters} ${adminStyles.filters}`} onSubmit={handleSearch}>
        <label className={styles.field}><Search size={18} className={adminStyles.filterSearchIcon} aria-hidden="true" /><span className="sr-only">{adminT('admin.text.tenant_id')}</span><input
            type="text"
            value={filters.tenantId}
            onChange={event => setFilters(current => ({ ...current, tenantId: event.target.value }))}
            placeholder={adminT('admin.text.filter_by_tenant_id')}
          />
        </label>
        <label className={styles.field}><span className="sr-only">{adminT('admin.text.event_type')}</span><select
            value={filters.eventType}
            onChange={event => setFilters(current => ({ ...current, eventType: event.target.value }))}
          >
            <option value="">{adminT('admin.text.all_event_types')}</option>
            {EVENT_TYPES.map(type => <option key={type} value={type}>{adminCode(type)}</option>)}
          </select>
        </label>
        <label className={styles.field}><span className="sr-only">{adminT('admin.text.severity')}</span><select
            value={filters.severity}
            onChange={event => setFilters(current => ({ ...current, severity: event.target.value }))}
          >
            <option value="">{adminT('admin.text.all_severities')}</option>
            {SEVERITIES.map(level => <option key={level} value={level}>{level}</option>)}
          </select>
        </label>
        <label className={styles.field}><span className="sr-only">{adminT('admin.text.review_status')}</span><select
            value={filters.reviewStatus}
            onChange={event => setFilters(current => ({ ...current, reviewStatus: event.target.value }))}
          >
            <option value="">{adminT('admin.text.all_review_statuses')}</option>
            {REVIEW_STATUSES.map(status => <option key={status} value={status}>{adminCode(status)}</option>)}
          </select>
        </label>
        <label className={styles.field}><span className="sr-only">{adminT('admin.text.sort')}</span><select
            value={filters.sort}
            onChange={event => setFilters(current => ({ ...current, sort: event.target.value }))}
          >
            <option value="detectedAt,desc">{adminT('admin.text.detected_at_newest')}</option>
            <option value="detectedAt,asc">{adminT('admin.text.detected_at_oldest')}</option>
            <option value="severity,desc">{adminT('admin.text.severity')}</option>
            <option value="reviewStatus,asc">{adminT('admin.text.review_status')}</option>
          </select>
        </label>
        <div className={adminStyles.filterActions}>
        <Button type="button" variant="secondary" onClick={handleReset} className={adminStyles.iconAction} aria-label={adminT('admin.text.reset')} title={adminT('admin.text.reset')}><RotateCcw size={17} aria-hidden="true" /></Button>
        <Button type="button" variant="outline" onClick={resource.reload} className={adminStyles.iconAction} aria-label={adminT('admin.text.refresh_logs')} title={adminT('admin.text.refresh_logs')}><RefreshCw size={17} aria-hidden="true" /></Button>

        </div>

      </form>

      <ResourceState resource={resource} />

      {resource.data && <>
        <DataTable
          label={adminT('admin.text.security_audit_logs')}
          headings={[
            adminT('admin.text.id_detected_at'),
            adminT('admin.text.tenant'),
            adminT('admin.text.event_severity'),
            adminT('admin.text.details_context'),
            adminT('admin.text.review_status'),
            adminT('admin.text.actions'),
          ]}
        >
          {rows.map(log => <tr key={log.id}>
            <td>
              <strong>#{log.id}</strong>
              <p className={styles.note}>{dateTime(log.detectedAt)}</p>
            </td>
            <td>
              <strong>{log.tenantName || '—'}</strong>
              <p className={styles.note}>{adminT('admin.text.tenant_id')}{' '}{log.tenantId ?? '—'}</p>
            </td>
            <td>
              <div><code>{log.eventType || '—'}</code></div>
              <p className={styles.note}>
                <StatusBadge tone={['CRITICAL', 'HIGH'].includes(log.severity) ? 'error' : log.severity === 'INFO' ? 'processing' : 'warning'}>{adminCode(log.severity)}</StatusBadge>
              </p>
            </td>
            <td>
              <div>{log.details || '—'}</div>
              <p className={styles.note}>{adminT('admin.text.session_tenant')}{' '}{log.sessionTenantId ?? '—'}{' '}{adminT('admin.text.violations')}{' '}{log.tenantViolationCount ?? '—'}
              </p>
            </td>
            <td>
              <StatusBadge tone={log.reviewStatus === 'REVIEWED' ? 'success' : log.reviewStatus === 'OPEN' ? 'warning' : 'processing'}>
                {adminCode(log.reviewStatus || 'OPEN')}
              </StatusBadge>
              {(log.reviewedBy || log.reviewedAt) && (
                <p className={styles.note}>
                  {log.reviewedBy || '—'}{log.reviewedAt ? ` · ${dateTime(log.reviewedAt)}` : ''}
                </p>
              )}
              {log.reviewNote && <p className={styles.note}>{adminT('admin.text.note')}{' '}{log.reviewNote}</p>}
            </td>
            <td>
              <div className={styles.actions}>
                <Button variant="outline" onClick={() => setSelected(log)} className={adminStyles.iconAction} aria-label={adminT('admin.text.review')} title={adminT('admin.text.review')}><ClipboardCheck size={17} aria-hidden="true" /></Button>
              </div>
            </td>
          </tr>)}
        </DataTable>

        {!rows.length && <p className={adminStyles.empty} role="status">{adminT('admin.text.no_security_audit_logs_match_your_filters')}</p>}

        <footer className={adminStyles.pagination}><span>{adminT('admin.messages.pagination', { page: page + 1, pages: Math.max(1, totalPages), count: totalElements })}</span><Pagination page={page + 1} pageCount={Math.max(1, totalPages)} onPageChange={value => setPage(value - 1)} label={adminT('orders.common.pagination')} previousLabel={adminT('orders.common.previousPage')} nextLabel={adminT('orders.common.nextPage')} pageLabel={value => adminT('orders.common.pageNumber', { page: value })} /></footer>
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
  useI18n()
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
      adminT('admin.messages.reviewSaved', { id: log.id, status: adminCode(reviewStatus) }),
      () => {
        reload()
        close()
      },
    )
  }

  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
    <DialogContent className={`${styles.dialog} ${adminStyles.dialog}`}>
      <DialogTitle>{adminT('admin.text.review_security_event')}{' '}{log.id}</DialogTitle>
      <DialogDescription>{adminT('admin.text.update_the_review_status_and_audit_note_for_this_security_log')}</DialogDescription>
      <dl className={styles.details}>
        <div>
          <dt>{adminT('admin.text.tenant')}</dt>
          <dd>{log.tenantName || '—'}{' ('}{adminT('admin.text.id')}{' '}{log.tenantId ?? '—'})</dd>
        </div>
        <div>
          <dt>{adminT('admin.text.event_type')}</dt>
          <dd><code>{log.eventType || '—'}</code> · {adminCode(log.severity)}</dd>
        </div>
        <div>
          <dt>{adminT('admin.text.session_tenant')}</dt>
          <dd>{log.sessionTenantId ?? '—'}{' '}{adminT('admin.text.violations')}{' '}{log.tenantViolationCount ?? '—'}</dd>
        </div>
        <div>
          <dt>{adminT('admin.text.detected_at')}</dt>
          <dd>{dateTime(log.detectedAt)}</dd>
        </div>
        <div>
          <dt>{adminT('admin.text.details')}</dt>
          <dd>{log.details || '—'}</dd>
        </div>
      </dl>
      <form className={styles.form} onSubmit={submit}>
        <fieldset disabled={action.busy} className={styles.form} style={{ border: 0, padding: 0, margin: 0 }}>
          <label className={styles.field}>{adminT('admin.text.review_status')}<select
              required
              value={reviewStatus}
              onChange={event => setReviewStatus(event.target.value)}
            >
              <option value="REVIEWED">{adminCode("REVIEWED")}</option>
              <option value="DISMISSED">{adminCode("DISMISSED")}</option>
            </select>
          </label>
          <label className={styles.field}>{adminT('admin.text.review_note')}<textarea
              maxLength={1000}
              value={reviewNote}
              onChange={event => setReviewNote(event.target.value)}
              placeholder={adminT('admin.text.enter_findings_or_corrective_actions')}
            />
          </label>
          <Feedback value={action.feedback} />
          <div className={styles.actions}>
            <Button type="button" variant="secondary" onClick={close}>{adminT('admin.text.cancel')}</Button>
            <Button type="submit">{action.busy ? adminT('admin.text.saving') : adminT('admin.text.confirm_review')}</Button>
          </div>
        </fieldset>
      </form>
    </DialogContent>
  </Dialog>
}
