import { useCallback } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { tiktokApi } from '@/services/api/tiktok'
import { useI18n } from '@/shared/i18n'
import { DataTable } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime, money } from './apiHelpers'
import { refundTotal } from './tiktokReturnHub'
import styles from '@/features/portal/OwnerWorkspace.module.css'

export default function TiktokReturnDetail({ returnId, close }) {
  const { t } = useI18n()
  const loader = useCallback(signal => tiktokApi.returnDetail(returnId, signal), [returnId])
  const resource = useApiResource(loader)
  const detail = resource.data

  return <Dialog open onOpenChange={open => { if (!open) close() }}>
    <DialogContent className={`${styles.dialog} ${styles.marketplaceDialog}`}>
      <DialogTitle>{t('returns.tiktok.detail.title', { id: returnId })}</DialogTitle>
      <DialogDescription>{t('returns.tiktok.detail.description')}</DialogDescription>
      <ResourceState resource={resource} />
      {detail && <>
        <p>{t('returns.tiktok.detail.orderSummary', { orderId: detail.order_id, status: detail.return_status, type: detail.return_type })}</p>
        <p>{detail.return_reason_text || detail.return_reason}</p>
        <p>{t('returns.tiktok.detail.refundAndTracking', { amount: money(refundTotal(detail)), tracking: detail.return_tracking_number || t('returns.common.notAssigned') })}</p>
        {detail.return_line_items?.length ? <DataTable
          label={t('returns.tiktok.detail.itemsTableLabel')}
          headings={[
            t('returns.tiktok.detail.itemsHeadings.sellerSku'),
            t('returns.tiktok.detail.itemsHeadings.quantity'),
            t('returns.tiktok.detail.itemsHeadings.refund'),
          ]}
        >
          {detail.return_line_items.map((item, index) => <tr key={item.return_line_item_id || item.return_item_id || index}><td>{item.seller_sku || item.sku_id}</td><td>{item.quantity ?? 1}</td><td>{money(refundTotal(item))}</td></tr>)}
        </DataTable> : <p>{t('returns.tiktok.detail.noLineItems')}</p>}
        <ReturnRecords returnId={returnId} />
      </>}
    </DialogContent>
  </Dialog>
}

function ReturnRecords({ returnId }) {
  const { t } = useI18n()
  const loader = useCallback(signal => tiktokApi.returnRecords(returnId, signal), [returnId])
  const resource = useApiResource(loader)
  const raw = resource.data
  const records = Array.isArray(raw) ? raw : raw?.records ?? raw?.return_records ?? []
  return <>
    <h4>{t('returns.tiktok.detail.historyHeading')}</h4>
    <ResourceState resource={resource} />
    {!resource.loading && !resource.error && (records.length
      ? <DataTable
        label={t('returns.tiktok.detail.historyHeading')}
        headings={[
          t('returns.tiktok.detail.historyHeadings.time'),
          t('returns.tiktok.detail.historyHeadings.role'),
          t('returns.tiktok.detail.historyHeadings.event'),
          t('returns.tiktok.detail.historyHeadings.details'),
        ]}
      >
        {records.map((item, index) => <tr key={index}><td>{dateTime(item.create_time)}</td><td>{item.role}</td><td>{item.event}</td><td>{[item.description, item.note, item.reason_text].filter(Boolean).join(' · ') || '—'}</td></tr>)}
      </DataTable>
      : <p>{t('returns.tiktok.detail.noHistory')}</p>)}
  </>
}
