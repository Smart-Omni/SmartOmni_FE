import { useCallback, useState } from 'react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { useI18n } from '@/shared/i18n'
import { tiktokApi } from '@/services/api/tiktok'
import { Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { RejectReasonSelect } from './TiktokRejectReasons'
import { money, useApiAction } from './apiHelpers'
import { tiktokPackageId } from './tiktokOrderHub'
import styles from '@/features/portal/OwnerWorkspace.module.css'
import demo from './OrderHubDemo.module.css'

function HubDialog({ title, description, busy, close, children }) {
  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) close() }}>
      <DialogContent className={`${styles.dialog} ${styles.marketplaceDialog}`}>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  )
}

function FormActions({ busy, close, disabled, variant, label, busyLabel }) {
  const { t } = useI18n()
  return (
    <div className={styles.actions}>
      <Button type="button" variant="secondary" disabled={busy} onClick={close}>{t('orders.common.back')}</Button>
      <Button type="submit" variant={variant} disabled={busy || disabled}>{busy ? (busyLabel || t('orders.common.submitting')) : label}</Button>
    </div>
  )
}

function HandoverSelect({ value, onChange }) {
  const { t } = useI18n()
  return (
    <label className={styles.field}>
      {t('orders.common.handoverMethod')}
      <select value={value} onChange={e => onChange(e.target.value)}>
        <option value="DROP_OFF">{t('orders.common.handoverDropoffFull')}</option>
        <option value="PICKUP">{t('orders.common.handoverPickupFull')}</option>
      </select>
    </label>
  )
}

export function TiktokShipDialog({ orderId, close, done }) {
  const { t } = useI18n()
  const action = useApiAction()
  const [serviceId, setServiceId] = useState('')
  const [handoverMethod, setHandoverMethod] = useState('PICKUP')
  const loader = useCallback(async signal => {
    const packageId = tiktokPackageId(await tiktokApi.order(orderId, signal))
    return { packageId, providers: packageId ? await tiktokApi.shippingProviders(packageId, signal) : [] }
  }, [orderId])
  const resource = useApiResource(loader)
  const packageId = resource.data?.packageId
  const services = (resource.data?.providers || []).filter(provider => provider.shippingServiceId)

  function submit(event) {
    event.preventDefault()
    const message = result => result?.tracking_number
      ? t('orders.tiktok.dialogs.shipmentConfirmedTracking', { trackingNumber: result.tracking_number })
      : t('orders.tiktok.dialogs.shipmentArranged')
    action.run(
      () => tiktokApi.shipPackage({ orderId, packageId, shippingServiceId: serviceId || undefined, handoverMethod }),
      message,
      result => done(message(result))
    )
  }

  return (
    <HubDialog title={t('orders.common.arrangeShipment')} description={t('orders.common.tiktokShopOrder', { id: orderId })} busy={action.busy} close={close}>
      <ResourceState resource={resource} />
      {!resource.loading && !resource.error && (
        <form className={styles.form} onSubmit={submit}>
          {packageId
            ? <p className={styles.note}>{t('orders.common.packageLabel', { id: packageId })}</p>
            : <p className={styles.error}>{t('orders.tiktok.errors.noPackageForOrder')}</p>}
          <HandoverSelect value={handoverMethod} onChange={setHandoverMethod} />
          {services.length > 0 && (
            <label className={styles.field}>
              {t('orders.common.shippingService')}
              <select value={serviceId} onChange={e => setServiceId(e.target.value)}>
                <option value="">{t('orders.common.tiktokDefault')}</option>
                {services.map(provider => (
                  <option key={`${provider.shippingProviderId}:${provider.shippingServiceId}`} value={provider.shippingServiceId}>
                    {[provider.shippingProviderName, provider.shippingServiceName].filter(Boolean).join(' · ') || provider.shippingServiceId}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Feedback value={action.feedback} />
          <FormActions busy={action.busy} close={close} disabled={!packageId} label={t('orders.common.confirmShipment')} />
        </form>
      )}
    </HubDialog>
  )
}

export function TiktokBatchShipDialog({ orderIds, close, done }) {
  const { t } = useI18n()
  const action = useApiAction()
  const [handoverMethod, setHandoverMethod] = useState('DROP_OFF')

  function submit(event) {
    event.preventDefault()
    action.run(async () => {
      let ok = 0
      const failed = []
      for (const orderId of orderIds) {
        try {
          const packageId = tiktokPackageId(await tiktokApi.order(orderId))
          if (!packageId) throw new Error(t('orders.tiktok.errors.noPackage'))
          await tiktokApi.shipPackage({ orderId, packageId, handoverMethod })
          ok += 1
        } catch (err) {
          failed.push(`${orderId}: ${err.message}`)
        }
      }
      if (ok === 0 && failed.length) throw new Error(t('orders.tiktok.errors.batchFailed', { error: failed[0] }))
      return { ok, failed }
    },
    res => t('orders.tiktok.dialogs.batchConfirmed', { ok: res.ok, total: orderIds.length }),
    done)
  }

  return (
    <HubDialog
      title={t('orders.tiktok.dialogs.batchTitle', { count: orderIds.length })}
      description={t('orders.tiktok.dialogs.batchDescription')}
      busy={action.busy}
      close={close}
    >
      <form className={styles.form} onSubmit={submit}>
        <div className={demo.noteBox}>{t('orders.tiktok.dialogs.ordersToProcess')} <strong>{orderIds.join(', ')}</strong></div>
        <HandoverSelect value={handoverMethod} onChange={setHandoverMethod} />
        <Feedback value={action.feedback} />
        <FormActions busy={action.busy} close={close} label={t('orders.common.confirmBatchShipment')} busyLabel={t('orders.common.processing')} />
      </form>
    </HubDialog>
  )
}

export function TiktokEscrowDialog({ orderId, close }) {
  const { t } = useI18n()
  const loader = useCallback(signal => tiktokApi.escrow(orderId, signal), [orderId])
  const resource = useApiResource(loader)
  const p = resource.data
  const amount = value => value == null ? t('orders.common.noData') : money(value)
  const feesUnknown = p && [p.commissionFee, p.serviceFee, p.transactionFee, p.escrowAmount].every(value => value == null)
  return (
    <HubDialog title={t('orders.tiktok.dialogs.escrowTitle')} description={t('orders.common.tiktokShopOrder', { id: orderId })} close={close}>
      <ResourceState resource={resource} />
      {p && (
        <dl className={styles.details}>
          {[
            ['originalItemTotal', t('orders.escrow.originalItemTotal'), amount(p.orderOriginalPrice)],
            ['buyerPaidTotal', t('orders.escrow.buyerPaidTotal'), amount(p.buyerTotalAmount)],
            ['platformDiscount', t('orders.escrow.platformDiscount'), amount(p.platformDiscount)],
            ['sellerDiscount', t('orders.escrow.sellerDiscount'), amount(p.sellerDiscount)],
            ['shippingFee', t('orders.escrow.shippingFee'), amount(p.shippingFee)],
            ['commissionFee', t('orders.escrow.commissionFee'), amount(p.commissionFee)],
            ['transactionFee', t('orders.escrow.transactionFee'), amount(p.transactionFee)],
            ['serviceFee', t('orders.escrow.serviceFee'), amount(p.serviceFee)],
            ['returnRefund', t('orders.escrow.returnRefund'), amount(p.refundAmount)],
            ['expectedPayout', t('orders.escrow.expectedPayout'), amount(p.escrowAmount)],
            ['paymentMethod', t('orders.escrow.paymentMethod'), p.paymentMethod || '—'],
            ['currency', t('orders.escrow.currency'), p.currency || '—'],
          ].map(([key, label, value]) => (
            <div key={key}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
      )}
      {feesUnknown && <p className={styles.note}>{t('orders.tiktok.dialogs.escrowNoFeesNote')}</p>}
      <div className={styles.actions}>
        <Button variant="secondary" onClick={close}>{t('orders.common.close')}</Button>
      </div>
    </HubDialog>
  )
}

export function TiktokCancelDialog({ orderId, close, done }) {
  const { t, lang } = useI18n()
  const action = useApiAction()
  const [reason, setReason] = useState('')
  const loader = useCallback(signal => tiktokApi.aftersaleReasons(signal).then(codes => codes?.sellerCancelReasons || []), [])
  const resource = useApiResource(loader)
  const selected = reason || resource.data?.[0]?.name || ''

  function submit(event) {
    event.preventDefault()
    const message = t('orders.common.orderCancelled', { id: orderId })
    action.run(async () => {
      const res = await tiktokApi.cancelOrder(orderId, selected)
      if (res?.canceled === false) throw new Error(t('orders.tiktok.errors.cancelRejected'))
      return res
    }, message, () => done(message))
  }

  return (
    <HubDialog title={t('orders.tiktok.dialogs.cancelTitle')} description={t('orders.common.orderTitle', { id: orderId })} busy={action.busy} close={close}>
      <ResourceState resource={resource} />
      {!resource.loading && !resource.error && (
        <form className={styles.form} onSubmit={submit}>
          <label className={styles.field}>
            {t('orders.common.cancellationReason')}
            <select required value={selected} onChange={e => setReason(e.target.value)}>
              {resource.data.map(item => <option key={item.name} value={item.name}>{lang === 'vi' ? (item.textVi || item.text || item.name) : (item.text || item.textVi || item.name)}</option>)}
            </select>
          </label>
          <Feedback value={action.feedback} />
          <FormActions busy={action.busy} close={close} disabled={!selected} variant="destructive" label={t('orders.common.confirmCancellation')} />
        </form>
      )}
    </HubDialog>
  )
}

export function TiktokBuyerCancelDialog({ request, close, done }) {
  const { t } = useI18n()
  const action = useApiAction()
  const [decision, setDecision] = useState('approve')
  const [rejectReason, setRejectReason] = useState('')

  function submit(event) {
    event.preventDefault()
    const message = t('orders.common.buyerCancelProcessed')
    action.run(async () => {
      const res = await tiktokApi.decideCancellation(request.cancel_id, decision, rejectReason || undefined)
      if (res?.approved === false || res?.rejected === false) throw new Error(t('orders.tiktok.errors.actionRejected'))
      return res
    }, message, () => done(message))
  }

  return (
    <HubDialog title={t('orders.common.reviewBuyerCancellation')} description={t('orders.common.orderTitle', { id: request.order_id })} busy={action.busy} close={close}>
      <form className={styles.form} onSubmit={submit}>
        <label className={styles.field}>
          {t('orders.common.sellerDecision')}
          <select value={decision} onChange={e => setDecision(e.target.value)}>
            <option value="approve">{t('orders.common.acceptCancellation')}</option>
            <option value="reject">{t('orders.common.rejectCancellation')}</option>
          </select>
        </label>
        {decision === 'reject' && (
          <RejectReasonSelect
            id={request.cancel_id}
            value={rejectReason}
            onChange={setRejectReason}
            disabled={action.busy}
            label={t('orders.tiktok.dialogs.rejectionReasonOptional')}
            defaultLabel={t('orders.common.tiktokDefault')}
          />
        )}
        <Feedback value={action.feedback} />
        <FormActions busy={action.busy} close={close} label={t('orders.common.confirmDecision')} />
      </form>
    </HubDialog>
  )
}

// TikTok-only tools inside the order detail dialog: push SKU stock and check which after-sales requests are allowed.
export function TiktokDetailTools({ orderId, items }) {
  const { t } = useI18n()
  const [selected, setSelected] = useState(null)
  const [quantity, setQuantity] = useState('')
  const [checking, setChecking] = useState(false)
  const action = useApiAction()
  const validQuantity = /^\d+$/.test(quantity) && Number(quantity) <= 2147483647
  const stockItems = items.filter(item => item.productId && item.skuId)

  function submit(event) {
    event.preventDefault()
    if (!selected || !validQuantity) return
    action.run(
      () => tiktokApi.updateStock(selected.productId, selected.skuId, Number(quantity)),
      t('orders.common.tiktokStockUpdated', { skuId: selected.skuId }),
      () => setSelected(null)
    )
  }

  return (
    <>
      <div className={styles.actions}>
        {stockItems.map(item => (
          <Button key={`${item.skuId}:${item.price}`} variant="outline" disabled={action.busy} onClick={() => { setSelected(item); setQuantity('') }}>
            {t('orders.tiktok.dialogs.updateStockBtn', { sku: item.sku })}
          </Button>
        ))}
        <Button variant="outline" aria-expanded={checking} onClick={() => setChecking(!checking)}>
          {checking ? t('orders.common.hideAfterSalesEligibility') : t('orders.common.checkAfterSalesEligibility')}
        </Button>
      </div>
      {selected && (
        <form className={styles.form} onSubmit={submit}>
          <p>{t('orders.tiktok.dialogs.setStockPrefix')}<strong>{selected.name}</strong>{t('orders.tiktok.dialogs.setStockSuffix', { variant: selected.variant })}</p>
          <p className={styles.note}>{t('orders.common.productSkuId', { productId: selected.productId, skuId: selected.skuId })}</p>
          <label className={styles.field}>
            {t('orders.common.newTiktokStockQty')}
            <input type="number" min="0" max="2147483647" step="1" required value={quantity} disabled={action.busy} onChange={e => setQuantity(e.target.value)} />
          </label>
          <FormActions busy={action.busy} close={() => setSelected(null)} disabled={!validQuantity} label={t('orders.common.confirmStockUpdate')} busyLabel={t('orders.common.updating')} />
        </form>
      )}
      <Feedback value={action.feedback} />
      {checking && <TiktokEligibility orderId={orderId} />}
    </>
  )
}

function TiktokEligibility({ orderId }) {
  const { t } = useI18n()
  const loader = useCallback(signal => tiktokApi.aftersaleEligibility(orderId, signal), [orderId])
  const resource = useApiResource(loader)
  const types = resource.data?.request_types || []
  return (
    <>
      <ResourceState resource={resource} />
      {resource.data && <p>{types.length ? t('orders.tiktok.dialogs.allowedRequestTypes', { types: types.join(', ') }) : t('orders.tiktok.dialogs.noAllowedRequestTypes')}</p>}
    </>
  )
}
