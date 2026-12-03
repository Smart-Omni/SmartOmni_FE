import { request } from './client'

const base = '/api/v1/support-tickets'

function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== null && value !== undefined),
  )
}

function requireTicketId(id) {
  if (id === null || id === undefined || String(id).trim() === '') {
    throw new Error('Invalid support ticket ID.')
  }
  return encodeURIComponent(id)
}

export const supportTicketsApi = {
  list: (params = {}, signal) => request(base, {
    params: cleanParams({
      status: params.status,
      tenantId: params.tenantId,
      assignedTo: params.assignedTo,
      isSecurityRelated: params.isSecurityRelated,
      page: params.page,
      size: params.size,
      sort: params.sort || 'createdAt,desc',
    }),
    signal,
  }),
  assign: (id, assigneeId) => {
    const hasAssignee = assigneeId !== undefined && assigneeId !== null && String(assigneeId).trim() !== ''
    return request(`${base}/${requireTicketId(id)}/assign`, {
      method: 'PATCH',
      params: hasAssignee ? { assigneeId } : undefined,
      body: hasAssignee ? { assigneeId } : undefined,
    })
  },
  updateStatus: (id, { status, resolutionNote, isSecurityRelated, securityAuditLogId }) => {
    const body = { status }
    if (resolutionNote !== undefined) body.resolutionNote = resolutionNote
    if (isSecurityRelated !== undefined) body.isSecurityRelated = Boolean(isSecurityRelated)
    if (securityAuditLogId !== '' && securityAuditLogId !== null && securityAuditLogId !== undefined) {
      const parsed = Number(securityAuditLogId)
      body.securityAuditLogId = Number.isNaN(parsed) ? securityAuditLogId : parsed
    }
    return request(`${base}/${requireTicketId(id)}/status`, {
      method: 'PATCH',
      body,
    })
  },
}
