import { request } from './client'

export const insightsApi = {
  sales: (options = 7, signal) => {
    const params = typeof options === 'number'
      ? { periodDays: options }
      : (options?.from && options?.to
          ? { from: options.from, to: options.to }
          : { periodDays: options?.periodDays ?? 7 })
    return request('/api/v1/ai/insights/sales', { params, signal })
  },
  health: (signal) => request('/api/v1/ai/insights/health', { signal }),
  outcomes: (periodDays = 7, signal) => request('/api/v1/ai/insights/outcomes', { params: { periodDays }, signal }),
  calendar: {
    month: (year, month, signal) => request('/api/v1/ai/calendar/month', { params: { year, month }, signal }),
    createEvent: (body) => request('/api/v1/ai/calendar/events', { method: 'POST', body }),
    updateEvent: (id, body) => request(`/api/v1/ai/calendar/events/${id}`, { method: 'PUT', body }),
    deleteEvent: (id) => request(`/api/v1/ai/calendar/events/${id}`, { method: 'DELETE' }),
    setDecision: (templateKey, body) => request(`/api/v1/ai/calendar/decisions/${encodeURIComponent(templateKey)}`, { method: 'PUT', body }),
    clearDecision: (templateKey) => request(`/api/v1/ai/calendar/decisions/${encodeURIComponent(templateKey)}`, { method: 'DELETE' }),
    eventImpact: (eventKey, signal) => request(`/api/v1/ai/calendar/events/${encodeURIComponent(eventKey)}/impact`, { signal }),
  },
  advisor: {
    latestSnapshot: (signal) => request('/api/v1/ai/advisor/snapshots/latest', { signal }),
    generateSnapshot: (body) => request('/api/v1/ai/advisor/snapshots', { method: 'POST', body }),
    planningConfigs: (signal) => request('/api/v1/ai/advisor/planning-configs', { signal }),
    updateDefaultPlanningConfig: (body) => request('/api/v1/ai/advisor/planning-configs/default', { method: 'PUT', body }),
    updateSkuPlanningConfig: (skuId, body) => request(`/api/v1/ai/advisor/planning-configs/skus/${skuId}`, { method: 'PUT', body }),
    marginCheck: (body) => request('/api/v1/ai/advisor/margin-check', { method: 'POST', body }),
    whatIf: (body) => request('/api/v1/ai/advisor/what-if', { method: 'POST', body }),
    listConversations: (signal) => request('/api/v1/ai/advisor/conversations', { signal }),
    createConversation: () => request('/api/v1/ai/advisor/conversations', { method: 'POST' }),
    getConversation: (id, signal) => request(`/api/v1/ai/advisor/conversations/${id}`, { signal }),
    sendMessage: (id, message) => request(`/api/v1/ai/advisor/conversations/${id}/messages`, { method: 'POST', body: { message } }),
    deleteConversation: (id) => request(`/api/v1/ai/advisor/conversations/${id}`, { method: 'DELETE' }),
  },
  forecast: {
    summary: (signal) => request('/api/v1/ai/forecast/summary', { signal }),
    run: () => request('/api/v1/ai/forecast/run', { method: 'POST' }),
    bySku: (skuId, params = {}, signal) => request(`/api/v1/ai/forecast/${skuId}`, { params, signal }),
  },
}
