import { useCallback, useRef, useState } from 'react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { useI18n } from '@/shared/i18n'
import { shopeeApi } from '@/services/api/shopee'
import { tiktokApi } from '@/services/api/tiktok'
import { Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { useApiAction } from './apiHelpers'
import { ResourceState } from './ShopeeShared'
import OrderFormSelect from './OrderFormSelect'
import css from './OrderActionForm.module.css'

const reasonLabels = {
  OUT_OF_STOCK: 'orders.hub.shopeeDialogs.reasonOutOfStock',
  UNDELIVERABLE_AREA: 'orders.hub.shopeeDialogs.reasonUndeliverableArea',
  CUSTOMER_REQUEST: 'orders.hub.shopeeDialogs.reasonBuyerRequest',
  BUYER_REQUESTED: 'orders.cancelForm.buyerRequested',
}

export default function CancelOrderDialog({ orderId, marketplace, close, done }) {
  const { t, lang } = useI18n()
  const heading = useRef(null)
  const [reason, setReason] = useState('')
  const action = useApiAction()
  const tiktok = marketplace === 'TIKTOK'
  const loader = useCallback(signal => tiktok
    ? tiktokApi.aftersaleReasons(signal).then(codes => codes?.sellerCancelReasons || [])
    : Promise.resolve([]), [tiktok])
  const resource = useApiResource(loader)
  const reasons = tiktok
    ? (resource.data || []).map(item => ({ value: item.name, label: reasonLabels[item.name]
      ? t(reasonLabels[item.name])
      : lang === 'vi' ? (item.textVi || item.text || item.name) : (item.text || item.textVi || item.name) }))
    : [
      { value: 'OUT_OF_STOCK', label: t('orders.hub.shopeeDialogs.reasonOutOfStock') },
      { value: 'UNDELIVERABLE_AREA', label: t('orders.hub.shopeeDialogs.reasonUndeliverableArea') },
      { value: 'CUSTOMER_REQUEST', label: t('orders.hub.shopeeDialogs.reasonBuyerRequest') },
    ]
  const selected = reason || reasons[0]?.value || ''
  const canSubmit = !resource.loading && !resource.error && reasons.some(item => item.value === selected)

  function submit(event) {
    event.preventDefault()
    if (!canSubmit || action.busy) return
    const message = t('orders.common.orderCancelled', { id: orderId })
    action.run(async () => {
      const result = await (tiktok ? tiktokApi.cancelOrder(orderId, selected) : shopeeApi.cancelOrder(orderId, selected))
      if (result?.canceled === false) throw new Error(t(tiktok ? 'orders.tiktok.errors.cancelRejected' : 'orders.hub.shopeeDialogs.cancelRejected'))
      return result
    }, message, () => done(message))
  }

  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
    <DialogContent className={css.dialog} onOpenAutoFocus={event => { event.preventDefault(); heading.current?.focus() }}>
      <header className={css.header}>
        <DialogTitle ref={heading} tabIndex={-1} className={css.title}>{t(tiktok ? 'orders.tiktok.dialogs.cancelTitle' : 'orders.hub.shopeeDialogs.cancelTitle')}</DialogTitle>
        <DialogDescription className={css.description}>{t(tiktok ? 'orders.common.tiktokOrder' : 'orders.common.shopeeOrder', { id: orderId })}</DialogDescription>
      </header>
      <form className={css.form} onSubmit={submit}>
        <div className={css.body}>
          <ResourceState resource={resource} />
          {!resource.loading && !resource.error && (reasons.length > 0
            ? <OrderFormSelect label={t('orders.common.cancellationReason')} value={selected} onChange={setReason} options={reasons} disabled={action.busy} />
            : <div className={css.field}><p className={css.note}>{t('orders.cancelForm.noReasons')}</p><Button type="button" variant="outline" onClick={resource.reload}>{t('channels.resourceState.tryAgain')}</Button></div>)}
          <Feedback value={action.feedback} />
        </div>
        <footer className={css.footer}><Button className={css.danger} variant="outline" type="submit" disabled={action.busy || !canSubmit}>
          {t(action.busy ? 'orders.common.submitting' : 'orders.common.confirmCancellation')}
        </Button></footer>
      </form>
    </DialogContent>
  </Dialog>
}
