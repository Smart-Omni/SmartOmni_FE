import { useCallback, useMemo, useState } from 'react'
import { Link, Outlet, useLocation, useParams } from 'react-router-dom'
import { Brand } from '@/shared/components/Brand'
import { Button } from '@/shared/ui/button'
import { t as translate, useI18n } from '@/shared/i18n'
import { useDemoSession } from '@/features/auth/hooks/useDemoSession'
import { currentShopSubdomain, rootAppUrl, storefrontApi, storefrontImageUrl, tenantDisplayHost, validSubdomain } from '@/services/api/storefront'
import { ApiError } from '@/services/api/client'
import { useApiResource } from '@/features/integration/useApiResource'
import { StorefrontHeader } from './StorefrontHeader'
import { StorefrontChatWidget } from './StorefrontChatWidget'
import { StorefrontChatContext } from './storefrontChatContext'
import shared from '../Storefront.module.css'
import styles from './ApiStorefront.module.css'

export default function ApiStorefront() {
  const { t } = useI18n()
  const hostSlug = currentShopSubdomain()
  const { storeSlug: paramSlug } = useParams()
  const storeSlug = hostSlug || paramSlug
  const onSubdomain = Boolean(hostSlug)
  const session = useDemoSession()
  const { pathname } = useLocation()
  const base = onSubdomain ? '' : `/store/${storeSlug}`
  const baseHref = base || '/'
  const storesHref = rootAppUrl('/stores')
  const canPreview = Boolean(session && session.tenantDomain === storeSlug)
  const loader = useCallback(async signal => {
    if (!validSubdomain(storeSlug)) throw new ApiError(translate('storefront.apiStorefront.invalidAddress'), 404)
    try {
      const profile = await storefrontApi.publicProfile(storeSlug, signal)
      return { profile, ownerPreview: false }
    } catch (error) {
      // Older gateways may require a tenant session even for this public route.
      if (error.status === 404 && canPreview) return { profile: await storefrontApi.publicProfile(storeSlug, signal, true), ownerPreview: true }
      throw error
    }
  }, [storeSlug, canPreview])
  const resource = useApiResource(loader)
  const [chatProduct, setChatProduct] = useState(null)
  const chatContext = useMemo(() => ({ product: chatProduct, setProduct: setChatProduct }), [chatProduct])
  const profile = resource.data?.profile
  const unavailable = !resource.loading && (resource.error || !profile || profile.status?.toUpperCase() !== 'ACTIVE')
  if (resource.loading || unavailable) return <div className={shared.store}><StorefrontHeader base={base} live /><main id="main-content" tabIndex={-1} className={shared.unavailable}>
    {resource.loading ? <><h1>{t('storefront.apiStorefront.loadingTitle')}</h1><p role="status">{t('storefront.apiStorefront.loadingDesc')}</p></> : <><h1>{t('storefront.apiStorefront.unavailableTitle')}</h1><p role="alert">{resource.errorStatus !== 404 && resource.error ? resource.error : t('storefront.apiStorefront.unavailableDefault')}</p><div className={styles.actions}><Button variant="outline" onClick={resource.reload}>{t('storefront.apiStorefront.tryAgain')}</Button><Button asChild variant="secondary">{onSubdomain ? <a href={storesHref}>{t('storefront.apiStorefront.findAnotherStore')}</a> : <Link to="/stores">{t('storefront.apiStorefront.findAnotherStore')}</Link>}</Button></div></>}
  </main></div>
  const color = /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(profile.primaryColor || '') ? profile.primaryColor : undefined
  const banner = storefrontImageUrl(profile.bannerUrl)
  const logo = storefrontImageUrl(profile.logoUrl)
  const path = pathname.replace(/\/$/, '')
  const home = path === base
  // Catalog and product detail read the public catalog API; flash sales and the assistant have no API yet.
  const supportedPage = home || new RegExp(`^${base}/products/[^/]+$`).test(path)
  const phone = profile.supportPhone?.replace(/[^\d+]/g, '')
  const storeName = profile.storeName || profile.subdomain
  return <StorefrontChatContext.Provider value={chatContext}><div className={shared.store}><StorefrontHeader base={base} live storeSlug={storeSlug} />
    <main id="main-content" tabIndex={-1} className={`${shared.main} ${styles.page} ${home ? styles.shopPage : ''}`}>
      {resource.data.ownerPreview && <p className={styles.notice} role="status">{t('storefront.apiStorefront.ownerPreviewNotice')}</p>}
      {home && <section className={styles.hero} style={{ '--shop-accent': color }} aria-label={t('storefront.apiStorefront.storeInfoAria')}>
        <div className={styles.identity}>
          {logo && <img className={styles.logo} src={logo} alt={t('storefront.apiStorefront.logoAlt', { storeName })} />}
          <span className={styles.domain}>{tenantDisplayHost(profile.subdomain)}</span><h1>{storeName}</h1>
          <a href="#catalog-heading" className={styles.collectionLink}>{t('storefront.layout.exploreCollection')}<span aria-hidden="true">↗</span></a>
        </div>
        {banner && <img className={styles.banner} src={banner} alt={t('storefront.apiStorefront.bannerAlt', { storeName })} />}
      </section>}
      {supportedPage
        ? <Outlet context={{ base, storeSlug, storeName, profile }} />
        : <section className={styles.empty} aria-labelledby="catalog-heading"><h2 id="catalog-heading">{t('storefront.apiStorefront.pageUnavailableTitle')}</h2><p>{t('storefront.apiStorefront.pageUnavailableDesc')}</p><Button asChild variant="outline"><Link to={baseHref}>{t('storefront.apiStorefront.backToStorefront')}</Link></Button></section>}
      {home && canPreview && session.role === 'TENANT_OWNER' && <div className={styles.actions}><Button asChild variant="outline"><Link to="/merchant/settings/profile">{t('storefront.apiStorefront.editStoreInfo')}</Link></Button></div>}
    </main><footer className={styles.footer}><div className={styles.footerInner}><div><strong>{storeName}</strong>{!home && profile.address && <p className={styles.address}>{profile.address}</p>}{!home && profile.supportPhone && <p>{phone ? <a href={`tel:${phone}`}>{profile.supportPhone}</a> : profile.supportPhone}</p>}</div><nav aria-label={t('storefront.header.stores')}><Link to={baseHref}>{t('storefront.apiCatalog.allProducts')}</Link><Link to="/customer/loyalty">{t('storefront.apiStorefront.loyaltyPoints')}</Link>{onSubdomain ? <a href={storesHref}>{t('storefront.apiStorefront.findAnotherStore')}</a> : <Link to="/stores">{t('storefront.apiStorefront.findAnotherStore')}</Link>}</nav><span className={styles.powered}>{t('storefront.layout.poweredBy')}<Brand /></span></div></footer>
    <StorefrontChatWidget storeSlug={storeSlug} storeName={storeName} accentColor={color} base={base} />
  </div></StorefrontChatContext.Provider>
}
