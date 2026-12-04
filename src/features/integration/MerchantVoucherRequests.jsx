import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { StatusBadge } from '@/shared/ui/status-badge'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { useI18n } from '@/shared/i18n'
import { loyaltyApi } from '@/services/api/loyalty'
import { channelLabel } from '@/services/api/storefront'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime } from './apiHelpers'
import { VoucherWorkspace, VoucherToolbar, VoucherFooter } from './VoucherWorkspace'
import { useVoucherTable, voucherStatusLabel } from './useVoucherTable'
import WorkspaceFilter from './WorkspaceFilter'
import css from './VoucherWorkspace.module.css'

export default function MerchantVoucherRequests() {
  const { t, pick } = useI18n()
  const resource = useApiResource(loyaltyApi.rewardRequests)
  const [status, setStatus] = useState('all')
  const [platform, setPlatform] = useState('all')
  const rows = resource.data || []
  const statuses = [...new Set(rows.map(row => row.status).filter(Boolean))]
  const platforms = [...new Set(rows.map(row => row.platform).filter(Boolean))]
  const code = row => String(row.status).toUpperCase()
  const table = useVoucherTable(rows.filter(row => (status === 'all' || row.status === status) && (platform === 'all' || row.platform === platform)), row => `${row.campaignName || ''} ${row.customerId ?? ''} ${row.shopName || ''} ${row.failureReason || ''}`)
  const logo = value => ['shopee', 'tiktok_shop', 'tiktok-shop'].includes(value) ? <MarketplaceLogo marketplace={value === 'shopee' ? 'shopee' : 'tiktok'} size={16} decorative /> : null
  return <VoucherWorkspace title={t('loyalty.merchant.voucherRequestsTitle')} actions={
    <Button className={css.refresh} variant="outline" size="icon-sm" aria-label={t('loyalty.results.refresh')} title={t('loyalty.results.refresh')} disabled={resource.loading} onClick={resource.reload}><RefreshCw size={16} aria-hidden="true" /></Button>
  } metrics={[
    { label: pick('Yêu cầu trong danh sách', 'Listed requests'), value: resource.loading ? '—' : rows.length },
    { label: pick('Đang chờ / xử lý', 'Pending / processing'), value: resource.loading ? '—' : rows.filter(row => ['PENDING', 'PROCESSING'].includes(code(row))).length },
    { label: pick('Đã cấp voucher', 'Vouchers issued'), value: resource.loading ? '—' : rows.filter(row => ['ISSUED', 'SUCCESS', 'FULFILLED'].includes(code(row))).length },
  ]}>
    <VoucherToolbar table={table} label={pick('Tìm chiến dịch, khách hàng hoặc gian hàng...', 'Search campaign, customer or shop...')}>
      <WorkspaceFilter label={pick('Trạng thái yêu cầu', 'Request status')} value={status} onChange={value => { setStatus(value); table.setPage(1) }} options={[{ value: 'all', label: pick('Tất cả trạng thái', 'All statuses') }, ...statuses.map(value => ({ value, label: voucherStatusLabel(value, pick) }))]} />
      <WorkspaceFilter label={pick('Sàn yêu cầu voucher', 'Request marketplace')} value={platform} onChange={value => { setPlatform(value); table.setPage(1) }} options={[{ value: 'all', label: pick('Tất cả sàn', 'All marketplaces') }, ...platforms.map(value => ({ value, label: channelLabel(value), icon: logo(value) }))]} />
    </VoucherToolbar>
    <div className={css.resource}><ResourceState resource={resource} /></div>
    {resource.data && !resource.loading && !resource.error && <>
      <div className={css.tableWrap}><table className={css.table} aria-label={t('loyalty.results.tableLabel')}>
        <thead><tr>{['campaign', 'customerId', 'requested', 'status', 'details'].map(key => <th key={key} scope="col">{t('loyalty.results.headings.' + key)}</th>)}</tr></thead>
        <tbody>{table.visible.map(row => <tr key={row.id}>
          <th scope="row">{row.campaignName}{(row.platform || row.shopName) && <p><span className={css.channel}>{logo(row.platform)}{[row.platform ? channelLabel(row.platform) : '', row.shopName].filter(Boolean).join(' · ')}</span></p>}</th>
          <td>{row.customerId ?? '—'}</td><td>{dateTime(row.requestedAt)}</td>
          <td><StatusBadge status={row.status} tone={['ISSUED', 'SUCCESS', 'FULFILLED'].includes(code(row)) ? 'success' : undefined}>{voucherStatusLabel(row.status, pick)}</StatusBadge></td>
          <td className={css.reason}>{row.failureReason || '—'}</td>
        </tr>)}
        {!table.visible.length && <tr><td colSpan={5} className={css.empty}>{rows.length ? pick('Không có yêu cầu phù hợp.', 'No matching requests.') : t('loyalty.results.empty')}</td></tr>}
        </tbody>
      </table></div>
      <VoucherFooter table={table} label={pick('Phân trang yêu cầu voucher', 'Voucher request pagination')} />
    </>}
  </VoucherWorkspace>
}
