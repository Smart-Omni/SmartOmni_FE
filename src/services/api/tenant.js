import { request } from './client'

const base = '/api/v1/tenants'

function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== null && value !== undefined),
  )
}

export const tenantApi = {
  list: (params = {}, signal) => request(base, {
    params: cleanParams({
      keyword: params.keyword,
      status: params.status,
      planId: params.planId,
      page: params.page,
      size: params.size,
      sort: params.sort,
    }),
    signal,
  }),
  checkSubdomain: (subdomain, signal) => request(`${base}/check-subdomain`, { params: { subdomain }, signal, authenticated: false }),
  onboard: body => request(`${base}/onboarding`, { method: 'POST', body, authenticated: false }),
  status: tenantId => request(`${base}/${encodeURIComponent(tenantId)}/status`),
  lock: (tenantId, reason) => request(`${base}/${encodeURIComponent(tenantId)}/lock`, { method: 'POST', body: { reason } }),
  unlock: tenantId => request(`${base}/${encodeURIComponent(tenantId)}/unlock`, { method: 'POST' }),
}
