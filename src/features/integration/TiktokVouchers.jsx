import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { StatusBadge } from '@/shared/ui/status-badge'
import { useI18n } from '@/shared/i18n'
import { tiktokApi } from '@/services/api/tiktok'
import { Button } from '@/shared/ui/button'
import { Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { TiktokResourceState } from './ShopeeShared'
import { dateTime, money, useApiAction } from './apiHelpers'
import { VoucherWorkspace, VoucherToolbar, VoucherFooter } from './VoucherWorkspace'
import { useVoucherTable, voucherStatusLabel } from './useVoucherTable'
import WorkspaceFilter from './WorkspaceFilter'
import css from './VoucherWorkspace.module.css'

export default function TiktokVouchers() {
  const { t, pick } = useI18n()
  const resource = useApiResource(tiktokApi.vouchers)
  const action = useApiAction()
  const [status, setStatus] = useState('all')
  const rows = resource.data || []
  const statuses = [...new Set(rows.map(row => row.status).filter(Boolean))]
  const table = useVoucherTable(rows.filter(row => status === 'all' || row.status === status), row => `${row.title || ''} ${row.voucherCode || ''}`)
  return <VoucherWorkspace title={t('channels.tiktokVouchers.title')} actions={
    <Button disabled={!resource.data || resource.loading || action.busy} onClick={() => action.run(tiktokApi.syncVouchers, vouchers => t('channels.tiktokVouchers.syncedFeedback', { count: vouchers.length }), resource.reload)}><RefreshCw size={16} aria-hidden="true" />{t('channels.tiktokVouchers.syncVouchers')}</Button>
  } metrics={[
    { label: pick('Voucher trong danh sách', 'Listed vouchers'), value: resource.loading ? '—' : rows.length },
    { label: pick('Đang hoạt động', 'Active'), value: resource.loading ? '—' : rows.filter(row => ['ONGOING', 'ACTIVE'].includes(String(row.status).toUpperCase())).length },
    { label: t('channels.tiktokVouchers.headings.redeemed'), value: resource.loading ? '—' : rows.reduce((sum, row) => sum + Number(row.redeemedCount || 0), 0) },
  ]}>
    <VoucherToolbar table={table} label={pick('Tìm tên hoặc mã voucher...', 'Search voucher name or code...')}>
      <WorkspaceFilter label={pick('Trạng thái voucher TikTok', 'TikTok voucher status')} value={status} onChange={value => { setStatus(value); table.setPage(1) }} options={[{ value: 'all', label: pick('Tất cả trạng thái', 'All statuses') }, ...statuses.map(value => ({ value, label: voucherStatusLabel(value, pick) }))]} />
    </VoucherToolbar>
    <div className={css.resource}><Feedback value={action.feedback} /><TiktokResourceState resource={resource} /></div>
    {resource.data && !resource.loading && !resource.error && <>
      <div className={css.tableWrap}><table className={css.table} aria-label={t('channels.tiktokVouchers.tableLabel')}>
        <thead><tr>{['voucher', 'discount', 'redeemed', 'expires', 'status'].map(key => <th key={key} scope="col">{t('channels.tiktokVouchers.headings.' + key)}</th>)}</tr></thead>
        <tbody>{table.visible.map(row => <tr key={row.id || row.tiktokVoucherId}>
          <th scope="row">{row.title}<p><code>{row.voucherCode || '—'}</code></p></th>
          <td>{row.discountType === 'PERCENT_OFF' ? `${row.discountValue}%` : money(row.discountValue)}</td>
          <td>{row.redeemedCount ?? 0}{row.usageLimit != null && ` / ${row.usageLimit}`}</td>
          <td>{dateTime(row.endTime)}</td><td><StatusBadge status={row.status}>{voucherStatusLabel(row.status, pick)}</StatusBadge></td>
        </tr>)}
        {!table.visible.length && <tr><td colSpan={5} className={css.empty}>{rows.length ? pick('Không có voucher phù hợp.', 'No matching vouchers.') : t('channels.tiktokVouchers.empty')}</td></tr>}
        </tbody>
      </table></div>
      <VoucherFooter table={table} label={pick('Phân trang voucher TikTok', 'TikTok voucher pagination')} />
    </>}
  </VoucherWorkspace>
}
