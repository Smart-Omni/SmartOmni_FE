import axios from 'axios'
import { apiBaseUrl } from './config'
import { currentShopSubdomain } from './host'
import { clearApiSession, readApiSession, saveApiSession } from './session'
import { t } from '@/shared/i18n'

const transport = axios.create({ baseURL: apiBaseUrl, timeout: 120_000 })
const refreshes = new Map()

export class ApiError extends Error {
  constructor(message, status, code) { super(message); this.name = 'ApiError'; this.status = status; this.code = code }
}

// Keep backend messages intact; use localized guidance only when no message is supplied.
const codeMessages = {
  TENANT_MISMATCH: 'auth.apiErrors.tenantMismatch',
  TENANT_LOCKED: 'auth.apiErrors.tenantLocked',
  CUSTOMER_NO_TENANT: 'auth.apiErrors.customerNoTenant',
  STORE_NOT_FOUND: 'auth.apiErrors.storeNotFound',
}

function apiMessage(message, fallback) {
  const normalized = typeof message === 'string'
    ? message.normalize('NFC').trim().replace(/\s+/g, ' ').replace(/[.!…]+$/u, '')
    : ''
  if (normalized === 'Gói Free chỉ hỗ trợ kết nối tối đa 1 sàn TMĐT') {
    return t('common.apiErrors.freePlanMarketplaceLimit')
  }
  return message || fallback
}

async function failure(error) {
  let body = error.response?.data
  if (body instanceof Blob) {
    try { body = JSON.parse(await body.text()) } catch { body = null }
  }
  const code = body?.code || body?.errorCode
  if (codeMessages[code]) return new ApiError(body?.message || t(codeMessages[code]), error.response?.status, code)
  return new ApiError(apiMessage(body?.message, error.response?.status === 502 ? t('common.apiErrors.backendStarting') : error.response ? t('common.apiErrors.requestFailed', { status: error.response.status }) : t('common.apiErrors.cannotReachApi')), error.response?.status, body?.code || body?.errorCode)
}

function isAccessTokenFailure(error) {
  return error.status === 401 && (!error.code || ['TOKEN_REVOKED', 'TOKEN_EXPIRED', 'UNAUTHORIZED'].includes(error.code))
}

async function refresh(session) {
  const token = session.refreshToken
  if (!refreshes.has(token)) {
    const shop = currentShopSubdomain()
    const refreshing = transport.post('/api/v1/auth/refresh', shop ? { refresh_token: token, subdomain: shop } : { refresh_token: token })
      .then(response => {
        if (!response.data.success) throw new ApiError(t('common.apiErrors.sessionExpired'), 401)
        if (readApiSession()?.refreshToken === token) saveApiSession(response.data.data)
      }).catch(error => {
        if (readApiSession()?.refreshToken === token) clearApiSession()
        throw error
      }).finally(() => refreshes.delete(token))
    refreshes.set(token, refreshing)
  }
  return refreshes.get(token)
}

export async function request(path, { method = 'GET', body, params, signal, authenticated = true, blob = false } = {}) {
  const initialSession = readApiSession()
  async function send(session) {
    if (authenticated && !session) throw new ApiError(t('common.apiErrors.sessionExpired'), 401)
    return transport.request({ url: path, method, data: body, params, signal, responseType: blob ? 'blob' : 'json', headers: authenticated ? { Authorization: `Bearer ${session.accessToken}` } : {} })
  }
  let response
  try { response = await send(initialSession) } catch (error) {
    if (axios.isCancel(error)) throw error
    if (error.response?.status === 401 && authenticated && initialSession && path !== '/api/v1/auth/logout') {
      const rejected = await failure(error)
      // TENANT_MISMATCH: the session belongs to another shop. A refresh would keep that shop, so sign in again here.
      if (rejected.code === 'TOKEN_REVOKED' || rejected.code === 'TENANT_MISMATCH') {
        if (readApiSession()?.accessToken === initialSession.accessToken) clearApiSession()
        throw rejected
      }
      if (!isAccessTokenFailure(rejected)) throw rejected
      let retrySession
      try {
        if (readApiSession()?.refreshToken === initialSession.refreshToken) await refresh(initialSession)
        retrySession = readApiSession()
        if (retrySession?.account.id !== initialSession.account.id) throw new ApiError(t('common.apiErrors.sessionChanged'), 401)
        response = await send(retrySession)
      } catch (retryError) {
        if (axios.isCancel(retryError)) throw retryError
        const rejectedRetry = retryError instanceof ApiError ? retryError : await failure(retryError)
        if (isAccessTokenFailure(rejectedRetry) && retrySession && retrySession.accessToken === readApiSession()?.accessToken) clearApiSession()
        throw rejectedRetry
      }
    } else { throw error instanceof ApiError ? error : await failure(error) }
  }
  if (blob) {
    if (!response.headers['content-type']?.includes('application/pdf')) throw new ApiError(t('common.apiErrors.notPdfDocument'), response.status)
    return response.data
  }
  if (response.data?.success !== true) throw new ApiError(apiMessage(response.data?.message, t('common.apiErrors.unexpectedResponse')), response.status, response.data?.code || response.data?.errorCode)
  return response.data.data ?? null
}
