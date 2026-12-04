import { request } from './client'

export const storefrontApi = {
  publicProfile: (subdomain, signal, authenticated = false) => request(`/api/v1/tenants/public/by-subdomain/${encodeURIComponent(subdomain)}`, { signal, authenticated }),
  currentTenant: signal => request('/api/v1/tenants/me', { signal }),
  update: body => request('/api/v1/tenants/storefront', { method: 'PUT', body }),
  // Public catalog: always anonymous, so an expired shopper token can never block browsing.
  products: (subdomain, params, signal) => request(`/api/v1/products/public/by-subdomain/${encodeURIComponent(subdomain)}`, { signal, params, authenticated: false }),
  product: (subdomain, productId, signal) => request(`/api/v1/products/public/by-subdomain/${encodeURIComponent(subdomain)}/${encodeURIComponent(productId)}`, { signal, authenticated: false }),
  // Shop chatbot: anonymous; body is { message, productId?, variantId? } (ids only, the backend loads product facts).
  chat: (subdomain, body, signal) => request(`/api/v1/ai/public/storefront/${encodeURIComponent(subdomain)}/chat`, { method: 'POST', body, signal, authenticated: false }),
}

export const channelLabel = platform => platform === 'shopee' ? 'Shopee' : 'TikTok Shop'

/** Lowest price among offers a shopper can buy now (all offers when sold out), and the marketplaces it is on. */
export function productPriceRange(product) {
  const offers = product.variants.flatMap(variant => variant.offers)
  const buyable = offers.filter(offer => offer.available)
  const prices = (buyable.length ? buyable : offers).map(offer => Number(offer.price))
  return { min: prices.length ? Math.min(...prices) : null, soldOut: !buyable.length, channels: [...new Set(offers.map(offer => offer.platform))] }
}

export {
  validSubdomain,
  isHostedDomain,
  tenantSubdomainFromHost,
  linkedShopSubdomain,
  currentShopSubdomain,
  baseDomainFromHost,
  tenantDisplayHost,
  storefrontUrl,
  rootAppUrl,
} from './host'

export function tenantWebsiteUrl(value) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : undefined
  } catch { return undefined }
}

export function storefrontImageUrl(value) {
  if (!value) return undefined
  try {
    const url = new URL(value, window.location.origin)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined
  } catch { return undefined }
}
