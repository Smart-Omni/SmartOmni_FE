import { request } from './client'

const base = '/api/v1/subscription-plans'

function requirePlanId(planId) {
  if (planId === null || planId === undefined || String(planId).trim() === '') {
    throw new Error('Invalid subscription plan ID.')
  }
  return encodeURIComponent(planId)
}

export const subscriptionPlansAdminApi = {
  list: signal => request(base, { signal }),
  impact: (planId, signal) => request(`${base}/${requirePlanId(planId)}/impact`, { signal }),
  create: body => request(base, { method: 'POST', body }),
  update: (planId, body) => request(`${base}/${requirePlanId(planId)}`, { method: 'PUT', body }),
  deactivate: planId => request(`${base}/${requirePlanId(planId)}`, { method: 'DELETE' }),
}
