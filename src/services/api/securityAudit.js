import { request } from './client'

const base = '/api/v1/security-audit-logs'

function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== null && value !== undefined),
  )
}

export const securityAuditApi = {
  list: (params = {}, signal) => request(base, {
    params: cleanParams({
      tenantId: params.tenantId,
      eventType: params.eventType,
      severity: params.severity,
      reviewStatus: params.reviewStatus,
      page: params.page,
      size: params.size,
      sort: params.sort || 'detectedAt,desc',
    }),
    signal,
  }),
  review: (id, { reviewStatus, reviewNote }) => {
    if (id === null || id === undefined || String(id).trim() === '') {
      throw new Error('Invalid security audit log ID.')
    }
    return request(`${base}/${encodeURIComponent(id)}/review`, {
      method: 'PATCH',
      body: { reviewStatus, reviewNote },
    })
  },
}
