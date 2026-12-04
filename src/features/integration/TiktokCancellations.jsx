import { StatusBadge } from '@/shared/ui/status-badge'
import { useCallback, useState } from 'react'
import { tiktokApi } from '@/services/api/tiktok'
import { Button } from '@/shared/ui/button'
import { useI18n } from '@/shared/i18n'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { RejectReasonSelect } from './TiktokRejectReasons'
import { ConfirmationDialog } from './ConfirmationDialog'
import { useApiResource } from './useApiResource'
import { ResourceState, TiktokResourceState } from './ShopeeShared'
import styles from '@/features/portal/OwnerWorkspace.module.css'

export default function TiktokCancellations() {
  const { t } = useI18n()
  const codes = useApiResource(tiktokApi.aftersaleReasons)
  const [filters, setFilters] = useState({ status: '', orderId: '' })
  const [query, setQuery] = useState(filters)
  const [tokens, setTokens] = useState([undefined])
  const [decision, setDecision] = useState(null)
  const [notice, setNotice] = useState('')
  const [rejectReason, setRejectReason] = useState('')
  const token = tokens.at(-1)
  const loader = useCallback(signal => tiktokApi.cancellations({
    status: query.status || undefined, orderId: query.orderId.trim() || undefined, pageSize: 20, pageToken: token,
  }, signal), [query, token])
  const resource = useApiResource(loader)
  const rows = resource.data?.cancellations ?? resource.data?.cancel_list ?? []
  const next = resource.data?.next_page_token
  async function confirm() {
    const result = await tiktokApi.decideCancellation(decision.row.cancel_id, decision.type, rejectReason.trim() || undefined)
    if (result?.approved === false || result?.rejected === false) throw new Error(t('returns.tiktok.cancellations.decisionNotAccepted'))
    return result
  }

  return <OwnerPanel title={t('returns.tiktok.cancellations.title')}>
    <form className={styles.filters} onSubmit={event => { event.preventDefault(); setQuery({ ...filters }); setTokens([undefined]) }}>
      <label className={styles.field}>{t('returns.tiktok.cancellations.orderId')}<input type="search" value={filters.orderId} onChange={event => setFilters({ ...filters, orderId: event.target.value })} /></label>
      <label className={styles.field}>{t('returns.tiktok.cancellations.status')}<select value={filters.status} onChange={event => setFilters({ ...filters, status: event.target.value })}>
        <option value="">{t('returns.common.allStatuses')}</option>
        {codes.data?.cancelStatuses?.map(item => <option key={item.code} value={item.code}>{item.code}</option>)}
      </select></label>
      <div className={styles.actions}><Button type="submit" variant="outline">{t('returns.tiktok.cancellations.search')}</Button></div>
    </form>
    {codes.error && <ResourceState resource={codes} />}
    {notice && <Feedback value={{ message: notice }} />}
    <TiktokResourceState resource={resource} />
    {resource.data && (rows.length ? <DataTable
      label={t('returns.tiktok.cancellations.tableLabel')}
      headings={[
        t('returns.tiktok.cancellations.headings.request'),
        t('returns.tiktok.cancellations.headings.order'),
        t('returns.tiktok.cancellations.headings.reason'),
        t('returns.tiktok.cancellations.headings.status'),
        t('returns.tiktok.cancellations.headings.actions'),
      ]}
    >
      {rows.map(row => <tr key={row.cancel_id}><td>{row.cancel_id}</td><td>{row.order_id}</td>
        <td>{row.cancel_reason_text || row.cancel_reason}</td><td><StatusBadge status={row.cancel_status}>{row.cancel_status}</StatusBadge></td>
        <td>{row.cancel_status === 'CANCELLATION_REQUEST_PENDING' && <div className={styles.actions}>
          <Button variant="outline" onClick={() => setDecision({ row, type: 'approve' })}>{t('returns.tiktok.cancellations.approveAction')}</Button>
          <Button variant="outline" onClick={() => { setRejectReason(''); setDecision({ row, type: 'reject' }) }}>{t('returns.tiktok.cancellations.rejectAction')}</Button>
        </div>}</td>
      </tr>)}
    </DataTable> : <p>{t('returns.tiktok.cancellations.empty')}</p>)}
    {resource.data && (tokens.length > 1 || next) && <div className={styles.actions}>
      <Button variant="secondary" disabled={tokens.length === 1} onClick={() => setTokens(tokens.slice(0, -1))}>{t('returns.common.previousPage')}</Button>
      <span>{t('returns.common.pageNumber', { page: tokens.length })}</span>
      <Button variant="secondary" disabled={!next || tokens.includes(next)} onClick={() => setTokens([...tokens, next])}>{t('returns.common.nextPage')}</Button>
    </div>}
    {decision && <ConfirmationDialog title={decision.type === 'approve' ? t('returns.tiktok.cancellations.approveTitle') : t('returns.tiktok.cancellations.rejectTitle')}
      description={t('returns.tiktok.cancellations.confirmDescription', { orderId: decision.row.order_id, cancelId: decision.row.cancel_id })}
      submit={confirm}
      children={decision.type === 'reject' ? <RejectReasonSelect id={decision.row.cancel_id} value={rejectReason} onChange={setRejectReason} /> : null} close={() => setDecision(null)} done={() => {
        setNotice(decision.type === 'approve' ? t('returns.tiktok.cancellations.approvedNotice') : t('returns.tiktok.cancellations.rejectedNotice'))
        setDecision(null)
        resource.reload()
      }} />}
  </OwnerPanel>
}
