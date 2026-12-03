// Host helpers kept free of API imports so the HTTP client can use them without an import cycle.

export function validSubdomain(value) { return /^[a-z0-9-]{3,30}$/.test(value) }

const configuredBaseDomains = (import.meta.env.VITE_BASE_DOMAIN || '')
  .split(',')
  .map(d => d.trim().toLowerCase())
  .filter(Boolean)

const hostedDomains = [...new Set(['smartomni.vn', ...configuredBaseDomains])]
const allBaseDomains = [...new Set([...hostedDomains, 'smartomni.local', 'lvh.me', 'localhost'])]

function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }

const subdomainHostPattern = new RegExp(`^([a-z0-9-]+)\\.(?:${allBaseDomains.map(escapeRegex).join('|')})$`)

export function isHostedDomain(hostname) {
  const clean = (hostname || '').toLowerCase()
  return hostedDomains.some(domain => clean === domain || clean.endsWith(`.${domain}`))
}

export function tenantSubdomainFromHost(hostname) {
  const match = subdomainHostPattern.exec((hostname || '').toLowerCase())
  const slug = match?.[1]
  if (!slug || !validSubdomain(slug) || ['admin', 'api', 'auth', 'app', 'www', 'static', 'mail'].includes(slug)) return null
  return slug
}

/** Shop named by a `?subdomain=` link (e.g. sign-in from /store/<shop> on the apex domain), or null. */
export function linkedShopSubdomain(params) {
  const value = params?.get('subdomain')?.trim().toLowerCase()
  return value && validSubdomain(value) ? value : null
}

/** Shop subdomain of the page being viewed (e.g. `apple` on apple.smartomni.ap.vn), or null. */
export function currentShopSubdomain() {
  return typeof window === 'undefined' ? null : tenantSubdomainFromHost(window.location.hostname)
}
