// Maps TikTok Shop return DTOs (snake_case) onto the rows of the return hub.
import { t as defaultT } from '@/shared/i18n'

const toMs = epochSeconds => (epochSeconds ? Number(epochSeconds) * 1000 : null)

// refund_amount is an object {refund_total, ...} with string amounts; older payloads sent a scalar.
export const refundTotal = record => record?.refund_amount?.refund_total ?? record?.refund_amount

// Fallback when aftersale reasons do not provide returnStatuses.
export const FALLBACK_RETURN_STATUSES = ['RETURN_OR_REFUND_REQUEST_PENDING', 'AWAITING_BUYER_SHIP', 'BUYER_SHIPPED_ITEM', 'RETURN_OR_REFUND_REQUEST_SUCCESS', 'RETURN_OR_REFUND_REQUEST_COMPLETE', 'REFUND_OR_RETURN_REQUEST_REJECT', 'REJECT_RECEIVE_PACKAGE', 'RETURN_OR_REFUND_REQUEST_CANCEL']

const STATUS_META = {
  RETURN_OR_REFUND_REQUEST_PENDING: { labelKey: 'returns.tiktok.status.RETURN_OR_REFUND_REQUEST_PENDING', cls: 'statusAction', stage: 'need_action', canDecide: true },
  AWAITING_BUYER_RESPONSE: { labelKey: 'returns.tiktok.status.AWAITING_BUYER_RESPONSE', cls: 'statusAction', stage: 'need_action' },
  AWAITING_BUYER_SHIP: { labelKey: 'returns.tiktok.status.AWAITING_BUYER_SHIP', cls: 'statusTransit', stage: 'in_return_transit', awaitingShipment: true },
  // TikTok sends no delivery signal: the seller decides once the parcel is in hand.
  BUYER_SHIPPED_ITEM: { labelKey: 'returns.tiktok.status.BUYER_SHIPPED_ITEM', cls: 'statusTransit', stage: 'in_return_transit', shipped: true, canDecide: true },
  RETURN_OR_REFUND_REQUEST_SUCCESS: { labelKey: 'returns.tiktok.status.RETURN_OR_REFUND_REQUEST_SUCCESS', cls: 'statusSuccess', stage: 'completed' },
  RETURN_OR_REFUND_REQUEST_COMPLETE: { labelKey: 'returns.tiktok.status.RETURN_OR_REFUND_REQUEST_COMPLETE', cls: 'statusSuccess', stage: 'completed' },
  REFUND_OR_RETURN_REQUEST_REJECT: { labelKey: 'returns.tiktok.status.REFUND_OR_RETURN_REQUEST_REJECT', cls: 'statusClosed', stage: 'completed' },
  REJECT_RECEIVE_PACKAGE: { labelKey: 'returns.tiktok.status.REJECT_RECEIVE_PACKAGE', cls: 'statusClosed', stage: 'completed' },
  RETURN_OR_REFUND_REQUEST_CANCEL: { labelKey: 'returns.tiktok.status.RETURN_OR_REFUND_REQUEST_CANCEL', cls: 'statusClosed', stage: 'completed' },
}

export function getTiktokReturnMeta(record, t = defaultT) {
  if (record?.arbitration_status === 'IN_ARBITRATION') {
    return { label: t('returns.tiktok.status.IN_ARBITRATION'), cls: 'statusDispute', stage: 'dispute' }
  }
  // An unrecognised status stays on the default tab so it cannot go unnoticed.
  const entry = STATUS_META[record?.return_status]
  if (entry) {
    const { labelKey, ...rest } = entry
    return { ...rest, label: t(labelKey) }
  }
  return { label: record?.return_status || t('returns.tiktok.status.unknown'), cls: 'statusClosed', stage: 'need_action' }
}

// TikTok lists one line per returned unit, so identical SKUs are counted together.
function groupItems(lines = [], t = defaultT) {
  const items = new Map()
  for (const [index, line] of lines.entries()) {
    const sku = line.seller_sku || line.sku_id
    const key = sku || index
    const item = items.get(key) ?? { sku: sku || '—', name: line.product_name || t('returns.tiktok.defaultProductName'), variant: line.sku_name || '', qty: 0 }
    item.qty += line.quantity ?? 1
    items.set(key, item)
  }
  return [...items.values()]
}

export function normalizeTiktokReturn(raw, t = defaultT) {
  return {
    id: raw.return_id,
    rawStatus: raw.return_status,
    orderId: raw.order_id,
    refundOnly: raw.return_type === 'REFUND' || raw.return_type === 'REFUND_ONLY',
    reasonText: raw.return_reason_text || raw.return_reason || '—',
    refundAmount: Number(refundTotal(raw) || 0),
    shippingRefund: Number(raw.refund_amount?.refund_shipping_fee || 0),
    trackingNumber: raw.return_tracking_number || raw.tracking_number || '',
    createdAt: toMs(raw.create_time),
    items: groupItems(raw.return_line_items, t),
    meta: getTiktokReturnMeta(raw, t),
  }
}
