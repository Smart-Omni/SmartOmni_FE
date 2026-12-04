// Host helpers kept free of API imports so the HTTP client can use them without an import cycle.

export function validSubdomain(value) { return /^[a-z0-9-]{3,30}$/.test(value) }

const configuredBaseDomains = (import.meta.env.VITE_BASE_DOMAIN || '')
  .split(',')
  .map(d => d.trim().toLowerCase())
  .filter(Boolean)

const hostedDomains = [...new Set([...configuredBaseDomains, 'smartomni.vn'])]
const allBaseDomains = [...new Set([...hostedDomains, 'smartomni.local', 'lvh.me', 'localhost'])]
  .sort((a, b) => b.length - a.length)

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

/** Active base domain for building apex or tenant subdomain URLs (e.g. `smartomni.ap.vn`, `lvh.me`, `localhost`). */
export function baseDomainFromHost(hostname) {
  const clean = (hostname || '').toLowerCase()
  const matched = allBaseDomains.find(domain => clean === domain || clean.endsWith(`.${domain}`))
  if (matched) return matched
  if (clean === '127.0.0.1' || clean === '::1' || clean === '[::1]') return 'localhost'
  return configuredBaseDomains[0] || 'smartomni.vn'
}

function normalizePath(path) {
  if (!path) return '/'
  return path.startsWith('/') ? path : `/${path}`
}

function activeLocation(loc) {
  return loc || (typeof window !== 'undefined' ? window.location : null)
}

/** Display hostname for a tenant storefront (e.g. `myshop.smartomni.ap.vn` or `myshop.localhost`). */
export function tenantDisplayHost(subdomain, loc) {
  const slug = (subdomain || '').trim().toLowerCase()
  const base = baseDomainFromHost(activeLocation(loc)?.hostname)
  return slug ? `${slug}.${base}` : base
}

/** Canonical full URL for a tenant storefront (e.g. `https://myshop.smartomni.ap.vn/products/1`). */
export function storefrontUrl(subdomain, path = '/', loc) {
  const slug = (subdomain || '').trim().toLowerCase()
  const location = activeLocation(loc)
  const protocol = location?.protocol || 'https:'
  const port = location?.port ? `:${location.port}` : ''
  const base = baseDomainFromHost(location?.hostname)
  return `${protocol}//${slug}.${base}${port}${normalizePath(path)}`
}

/** Canonical full URL for the apex SmartOmni platform (e.g. `https://smartomni.ap.vn/stores`). */
export function rootAppUrl(path = '/', loc) {
  const location = activeLocation(loc)
  const protocol = location?.protocol || 'https:'
  const port = location?.port ? `:${location.port}` : ''
  const base = baseDomainFromHost(location?.hostname)
  return `${protocol}//${base}${port}${normalizePath(path)}`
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
