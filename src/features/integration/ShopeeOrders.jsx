import { StatusBadge } from '@/shared/ui/status-badge'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { useI18n } from '@/shared/i18n'
import { orderApi } from '@/services/api/operations'
import { shopeeApi } from '@/services/api/shopee'
import { tiktokApi } from '@/services/api/tiktok'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import ManualOrderForm from './ManualOrderForm'
import { ResourceState } from './ShopeeShared'
import { isTiktokShopDisconnected } from './marketplaces'
import { dateTime, money, useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'
import { InternalOrderActions } from './InternalOrderActions'

const statuses = ['UNPAID', 'READY_TO_SHIP', 'SHIPPED', 'TO_CONFIRM_RECEIVE', 'COMPLETED', 'CANCELLED', 'TO_RETURN', 'IN_CANCEL']
const localStatuses = ['PENDING', 'TO_SHIP', 'SHIPPED', 'DELIVERING', 'COMPLETED', 'CANCELLED', 'RETURNED', 'ON_HOLD']
const tiktokStatuses = ['UNPAID', 'ON_HOLD', 'AWAITING_SHIPMENT', 'AWAITING_COLLECTION', 'IN_TRANSIT', 'DELIVERED', 'COMPLETED', 'CANCELLED']
const packageIdOf = order => order?.package_id || order?.package_list?.[0]?.package_id || order?.line_items?.[0]?.package_id || null
const tiktokRow = order => ({ ...order, platformOrderId: order.order_id, platform: 'TIKTOK', customerName: order.recipient_address?.name || order.buyer_email, status: order.order_status, totalAmount: order.payment?.total_amount, trackingNumber: order.tracking_number })

function tiktokSyncMessage(result, t) {
  // BE develop 79ed616+: orders are queued for async processing; createdCount/updatedCount stay 0.
  if (result.enqueuedCount != null) {
    const failedPart = result.failedCount ? t('orders.hub.notices.failedPart', { failedCount: result.failedCount }) : ''
    return t('orders.list.messages.tiktokSyncQueued', { totalFetched: result.totalFetched, enqueuedCount: result.enqueuedCount, failedPart })
  }
  if (result.createdCount != null && result.updatedCount != null) {
    return t('orders.list.messages.tiktokSyncComplete', { totalFetched: result.totalFetched, createdCount: result.createdCount, updatedCount: result.updatedCount })
  }
  return t('orders.list.messages.tiktokSyncFetched', { count: result.orders?.length ?? result.order_list?.length ?? 0 })
}

// fixedSource: render one source only (Order Hub embeds the TikTok list this way).
export default function ShopeeOrders({ fixedSource }) {
  const { t, locale } = useI18n()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [source, setSource] = useState(() => fixedSource || (['local', 'shopee', 'tiktok'].includes(searchParams.get('source')) ? searchParams.get('source') : 'local'))
  const [page, setPage] = useState(0)
  const [tokens, setTokens] = useState([null])
  const [status, setStatus] = useState('')
  const [query, setQuery] = useState('')
  const [detail, setDetail] = useState(null)
  const [creating, setCreating] = useState(false)
  const [createdOrder, setCreatedOrder] = useState(null)
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState(null)
  const action = useApiAction()
  const pageToken = tokens[tokens.length - 1]
  const loader = useCallback(signal => source === 'local' ? shopeeApi.localOrders({ page, size: 20, sort: 'createdAt,desc' }, signal) : source === 'tiktok' ? tiktokApi.orders({ pageSize: 20, orderStatus: status || undefined, pageToken: pageToken || undefined }, signal) : shopeeApi.ordersPage({ pageSize: 50, orderStatus: status || undefined, cursor: pageToken || undefined }, signal), [source, page, status, pageToken])
  const resource = useApiResource(loader)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(timer) }, [])
  const statusLabel = code => {
    if (!code) return code
    const key = `orders.statusCodes.${code}`
    const translated = t(key)
    return translated === key ? code : translated
  }
  function syncTiktok() {
    return action.run(() => tiktokApi.syncOrders({}), result => tiktokSyncMessage(result, t), () => { setTokens([null]); resource.reload() })
  }
  const shopeeNextCursor = source === 'shopee' && resource.data?.more && resource.data?.nextCursor ? resource.data.nextCursor : null
  const rows = (source === 'local' ? resource.data?.content || [] : source === 'tiktok' ? (resource.data?.orders || []).map(tiktokRow) : (resource.data?.orders || (Array.isArray(resource.data) ? resource.data : []))).map(order => ({
    ...order, sn: order.platformOrderId || order.orderSn || order.id, label: order.platform || 'SHOPEE',
    internal: source === 'local',
    buyer: order.customerName || order.buyerUsername, state: order.status || order.orderStatus,
    tracking: order.trackingNumber || order.trackingNo, deadline: order.slaDeadline ? Date.parse(order.slaDeadline) : order.shipByDate ? order.shipByDate * 1000 : null,
  })).filter(order => (!status || order.state === status) && `${order.sn} ${order.buyer || ''} ${order.tracking || ''}`.toLowerCase().includes(query.trim().toLowerCase()))
  async function download(order) {
    await action.run(async () => {
      const pdf = await shopeeApi.awb(order.sn)
      const url = URL.createObjectURL(pdf)
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = `AWB-${order.sn.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`; anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
    }, t('orders.list.messages.shippingPdfDownloaded'))
  }
  return <><OwnerPanel title={t('orders.list.panelTitle')}><div className={styles.filters}>
    {!fixedSource && <label className={styles.field}>{t('orders.list.filters.orderSource')}<select value={source} onChange={event => { setSource(event.target.value); setStatus(''); setPage(0); setTokens([null]); setNotice(null) }}><option value="local">{t('orders.list.filters.localOrders')}</option><option value="shopee">{t('orders.list.filters.shopeeLive')}</option><option value="tiktok">{t('orders.list.filters.tiktokOrders')}</option></select></label>}
    <label className={styles.field}>{t('orders.list.filters.searchOrders')}<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t('orders.list.filters.searchPlaceholder')} /></label>
    <label className={styles.field}>{t('orders.list.filters.orderStatus')}<select value={status} onChange={event => { setStatus(event.target.value); setTokens([null]) }}><option value="">{t('orders.list.filters.allStatuses')}</option>{(source === 'local' ? localStatuses : source === 'tiktok' ? tiktokStatuses : statuses).map(value => <option key={value} value={value}>{statusLabel(value)}</option>)}</select></label>
  </div><p>{source === 'local' ? t('orders.list.hints.local') : source === 'tiktok' ? t('orders.list.hints.tiktok') : t('orders.list.hints.shopee')}</p>
  <div className={styles.actions}>{source === 'local' && <Button variant="outline" onClick={() => setCreating(true)}>{t('orders.list.actions.createManual')}</Button>}{source === 'tiktok' ? <Button disabled={action.busy} onClick={syncTiktok}>{t('orders.list.actions.syncTiktok')}</Button> : <Button disabled={action.busy} onClick={() => action.run(() => shopeeApi.batchSync({ pageSize: 50 }), result => t('orders.list.messages.shopeeBatchSubmitted', { count: result.length }), resource.reload)}>{t('orders.list.actions.syncShopee')}</Button>}<Button variant="outline" disabled={action.busy} onClick={resource.reload}>{t('orders.list.actions.refreshOrders')}</Button></div>
  <Feedback value={action.feedback} />{source === 'local' && createdOrder && <Feedback value={{ message: t('orders.list.messages.orderCreated', { id: createdOrder }) }} />}{source === 'tiktok' && notice && <Feedback value={notice} />}{source === 'tiktok' && isTiktokShopDisconnected(resource) ? <><Feedback value={{ error: true, message: t('orders.list.messages.tiktokDisconnected') }} /><Button variant="outline" onClick={() => navigate('/merchant/shops?marketplace=tiktok-shop')}>{t('orders.list.actions.connectTiktok')}</Button></> : <ResourceState resource={resource} />}{!resource.loading && !resource.error && <>
    {rows.length ? <DataTable label={t('orders.list.table.label')} headings={[t('orders.list.table.colOrderBuyer'), t('orders.list.table.colTotal'), t('orders.list.table.colStatusSla'), t('orders.list.table.colTracking'), t('orders.list.table.colActions')]}>{rows.map(order => <tr key={order.id || order.sn}><td>{order.sn}<p>{order.buyer || '—'} · {order.label}</p></td><td>{money(order.totalAmount)}</td><td><StatusBadge status={order.state}>{statusLabel(order.state)}</StatusBadge>{order.state === 'ON_HOLD' && <p className={styles.error}>{t('orders.list.messages.onHoldError')}</p>}{order.deadline && <p>{t('orders.list.messages.shipByLine', { date: new Date(order.deadline).toLocaleString(locale, { timeZone: 'Asia/Ho_Chi_Minh' }), status: order.deadline < now ? t('orders.list.messages.shipByOverdue') : t('orders.list.messages.shipByHoursLeft', { hours: Math.ceil((order.deadline - now) / 3600000) }) })}</p>}</td><td>{order.tracking || '—'}</td><td><div className={styles.actions}><Button variant="outline" onClick={() => setDetail(order)}>{t('orders.list.actions.viewOrderDetails')}</Button>{order.label === 'SHOPEE' && order.source !== 'MANUAL' && <><Button variant="outline" disabled={action.busy} onClick={() => action.run(() => shopeeApi.syncOrder(order.sn), t('orders.list.messages.shopeeOrderSubmitted'), resource.reload)}>{t('orders.list.actions.syncOrder')}</Button><Button variant="outline" onClick={() => setDialog({ type: 'escrow', order })}>{t('orders.list.actions.viewEscrow')}</Button>{['READY_TO_SHIP', 'TO_SHIP'].includes(order.state) && <Button variant="outline" onClick={() => setDialog({ type: 'ship', order })}>{t('orders.list.actions.arrangeShipment')}</Button>}{['READY_TO_SHIP', 'TO_SHIP', 'PENDING', 'UNPAID'].includes(order.state) && <Button variant="destructive" onClick={() => setDialog({ type: 'cancel', order })}>{t('orders.list.actions.cancelOrder')}</Button>}{order.state === 'IN_CANCEL' && <Button variant="outline" onClick={() => setDialog({ type: 'buyer-cancel', order })}>{t('orders.list.actions.reviewBuyerCancel')}</Button>}{order.tracking && <Button variant="outline" disabled={action.busy} onClick={() => download(order)}>{t('orders.list.actions.downloadAwbPdf')}</Button>}</>}{order.label === 'TIKTOK' && order.source !== 'MANUAL' && <>{order.state === 'AWAITING_SHIPMENT' && <Button variant="outline" onClick={() => { setNotice(null); setDialog({ type: 'tiktok-ship', order }) }}>{t('orders.list.actions.arrangeShipment')}</Button>}{(['AWAITING_COLLECTION', 'IN_TRANSIT'].includes(order.state) || order.tracking) && <Button variant="outline" onClick={() => setDialog({ type: 'tiktok-label', order })}>{t('orders.list.actions.downloadShippingLabel')}</Button>}{order.state !== 'UNPAID' && <Button variant="outline" onClick={() => setDialog({ type: 'tiktok-escrow', order })}>{t('orders.list.actions.viewEscrow')}</Button>}{['UNPAID', 'AWAITING_SHIPMENT'].includes(order.state) && <Button variant="destructive" onClick={() => { setNotice(null); setDialog({ type: 'tiktok-cancel', order }) }}>{t('orders.list.actions.cancelOrder')}</Button>}</>}</div></td></tr>)}</DataTable> : <p className={styles.empty}>{t('orders.common.noOrdersMatch')}</p>}
    {source === 'local' && (page > 0 || resource.data?.totalPages > 1) && <div className={`${styles.actions} ${styles.pagination}`}><Button variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>{t('orders.common.previousPage')}</Button><span>{t('orders.list.table.pageOfTotal', { page: page + 1, totalPages: Math.max(1, resource.data?.totalPages || 0), total: resource.data?.totalElements || 0 })}</span><Button variant="secondary" disabled={page + 1 >= (resource.data?.totalPages || 0)} onClick={() => setPage(page + 1)}>{t('orders.common.nextPage')}</Button></div>}
    {source === 'tiktok' && (tokens.length > 1 || resource.data?.nextPageToken) && <div className={`${styles.actions} ${styles.pagination}`}><Button variant="secondary" disabled={tokens.length === 1} onClick={() => setTokens(tokens.slice(0, -1))}>{t('orders.common.previousPage')}</Button><span>{t('orders.list.table.pageNumber', { page: tokens.length })}{resource.data?.totalCount != null && t('orders.common.ordersCountSuffix', { count: resource.data.totalCount })}</span><Button variant="secondary" disabled={!resource.data?.nextPageToken} onClick={() => setTokens([...tokens, resource.data.nextPageToken])}>{t('orders.common.nextPage')}</Button></div>}
    {source === 'shopee' && (tokens.length > 1 || shopeeNextCursor) && <div className={`${styles.actions} ${styles.pagination}`}><Button variant="secondary" disabled={tokens.length === 1} onClick={() => setTokens(tokens.slice(0, -1))}>{t('orders.common.previousPage')}</Button><span>{t('orders.list.table.pageNumber', { page: tokens.length })}</span><Button variant="secondary" disabled={!shopeeNextCursor} onClick={() => setTokens([...tokens, shopeeNextCursor])}>{t('orders.common.nextPage')}</Button></div>}
  </>}
  </OwnerPanel>
  <Dialog open={Boolean(detail)} onOpenChange={open => { if (!open) setDetail(null) }}><DialogContent className={`${styles.dialog} ${styles.marketplaceDialog}`}><DialogTitle>{t('orders.common.orderTitle', { id: detail?.sn })}</DialogTitle><DialogDescription>{detail?.buyer} · {statusLabel(detail?.state)}</DialogDescription>{detail && (detail.internal && detail.id != null ? <InternalOrderDetail key={detail.id} orderId={detail.id} reload={resource.reload} /> : detail.label === 'TIKTOK' ? <TiktokOrderDetail orderId={detail.sn} /> : <><p>{detail.shippingAddress || detail.recipientAddress?.fullAddress}</p><p>{t('orders.list.table.trackingLine', { tracking: detail.tracking || t('orders.common.notAssigned'), amount: money(detail.totalAmount) })}</p>{detail.items?.length ? <DataTable label={t('orders.list.table.lineItemsLabel')} headings={[t('orders.list.table.colItemSku'), t('orders.list.table.colQuantity'), t('orders.list.table.colPrice')]}>{detail.items.map((item, index) => <tr key={index}><td>{item.itemName}<p>{item.modelSku || item.itemSku}</p></td><td>{item.quantityPurchased}</td><td>{money(item.discountedPrice ?? item.originalPrice)}</td></tr>)}</DataTable> : <p>{t('orders.list.messages.shopeeLineItemsHint')}</p>}</>)}</DialogContent></Dialog>
  {creating && <ManualOrderForm close={() => setCreating(false)} onCreated={order => {
    setCreating(false)
    setCreatedOrder(order.id)
    setQuery('')
    setStatus('')
    setPage(0)
    resource.reload()
  }} />}
  {dialog && (dialog.type === 'tiktok-escrow' ? <TiktokEscrow key={dialog.order.sn} order={dialog.order} close={() => setDialog(null)} /> : dialog.type.startsWith('tiktok-') ? <TiktokOrderAction key={`${dialog.type}:${dialog.order.sn}`} {...dialog} close={() => setDialog(null)} done={message => { setNotice({ message }); setDialog(null); resource.reload() }} /> : <OrderAction key={`${dialog.type}:${dialog.order.sn}`} {...dialog} close={() => setDialog(null)} reload={resource.reload} />)}
  </>
}

function InternalOrderDetail({ orderId, reload }) {
  const { t } = useI18n()
  const loader = useCallback(async signal => orderApi.detail(orderId, signal), [orderId])
  const resource = useApiResource(loader)
  const order = resource.data
  return <>
    <ResourceState resource={resource} />
    {order && <>
      {order.shippingAddress && <p>{order.shippingAddress}</p>}
      <p>{t('orders.list.table.trackingLine', { tracking: order.trackingNumber || t('orders.common.notAssigned'), amount: money(order.totalAmount) })}</p>
      {order.items?.length ? <DataTable label={t('orders.list.table.lineItemsLabel')} headings={[t('orders.list.table.colItemSku'), t('orders.list.table.colQuantity'), t('orders.list.table.colUnitPrice'), t('orders.list.table.colSubtotal')]}>
        {order.items.map(item => <tr key={item.id}>
          <td>{item.productName || '—'}<p>{item.skuCode || item.skuId}</p></td>
          <td>{item.quantity}</td><td>{money(item.unitPrice)}</td><td>{money(item.subtotal)}</td>
        </tr>)}
      </DataTable> : <p>{t('orders.list.messages.noInternalLineItems')}</p>}
    </>}
    <InternalOrderActions order={order} reload={() => { resource.reload(); reload() }} />
  </>
}

function TiktokOrderDetail({ orderId }) {
  const { t } = useI18n()
  const loader = useCallback(signal => tiktokApi.order(orderId, signal), [orderId])
  const resource = useApiResource(loader)
  const order = resource.data
  const [checking, setChecking] = useState(false)
  return <><ResourceState resource={resource} />{!resource.loading && !resource.error && (order ? <><p>{order.recipient_address?.full_address}</p><p>{t('orders.list.table.trackingLine', { tracking: order.tracking_number || t('orders.common.notAssigned'), amount: money(order.payment?.total_amount) })}</p>{order.line_items?.length ? <TiktokOrderItems items={order.line_items} /> : <p>{t('orders.list.messages.noTiktokLineItems')}</p>}
    <Button variant="outline" onClick={() => setChecking(!checking)} aria-expanded={checking}>{checking ? t('orders.common.hideAfterSalesEligibility') : t('orders.common.checkAfterSalesEligibility')}</Button>
    {checking && <TiktokEligibility orderId={orderId} />}
  </> : <p>{t('orders.list.messages.tiktokOrderNotReturned')}</p>)}</>
}

function TiktokEligibility({ orderId }) {
  const { t } = useI18n()
  const loader = useCallback(signal => tiktokApi.aftersaleEligibility(orderId, signal), [orderId])
  const resource = useApiResource(loader)
  const types = resource.data?.request_types || []
  return <><ResourceState resource={resource} />
    {resource.data && <p>{types.length ? t('orders.list.messages.availableRequestTypes', { types: types.join(', ') }) : t('orders.list.messages.noEligibleRequestTypes')}</p>}
  </>
}

function TiktokOrderItems({ items }) {
  const { t } = useI18n()
  const [selected, setSelected] = useState(null)
  const [quantity, setQuantity] = useState('')
  const action = useApiAction()
  const validQuantity = /^\d+$/.test(quantity) && Number(quantity) <= 2147483647

  function submit(event) {
    event.preventDefault()
    if (!selected || !validQuantity) return
    action.run(
      () => tiktokApi.updateStock(selected.product_id, selected.sku_id, Number(quantity)),
      t('orders.common.tiktokStockUpdated', { skuId: selected.sku_id }),
      () => setSelected(null),
    )
  }

  return <>
    <DataTable label={t('orders.list.table.lineItemsLabel')} headings={[t('orders.list.table.colItemSku'), t('orders.list.table.colQuantity'), t('orders.list.table.colPrice')]}>
      {items.map((item, index) => <tr key={item.id || index}>
        <td>{item.product_name}<p>{[item.seller_sku, item.sku_name].filter(Boolean).join(' · ')}</p>
          {typeof item.product_id === 'string' && item.product_id && typeof item.sku_id === 'string' && item.sku_id &&
            <div className={styles.actions}><Button variant="outline" disabled={action.busy} onClick={() => { setSelected(item); setQuantity('') }}>{t('orders.list.actions.updateTiktokStock')}</Button></div>}
        </td>
        <td>{item.quantity}</td>
        <td>{money(item.sale_price ?? item.original_price)}</td>
      </tr>)}
    </DataTable>
    {selected && <form className={styles.form} onSubmit={submit}>
      <p>{t('orders.list.messages.setTiktokStockPrefix')}<strong>{selected.product_name}</strong>{t('orders.list.messages.setTiktokStockSuffix', { sku: selected.sku_name || selected.seller_sku || selected.sku_id })}</p>
      <p>{t('orders.common.productSkuId', { productId: selected.product_id, skuId: selected.sku_id })}</p>
      <label className={styles.field}>{t('orders.common.newTiktokStockQty')}<input type="number" min="0" max="2147483647" step="1" required value={quantity} disabled={action.busy} onChange={event => setQuantity(event.target.value)} /></label>
      <div className={styles.actions}><Button type="button" variant="secondary" disabled={action.busy} onClick={() => setSelected(null)}>{t('orders.common.back')}</Button><Button type="submit" disabled={action.busy || !validQuantity}>{action.busy ? t('orders.common.updating') : t('orders.common.confirmStockUpdate')}</Button></div>
    </form>}
    <Feedback value={action.feedback} />
  </>
}

function TiktokEscrow({ order, close }) {
  const { t } = useI18n()
  const loader = useCallback(signal => tiktokApi.escrow(order.sn, signal), [order.sn])
  const resource = useApiResource(loader)
  const escrow = resource.data
  const amountOrUnknown = value => value == null ? t('orders.common.notAvailable') : money(value)
  const net = escrow?.escrowAmount == null ? null : Number(escrow.escrowAmount)
  const feesUnknown = escrow && [escrow.commissionFee, escrow.serviceFee, escrow.transactionFee, escrow.escrowAmount].every(value => value == null)
  return <Dialog open onOpenChange={open => { if (!open) close() }}><DialogContent className={`${styles.dialog} ${styles.marketplaceDialog}`}><DialogTitle>{t('orders.list.dialogs.escrowBreakdown')}</DialogTitle><DialogDescription>{t('orders.common.tiktokOrder', { id: order.sn })}</DialogDescription><ResourceState resource={resource} />{escrow && <dl className={styles.details}>{[['originalProductPrice', t('orders.escrow.originalProductPrice'), escrow.orderOriginalPrice], ['buyerTotal', t('orders.escrow.buyerTotal'), escrow.buyerTotalAmount], ['platformDiscount', t('orders.escrow.platformDiscount'), escrow.platformDiscount], ['sellerDiscount', t('orders.escrow.sellerDiscount'), escrow.sellerDiscount], ['shippingFee', t('orders.escrow.shippingFee'), escrow.shippingFee], ['commissionFee', t('orders.escrow.commissionFee'), escrow.commissionFee], ['serviceFee', t('orders.escrow.serviceFee'), escrow.serviceFee], ['transactionFee', t('orders.escrow.transactionFee'), escrow.transactionFee], ['refundAmount', t('orders.escrow.refundAmount'), escrow.refundAmount]].map(([key, label, value]) => <div key={key}><dt>{label}</dt><dd>{amountOrUnknown(value)}</dd></div>)}<div><dt>{t('orders.escrow.netEscrow')}</dt><dd className={net != null && net < 0 ? styles.error : undefined}>{amountOrUnknown(net)}</dd></div><div><dt>{t('orders.escrow.paymentMethod')}</dt><dd>{escrow.paymentMethod || '—'}</dd></div><div><dt>{t('orders.escrow.currency')}</dt><dd>{escrow.currency || '—'}</dd></div></dl>}{feesUnknown && <p>{t('orders.list.messages.tiktokEscrowNoFees')}</p>}</DialogContent></Dialog>
}

function TiktokOrderAction({ type, order, close, done }) {
  const { t, lang } = useI18n()
  const ship = type === 'tiktok-ship'
  const cancel = type === 'tiktok-cancel'
  const action = useApiAction()
  const [reason, setReason] = useState('')
  const [shippingServiceId, setShippingServiceId] = useState('')
  const [handoverMethod, setHandoverMethod] = useState('PICKUP')
  const loader = useCallback(async signal => {
    if (cancel) {
      const codes = await tiktokApi.aftersaleReasons(signal)
      return { reasons: codes.sellerCancelReasons || [] }
    }
    const rowPackageId = packageIdOf(order)
    const packageId = ship || !rowPackageId ? await tiktokApi.order(order.sn, signal).then(packageIdOf) : rowPackageId
    if (ship) return { packageId, providers: packageId ? await tiktokApi.shippingProviders(packageId, signal) : [] }
    return { packageId }
  }, [cancel, ship, order])
  const resource = useApiResource(loader)
  const packageId = resource.data?.packageId
  const providers = resource.data?.providers || []
  const selectedReason = reason || resource.data?.reasons?.[0]?.name || ''
  function submit(event) {
    event.preventDefault()
    const shipped = result => result?.tracking_number ? t('orders.list.messages.tiktokShipConfirmedTracking', { tracking: result.tracking_number }) : t('orders.list.messages.tiktokShipConfirmed')
    if (ship) {
      return action.run(() => tiktokApi.shipPackage({ orderId: order.sn, packageId, shippingServiceId: shippingServiceId || undefined, handoverMethod }), shipped, result => done(shipped(result)))
    }
    if (cancel) return action.run(async () => {
      const result = await tiktokApi.cancelOrder(order.sn, selectedReason)
      if (result?.canceled === false) throw new Error(t('orders.tiktok.errors.cancelRejected'))
      return result
    }, t('orders.list.messages.tiktokOrderCancelled'), () => done(t('orders.list.messages.tiktokOrderCancelled')))
    action.run(async () => {
      const pdf = await tiktokApi.shippingLabel({ ...(packageId ? { packageId } : { orderId: order.sn }), documentType: 'SHIPPING_LABEL' })
      const url = URL.createObjectURL(pdf)
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = `TikTok-SHIPPING_LABEL-${order.sn.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`; anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
    }, t('orders.list.messages.tiktokLabelDownloaded'))
  }
  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}><DialogContent className={`${styles.dialog} ${styles.marketplaceDialog}`}><DialogTitle>{ship ? t('orders.list.dialogs.arrangeTiktokShipment') : cancel ? t('orders.list.dialogs.cancelTiktokOrder') : t('orders.list.dialogs.downloadShippingLabel')}</DialogTitle><DialogDescription>{t('orders.common.tiktokOrder', { id: order.sn })}</DialogDescription><ResourceState resource={resource} />{!resource.loading && !resource.error && <form className={styles.form} onSubmit={submit}>
    {cancel ? <label className={styles.field}>{t('orders.common.cancellationReason')}<select value={selectedReason} onChange={event => setReason(event.target.value)} required>
      {resource.data.reasons.map(item => <option key={item.name} value={item.name}>{lang === 'vi' ? (item.textVi || item.text || item.name) : (item.text || item.textVi || item.name)}</option>)}
    </select></label> : packageId ? <p>{t('orders.common.packageLabel', { id: packageId })}</p> : ship && <p className={styles.error}>{t('orders.list.messages.tiktokNoPackage')}</p>}
    {ship && providers.some(provider => provider.shippingServiceId) && <label className={styles.field}>{t('orders.common.shippingService')}
      <select value={shippingServiceId} onChange={event => setShippingServiceId(event.target.value)}>
        <option value="">{t('orders.common.tiktokDefault')}</option>
        {providers.filter(provider => provider.shippingServiceId).map(provider =>
          <option key={`${provider.shippingProviderId}:${provider.shippingServiceId}`} value={provider.shippingServiceId}>
            {[provider.shippingProviderName, provider.shippingServiceName].filter(Boolean).join(' · ') || provider.shippingServiceId}
          </option>
        )}
      </select>
    </label>}
    {ship && <label className={styles.field}>{t('orders.common.handoverMethod')}<select value={handoverMethod} onChange={event => setHandoverMethod(event.target.value)}><option value="PICKUP">{t('orders.list.dialogs.pickup')}</option><option value="DROP_OFF">{t('orders.list.dialogs.dropoff')}</option></select></label>}
    <Feedback value={action.feedback} /><div className={styles.actions}><Button type="button" variant="secondary" disabled={action.busy} onClick={close}>{t('orders.common.back')}</Button><Button type="submit" variant={cancel ? 'destructive' : undefined} disabled={action.busy || (ship && !packageId) || (cancel && !selectedReason)}>{action.busy ? t('orders.common.submitting') : ship ? t('orders.common.confirmShipment') : cancel ? t('orders.common.confirmCancellation') : t('orders.list.actions.downloadLabel')}</Button></div>
  </form>}</DialogContent></Dialog>
}

function OrderAction({ type, order, close, reload }) {
  const { t } = useI18n()
  const action = useApiAction()
  const [mode, setMode] = useState('dropoff')
  const [address, setAddress] = useState('')
  const [slot, setSlot] = useState('')
  const [branch, setBranch] = useState('')
  const [reason, setReason] = useState('OUT_OF_STOCK')
  const [operation, setOperation] = useState('ACCEPT')
  const loader = useCallback(() => type === 'ship' ? shopeeApi.shippingParameters(order.sn) : type === 'escrow' ? shopeeApi.escrow(order.sn) : Promise.resolve(null), [type, order.sn])
  const resource = useApiResource(loader)
  const parameters = resource.data
  const addresses = parameters?.pickupAddresses || []
  const selectedAddress = addresses.find(item => String(item.addressId) === address)
  function submit(event) {
    event.preventDefault()
    action.run(async () => {
      if (type === 'ship') return shopeeApi.ship(order.sn, mode === 'pickup' ? { shippingMode: mode, addressId: Number(address), pickupTimeId: slot } : { shippingMode: mode, ...(branch ? { branchId: Number(branch) } : {}) })
      const result = type === 'cancel' ? await shopeeApi.cancelOrder(order.sn, reason) : await shopeeApi.handleCancellation(order.sn, operation)
      if (result.canceled === false || result.success === false) throw new Error(t('orders.list.messages.shopeeRequestRejected'))
      return result
    }, t('orders.list.messages.shopeeOperationCompleted'), () => { reload(); close() })
  }
  const title = type === 'ship' ? t('orders.common.arrangeShipment') : type === 'escrow' ? t('orders.list.dialogs.escrowBreakdown') : type === 'cancel' ? t('orders.list.actions.cancelOrder') : t('orders.common.reviewBuyerCancellation')
  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}><DialogContent className={`${styles.dialog} ${styles.marketplaceDialog}`}><DialogTitle>{title}</DialogTitle><DialogDescription>{t('orders.common.shopeeOrder', { id: order.sn })}</DialogDescription><ResourceState resource={resource} />{!resource.loading && !resource.error && (type === 'escrow' ? <dl className={styles.details}>{[['merchandiseSubtotal', t('orders.escrow.merchandiseSubtotal'), parameters.orderOriginalPrice], ['buyerTotal', t('orders.escrow.buyerTotal'), parameters.buyerTotalAmount], ['shopeeShippingRebate', t('orders.escrow.shopeeShippingRebate'), parameters.shopeeShippingRebate], ['commissionFee', t('orders.escrow.commissionFee'), parameters.commissionFee], ['transactionFee', t('orders.escrow.transactionFee'), parameters.sellerTransactionFee], ['serviceFee', t('orders.escrow.serviceFee'), parameters.serviceFee], ['reverseShippingFee', t('orders.escrow.reverseShippingFee'), parameters.reverseShippingFee], ['returnRefund', t('orders.escrow.returnRefund'), parameters.sellerReturnRefund], ['netEscrow', t('orders.escrow.netEscrow'), Math.max(0, Number(parameters.escrowAmount || 0))]].map(([key, label, value]) => <div key={key}><dt>{label}</dt><dd>{money(value)}</dd></div>)}</dl> : <form className={styles.form} onSubmit={submit}>
    {type === 'ship' ? <><label className={styles.field}>{t('orders.list.dialogs.shippingMode')}<select value={mode} onChange={event => setMode(event.target.value)}><option value="dropoff">{t('orders.list.dialogs.modeDropoff')}</option><option value="pickup">{t('orders.list.dialogs.modePickup')}</option></select></label>{mode === 'pickup' ? <><label className={styles.field}>{t('orders.list.dialogs.pickupAddress')}<select required value={address} onChange={event => { setAddress(event.target.value); setSlot('') }}><option value="">{t('orders.list.dialogs.chooseAddress')}</option>{addresses.map(item => <option key={item.addressId} value={item.addressId}>{item.address}</option>)}</select></label><label className={styles.field}>{t('orders.list.dialogs.pickupTime')}<select required value={slot} onChange={event => setSlot(event.target.value)}><option value="">{t('orders.list.dialogs.chooseTimeSlot')}</option>{selectedAddress?.timeSlots?.map(item => <option key={item.pickupTimeId} value={item.pickupTimeId}>{dateTime(item.date)} · {item.timeText}</option>)}</select></label></> : parameters?.dropoffBranches?.length ? <label className={styles.field}>{t('orders.list.dialogs.dropoffBranch')}<select required value={branch} onChange={event => setBranch(event.target.value)}><option value="">{t('orders.list.dialogs.chooseBranch')}</option>{parameters.dropoffBranches.map(item => <option key={item.branchId} value={item.branchId}>{item.address || item.branchId}</option>)}</select></label> : <p>{t('orders.list.messages.shopeeNoBranchSelector')}</p>}</> : type === 'cancel' ? <label className={styles.field}>{t('orders.common.cancellationReason')}<select value={reason} onChange={event => setReason(event.target.value)}><option value="OUT_OF_STOCK">{t('orders.list.dialogs.reasonOutOfStock')}</option><option value="UNDELIVERABLE_AREA">{t('orders.list.dialogs.reasonUndeliverableArea')}</option><option value="CUSTOMER_REQUEST">{t('orders.list.dialogs.reasonCustomerRequest')}</option></select></label> : <label className={styles.field}>{t('orders.list.dialogs.buyerCancelDecision')}<select value={operation} onChange={event => setOperation(event.target.value)}><option value="ACCEPT">{t('orders.list.dialogs.accept')}</option><option value="REJECT">{t('orders.list.dialogs.reject')}</option></select></label>}
    <Feedback value={action.feedback} /><div className={styles.actions}><Button type="button" variant="secondary" disabled={action.busy} onClick={close}>{t('orders.common.back')}</Button><Button type="submit" disabled={action.busy}>{action.busy ? t('orders.common.submitting') : type === 'ship' ? t('orders.common.confirmShipment') : type === 'cancel' ? t('orders.common.confirmCancellation') : t('orders.list.actions.submitDecision')}</Button></div>
  </form>)}</DialogContent></Dialog>
}
