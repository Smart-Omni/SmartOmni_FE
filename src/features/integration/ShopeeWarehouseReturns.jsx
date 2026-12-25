import { useCallback, useState } from 'react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { shopeeApi } from '@/services/api/shopee'
import { useI18n } from '@/shared/i18n'
import { DataTable, Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { useApiAction } from './apiHelpers'
import { ResourceState } from './ShopeeShared'
import { INSPECTION_RESULTS, inspectionLabel, inspectionResultLabel, pendingInspection } from './warehouseReturns'
import styles from '@/features/portal/OwnerWorkspace.module.css'

export function InspectionDialog({ returnId, close, reload }) {
  const { t } = useI18n()
  const loader = useCallback(signal => shopeeApi.warehouseReturn(returnId, signal), [returnId])
  const resource = useApiResource(loader)
  const action = useApiAction()
  const [result, setResult] = useState('')
  const [video, setVideo] = useState('')
  const detail = resource.data
  const items = detail?.items || []
  // TikTok restocks from the marketplace outcome, so its inspection only records what arrived.
  const recordOnly = detail?.platform === 'TIKTOK_SHOP'
  const canRestock = items.length > 0
    && items.every(item => item.sku_id != null && Number.isInteger(item.quantity_returned) && item.quantity_returned > 0
      && (item.quantity_inspected == null || item.quantity_inspected === item.quantity_returned))
    && new Set(items.map(item => item.sku_id)).size === items.length

  function submit(event) {
    event.preventDefault()
    if (!detail || !pendingInspection(detail) || !Object.hasOwn(INSPECTION_RESULTS, result) || (result === 'MATCHED' && !recordOnly && !canRestock)) return
    action.run(async () => {
      const evidence = video.trim()
      if (evidence && !/^https:\/\//i.test(evidence)) throw new Error(t('returns.inspection.httpsRequired'))
      return shopeeApi.inspectReturn(returnId, { result, ...(evidence ? { video_evidence_url: evidence } : {}) })
    }, t('returns.inspection.saved'), () => {
      setResult('')
      resource.reload()
      reload()
    })
  }

  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
    <DialogContent className={`${styles.dialog} ${styles.marketplaceDialog}`} showCloseButton={!action.busy}>
      <DialogTitle>{t('returns.inspection.dialogTitle', { id: detail?.external_return_id || returnId })}</DialogTitle>
      <DialogDescription>{recordOnly ? t('returns.inspection.dialogDescriptionRecordOnly') : t('returns.inspection.dialogDescriptionRestock')}</DialogDescription>
      <p className={styles.note}>{t('returns.inspection.marketplaceNote')}</p>
      <ResourceState resource={resource} />
      {detail && <>
        <p>{detail.status} · {inspectionLabel(detail)}{detail.restocked && ` · ${t('returns.inspection.restocked')}`}</p>
        {items.length > 0 && <DataTable
          label={t('returns.inspection.itemsTableLabel')}
          headings={[
            t('returns.inspection.itemsHeadings.item'),
            t('returns.inspection.itemsHeadings.skuId'),
            t('returns.inspection.itemsHeadings.returnedQuantity'),
          ]}
        >
          {items.map(item => <tr key={item.id}><td>{item.item_name || item.external_item_id || '—'}</td><td>{item.sku_id ?? '—'}</td><td>{item.quantity_returned ?? '—'}</td></tr>)}
        </DataTable>}
        {pendingInspection(detail) && <form className={styles.form} onSubmit={submit}>
          <label className={styles.field}>{t('returns.inspection.resultLabel')}
            <select required value={result} onChange={event => setResult(event.target.value)} disabled={action.busy}>
              <option value="">{t('returns.inspection.selectResult')}</option>
              {Object.keys(INSPECTION_RESULTS).map(key => <option key={key} value={key} disabled={key === 'MATCHED' && !recordOnly && !canRestock}>{inspectionResultLabel(key)}</option>)}
            </select>
          </label>
          {!recordOnly && !canRestock && <p className={styles.note}>{t('returns.inspection.matchedUnavailableNote')}</p>}
          <label className={styles.field}>{t('returns.inspection.videoEvidenceLabel')}
            <input type="url" value={video} onChange={event => setVideo(event.target.value)} disabled={action.busy} />
          </label>
          <Button type="submit" disabled={action.busy || !result}>
            {action.busy ? t('returns.common.saving') : result === 'MATCHED' && !recordOnly ? t('returns.inspection.confirmAndRestock') : t('returns.inspection.saveInspection')}
          </Button>
        </form>}
      </>}
      <Feedback value={action.feedback} />
    </DialogContent>
  </Dialog>
}
