import { StatusBadge } from '@/shared/ui/status-badge'
import { useI18n } from '@/shared/i18n'
import { tiktokApi } from '@/services/api/tiktok'
import { Button } from '@/shared/ui/button'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { TiktokResourceState } from './ShopeeShared'
import { dateTime, useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

export default function TiktokVouchers() {
  const { t } = useI18n()
  const resource = useApiResource(tiktokApi.vouchers)
  const action = useApiAction()
  const rows = resource.data || []

  return <OwnerPanel title={t('channels.tiktokVouchers.title')}>
    <div className={styles.actions}>
      <Button variant="outline" disabled={!resource.data || action.busy}
        onClick={() => action.run(tiktokApi.syncVouchers, vouchers => t('channels.tiktokVouchers.syncedFeedback', { count: vouchers.length }), resource.reload)}>{t('channels.tiktokVouchers.syncVouchers')}</Button>
    </div>
    <Feedback value={action.feedback} />
    <TiktokResourceState resource={resource} />
    {resource.data && (rows.length ? <DataTable label={t('channels.tiktokVouchers.tableLabel')} headings={[
      t('channels.tiktokVouchers.headings.voucher'),
      t('channels.tiktokVouchers.headings.discount'),
      t('channels.tiktokVouchers.headings.redeemed'),
      t('channels.tiktokVouchers.headings.expires'),
      t('channels.tiktokVouchers.headings.status'),
    ]}>
      {rows.map(row => <tr key={row.id || row.tiktokVoucherId}><td>{row.title}<p>{row.voucherCode}</p></td>
        <td>{row.discountValue}{row.discountType === 'PERCENT_OFF' ? '%' : ' VND'}</td>
        <td>{row.redeemedCount ?? 0}{row.usageLimit != null && ` / ${row.usageLimit}`}</td>
        <td>{dateTime(row.endTime)}</td><td><StatusBadge status={row.status}>{row.status}</StatusBadge></td></tr>)}
    </DataTable> : <p>{t('channels.tiktokVouchers.empty')}</p>)}
  </OwnerPanel>
}
