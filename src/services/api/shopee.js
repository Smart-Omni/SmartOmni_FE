import { request } from './client'

const base = '/api/v1/marketplace-connections/shopee'
const id = value => encodeURIComponent(value)
const get = (path, params, signal) => request(base + path, { params, signal })
const post = (path, body, params) => request(base + path, { method: 'POST', body, params })
const importReport = report => ({ ...report, id: report.runId, ...report.counters })

export const shopeeApi = {
  connection: signal => get('', undefined, signal),
  authorize: redirectUri => post('/authorization', redirectUri ? { redirect_uri: redirectUri } : undefined),
  updateSettings: autoImportProducts => request(base + '/settings', {
    method: 'PATCH',
    body: { auto_import_products: autoImportProducts },
  }),
  callback: body => post('/callback', body),
  disconnect: opts => post('/disconnect', undefined, opts?.wipeCatalog ? { wipeCatalog: true } : undefined),
  importProducts: () => post('/products/import').then(importReport),
  importRuns: signal => get('/products/import-runs', { limit: 10 }, signal).then(reports => reports.map(importReport)),
  syncWarehouses: () => post('/warehouses/sync'),
  syncPrices: () => post('/prices/sync'),
  orders: (params, signal) => get('/orders', params, signal),
  ordersPage: (params, signal) => get('/orders/page', params, signal),
  localOrders: (params, signal) => request('/api/v1/orders', { params, signal }),
  syncOrder: orderSn => post(`/orders/${id(orderSn)}/sync`),
  batchSync: params => post('/orders/batch-sync', undefined, params),
  cancelOrder: (orderSn, cancelReason) => post(`/orders/${id(orderSn)}/cancel`, { cancelReason }),
  handleCancellation: (orderSn, operation) => post(`/orders/${id(orderSn)}/handle-cancellation`, { operation }),
  handoverOrder: orderSn => post(`/orders/${id(orderSn)}/handover`),
  logisticsChannels: signal => get('/logistics/channels', undefined, signal),
  shippingParameters: orderSn => get(`/orders/${id(orderSn)}/shipping-parameter`),
  ship: (orderSn, body) => post(`/orders/${id(orderSn)}/ship`, body),
  awb: orderSn => request(`${base}/orders/${id(orderSn)}/shipping-document`, { blob: true }),
  escrow: orderSn => get(`/orders/${id(orderSn)}/escrow`),
  returns: (params, signal) => get('/returns', params, signal),
  enrichedReturns: (params, signal) => get('/returns/enriched', params, signal),
  returnDetail: returnSn => get(`/returns/${id(returnSn)}`),
  confirmReturn: returnSn => post(`/returns/${id(returnSn)}/confirm`),
  offerReturn: (returnSn, body) => post(`/returns/${id(returnSn)}/offer`, body),
  disputeReasons: returnSn => get(`/returns/${id(returnSn)}/dispute-reasons`),
  disputeReturn: (returnSn, body) => post(`/returns/${id(returnSn)}/dispute`, body),
  convertReturnImage: (file, returnSn) => {
    const form = new FormData()
    form.append('file', file)
    if (returnSn) form.append('returnSn', returnSn)
    return request(`${base}/returns/convert-image`, { method: 'POST', body: form })
  },
  uploadReturnProof: (returnSn, body) => post(`/returns/${id(returnSn)}/upload-proof`, body),
  queryReturnProof: returnSn => get(`/returns/${id(returnSn)}/proof`),
  warehouseReturns: (params, signal) => request('/api/v1/returns', { params, signal }),
  warehouseReturn: (returnId, signal) => request(`/api/v1/returns/${id(returnId)}`, { signal }),
  inspectReturn: (returnId, body) => request(`/api/v1/returns/${id(returnId)}/inspection`, { method: 'POST', body }),
  vouchers: (params, signal) => get('/vouchers', params, signal),
  voucherDetail: (voucherId, signal) => get(`/vouchers/${id(voucherId)}`, undefined, signal),
  createVoucher: body => post('/vouchers', body),
  endVoucher: voucherId => post(`/vouchers/${id(voucherId)}/end`),
}
