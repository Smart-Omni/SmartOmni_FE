import { useEffect } from 'react'
import { Navigate, useLocation, useParams } from 'react-router-dom'
import { NotFoundPage } from '@/app/NotFoundPage'
import { currentShopSubdomain, storefrontUrl, tenantSubdomainFromHost } from '@/services/api/storefront'

function ExternalRedirect({ to }) {
  useEffect(() => { window.location.replace(to) }, [to])
  return null
}

export function LegacyStoreRedirect() {
  const { storeSlug, '*': rest = '' } = useParams()
  const { search, hash } = useLocation()
  const slug = tenantSubdomainFromHost(`${(storeSlug || '').trim().toLowerCase()}.localhost`)
  const subpath = `${rest ? `/${rest}` : '/'}${search}${hash}`
  if (!slug) return <NotFoundPage />
  if (currentShopSubdomain() === slug) return <Navigate to={subpath} replace />
  return <ExternalRedirect to={storefrontUrl(slug, subpath)} />
}
