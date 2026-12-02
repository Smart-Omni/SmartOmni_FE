import { useState } from 'react'
import { useI18n } from '@/shared/i18n'
import { tiktokApi } from '@/services/api/tiktok'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { ConfirmationDialog } from './ConfirmationDialog'
import { useApiResource } from './useApiResource'
import { TiktokResourceState } from './ShopeeShared'
import { useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

export default function TiktokCatalog() {
  const { t } = useI18n()
  const resource = useApiResource(tiktokApi.catalog)
  const [selected, setSelected] = useState(null)
  const [importing, setImporting] = useState(false)
  const [notice, setNotice] = useState('')
  const rows = resource.data || []

  function finishImport(result) {
    setImporting(false)
    setNotice(t('channels.tiktokCatalog.importFeedback', {
      status: result.status,
      imported: result.importedCount,
      linked: result.linkedExistingCount,
      skipped: result.skippedCount,
    }))
    resource.reload()
  }

  return <OwnerPanel title={t('channels.tiktokCatalog.title')}>
    <div className={styles.actions}>
      <Button disabled={!resource.data} onClick={() => setImporting(true)}>{t('channels.tiktokCatalog.runAutoImport')}</Button>
      <Button variant="outline" onClick={resource.reload}>{t('channels.tiktokCatalog.refreshCatalog')}</Button>
    </div>
    {notice && <Feedback value={{ message: notice }} />}
    <TiktokResourceState resource={resource} />
    {resource.data && (rows.length ? <DataTable label={t('channels.tiktokCatalog.tableLabel')} headings={[t('channels.tiktokCatalog.headings.product'), t('channels.tiktokCatalog.headings.tiktokSku'), t('channels.tiktokCatalog.headings.smartomniSku'), t('channels.tiktokCatalog.headings.price'), t('channels.tiktokCatalog.headings.stock'), t('channels.tiktokCatalog.headings.actions')]}>
      {rows.map(item => <tr key={`${item.tiktokProductId}:${item.tiktokSkuId}`}>
        <td>{item.productName || item.tiktokProductId}</td><td>{item.sellerSku || item.tiktokSkuId}</td>
        <td>{item.mapped ? item.localSkuCode || item.localSkuId : t('channels.tiktokCatalog.unmapped')}</td>
        <td>{item.currentPrice == null ? '—' : `${item.currentPrice} ${item.currency || ''}`}</td>
        <td>{item.stock ?? '—'}</td>
        <td>{item.tiktokProductId && item.tiktokSkuId && <Button variant="outline" onClick={() => setSelected(item)}>{t('channels.tiktokCatalog.editSkuPrice')}</Button>}</td>
      </tr>)}
    </DataTable> : <p>{t('channels.tiktokCatalog.empty')}</p>)}
    {importing && <ConfirmationDialog title={t('channels.tiktokCatalog.autoImportTitle')} description={t('channels.tiktokCatalog.autoImportDescription')}
      submit={tiktokApi.autoImport} close={() => setImporting(false)} done={finishImport} />}
    {selected && <PriceDialog item={selected} close={() => setSelected(null)} done={() => {
      setSelected(null)
      setNotice(t('channels.tiktokCatalog.skuPriceUpdated'))
      resource.reload()
    }} />}
  </OwnerPanel>
}

function PriceDialog({ item, close, done }) {
  const { t } = useI18n()
  const action = useApiAction()
  const [price, setPrice] = useState('')

  function submit(event) {
    event.preventDefault()
    action.run(() => {
      const originalPrice = Number(price)
      if (originalPrice <= 0 || !Number.isInteger(originalPrice)) throw new Error(t('channels.tiktokCatalog.invalidPriceError'))
      return tiktokApi.updatePrice({ productId: item.tiktokProductId, skuId: item.tiktokSkuId, originalPrice })
    }, t('channels.tiktokCatalog.priceUpdatedFeedback'), done)
  }

  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
    <DialogContent className={styles.dialog} showCloseButton={!action.busy}>
      <DialogTitle>{t('channels.tiktokCatalog.priceDialogTitle')}</DialogTitle>
      <DialogDescription>{item.productName || item.tiktokProductId} · {item.sellerSku || item.tiktokSkuId} · {item.currency || t('channels.tiktokCatalog.shopCurrency')}</DialogDescription>
      <form className={styles.form} onSubmit={submit}>
        <label className={styles.field}>{t('channels.tiktokCatalog.newPriceLabel')}<input type="number" min="1" step="1" required disabled={action.busy} value={price} onChange={event => setPrice(event.target.value)} /></label>
        <Feedback value={action.feedback} />
        <div className={styles.actions}>
          <Button type="button" variant="secondary" onClick={close} disabled={action.busy}>{t('channels.tiktokCatalog.back')}</Button>
          <Button type="submit" disabled={action.busy}>{action.busy ? t('channels.tiktokCatalog.saving') : t('channels.tiktokCatalog.confirmPriceChange')}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
}
