const labels = {
  OUT_OF_STOCK: 'orders.hub.shopeeDialogs.reasonOutOfStock',
  UNDELIVERABLE_AREA: 'orders.hub.shopeeDialogs.reasonUndeliverableArea',
  CUSTOMER_REQUEST: 'orders.hub.shopeeDialogs.reasonBuyerRequest',
  BUYER_REQUESTED: 'orders.cancelForm.buyerRequested',
}

// Translate known system codes for display only; preserve custom text and the original API values.
export function cancellationReasonLabel(code, t, fallback = code) {
  return Object.hasOwn(labels, code) ? t(labels[code]) : fallback
}
