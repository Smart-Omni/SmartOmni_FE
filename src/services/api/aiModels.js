import { request } from './client'

const base = '/api/v1/ai/models'

function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== null && value !== undefined),
  )
}

export const aiModelsApi = {
  list: (params = {}, signal) => request(base, {
    params: cleanParams({
      tenantId: params.tenantId,
      modelType: params.modelType,
      status: params.status,
      page: params.page,
      size: params.size,
      sort: params.sort || 'trainedAt,desc',
    }),
    signal,
  }),
}
