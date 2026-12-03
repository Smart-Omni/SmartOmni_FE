import { request } from './client'
import { currentShopSubdomain } from './host'
import { clearApiSession, saveApiSession } from './session'

// Customer accounts are shared by every shop: the session belongs to the shop being visited.
// Behind nginx the backend reads the shop from the host; the body value covers local runs without nginx.
function withShop(body) {
  const shop = currentShopSubdomain()
  return shop && !body.subdomain && body.role !== 'MANAGER' ? { ...body, subdomain: shop } : body
}

export const authApi = {
  async register(body) {
    const data = await request('/api/v1/auth/register', { method: 'POST', body: withShop(body), authenticated: false })
    return saveApiSession(data)
  },
  changePassword: body => request('/api/v1/auth/change-password', { method: 'POST', body }),
  // subdomain: shop the sign-in came from when the host itself is not a shop (e.g. /store/<shop> on the apex domain).
  async login(email, password, subdomain) {
    const data = await request('/api/v1/auth/login', { method: 'POST', body: withShop({ email: email.trim().toLowerCase(), password, ...(subdomain ? { subdomain } : {}) }), authenticated: false })
    return saveApiSession(data)
  },
  async logout() {
    try { await request('/api/v1/auth/logout', { method: 'POST' }) } finally { clearApiSession() }
  },
  forgotPassword: email => request('/api/v1/auth/forgot-password', { method: 'POST', body: { email }, authenticated: false }),
  resetPassword: (token, newPassword, confirmPassword) => request('/api/v1/auth/reset-password', { method: 'POST', body: { token, new_password: newPassword, confirm_password: confirmPassword }, authenticated: false }),
}
