import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronRight, Heart, Home, Search, Sparkles, Store, UserRound } from 'lucide-react'
import { BrandWordmark } from '@/shared/components/Brand'
import { useI18n } from '@/shared/i18n'
import { LanguageSelector } from '@/shared/i18n/LanguageSelector'
import { useSavedProducts } from './useSavedProducts'
import { useDemoSession } from '@/features/auth/hooks/useDemoSession'
import { signOutDemo } from '@/features/auth/lib/demoSession'
import { currentShopSubdomain, rootAppUrl } from '@/services/api/storefront'
import styles from './StorefrontHeader.module.css'
import { useStorefront } from './useStorefront'

export function StorefrontHeader({ base, directory = false, live = false, storeSlug }) {
  const { t } = useI18n()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { savedIds } = useSavedProducts()
  const session = useDemoSession()
  const storefront = useStorefront()
  const onSubdomain = live && Boolean(currentShopSubdomain())
  const homePath = base || '/'
  const apexHomeUrl = rootAppUrl('/')
  const apexStoresUrl = rootAppUrl('/stores')
  const signInTo = onSubdomain ? '/auth/login?account=customer' : storeSlug ? `/auth/login?account=customer&subdomain=${encodeURIComponent(storeSlug)}` : '/auth/login'
  const signUpTo = onSubdomain ? '/auth/register/customer' : storeSlug ? `/auth/register/customer?subdomain=${encodeURIComponent(storeSlug)}` : null
  const storeSearches = storefront && storefront.store.slug !== 'everyday-studio'
    ? storefront.products.slice(0, 4).map(product => [product.name, `?q=${encodeURIComponent(product.name)}`])
    : [
      [t('storefront.header.storeSuggestions.headphones'), '?q=headphones'],
      [t('storefront.header.storeSuggestions.workspaceEssentials'), '?category=workspace'],
      [t('storefront.header.storeSuggestions.homeLiving'), '?category=home'],
      [t('storefront.header.storeSuggestions.sneakers'), '?q=sneakers'],
      [t('storefront.header.storeSuggestions.everydayFinds'), '?category=everyday'],
      [t('storefront.header.storeSuggestions.under500k'), '?max=500000'],
    ]
  const directorySearches = [
    [t('storefront.header.directorySuggestions.everydayEssentials'), '?category=Everyday+essentials'],
    [t('storefront.header.directorySuggestions.homeLiving'), '?category=Home+%26+living'],
    [t('storefront.header.directorySuggestions.styleAccessories'), '?category=Style+%26+accessories'],
    [t('storefront.header.directorySuggestions.workspace'), '?category=Workspace'],
  ]
  function search(event) {
    event.preventDefault()
    const query = new FormData(event.currentTarget).get('q').trim()
    navigate(query ? `${base}?q=${encodeURIComponent(query)}` : base)
  }
  return <><header className={`${styles.header} ${live ? styles.liveHeader : ''}`}>
    <div className={styles.inner}>
      <div className={styles.utility}>
        <nav className={styles.accountBar} aria-label={t('storefront.header.accountBarAria')}>
        {live ? session ? <Link to={session.role === 'SUPER_ADMIN' ? '/admin/tenants' : session.role === 'CUSTOMER' ? '/customer/profile' : '/merchant/shops'}>{t('storefront.header.myWorkspace')}</Link> : <><Link to={signInTo}>{t('storefront.header.signIn')}</Link>{signUpTo && <Link to={signUpTo}>{t('storefront.header.signUp')}</Link>}</> : session?.role === 'CUSTOMER' ? <><Link to="/customer"><UserRound size={15} aria-hidden="true" /><span>{session.name}</span></Link><Link to="/customer">{t('storefront.header.myMembership')}</Link><button type="button" onClick={signOutDemo}>{t('storefront.header.signOut')}</button></> : session ? <Link to={session.role === 'SUPER_ADMIN' ? '/admin' : '/merchant/dashboard'}>{t('storefront.header.myWorkspace')}</Link> : <><Link to="/auth/login?account=customer">{t('storefront.header.signIn')}</Link><Link to="/auth/register/customer">{t('storefront.header.signUp')}</Link></>}
        </nav>
      </div>
      <div className={styles.mainRow}>
        <Link to={homePath} className={styles.brand} aria-label={t('storefront.header.brandAria')}><BrandWordmark /><small>{t('storefront.header.storefrontBadge')}</small></Link>
        {live && <nav className={styles.liveNavigation} aria-label={t('storefront.header.storefront')}><Link to={homePath}>{t(directory ? 'storefront.header.exploreStores' : 'storefront.apiCatalog.allProducts')}</Link>{!directory && <Link to="/customer/loyalty">{t('storefront.apiStorefront.loyaltyPoints')}</Link>}</nav>}
        {!live && <div className={styles.searchWrap}>
          <form role="search" aria-label={directory ? t('storefront.header.findStoreAria') : t('storefront.header.searchStoreAria')} className={styles.search} onSubmit={search}>
            <input key={params.get('q') || ''} type="search" name="q" aria-label={directory ? t('storefront.header.searchStoresAria') : t('storefront.header.searchProductsAria')} defaultValue={params.get('q') || ''} placeholder={directory ? t('storefront.header.directoryPlaceholder') : t('storefront.header.storePlaceholder')} autoComplete="off" />
            <button type="submit" aria-label={t('storefront.header.searchButtonAria')}><Search size={21} strokeWidth={1.7} aria-hidden="true" /></button>
          </form>
          <nav className={styles.suggestions} aria-label={t('storefront.header.popularSearchesAria')}>{(directory ? directorySearches : storeSearches).map(([label, query]) => <Link key={query} to={`${base}${query}`}>{label}</Link>)}</nav>
        </div>}
        {live ? <div className={styles.liveTools}><LanguageSelector />{onSubdomain ? <a href={apexStoresUrl} className={styles.saved} aria-label={t('storefront.header.findStoreAria')}><Store size={20} strokeWidth={1.5} aria-hidden="true" /></a> : <Link to="/stores" className={styles.saved} aria-label={t('storefront.header.findStoreAria')}><Store size={20} strokeWidth={1.5} aria-hidden="true" /></Link>}</div> : directory ? <a href="#stores" className={styles.saved} aria-label={t('storefront.header.browseStoresAria')}><Store size={22} strokeWidth={1.5} aria-hidden="true" /></a> : <Link to={`${base}?saved=1`} className={styles.saved} aria-label={t('storefront.header.savedProductsAria', { count: savedIds.length })}><Heart size={22} strokeWidth={1.5} aria-hidden="true" />{savedIds.length > 0 && <span>{savedIds.length}</span>}</Link>}
      </div>
    </div>
  </header>
    <nav className={styles.breadcrumb} aria-label={t('storefront.header.breadcrumbAria')}>{onSubdomain ? <a href={apexHomeUrl} className={styles.home}><Home size={14} aria-hidden="true" />{t('storefront.header.home')}</a> : <Link to="/" className={styles.home}><Home size={14} aria-hidden="true" />{t('storefront.header.home')}</Link>}<ChevronRight size={12} aria-hidden="true" />{directory ? <span aria-current="page">{t('storefront.header.exploreStores')}</span> : <>{onSubdomain ? <a href={apexStoresUrl}>{t('storefront.header.stores')}</a> : <Link to="/stores">{t('storefront.header.stores')}</Link>}<ChevronRight size={12} aria-hidden="true" /><span aria-current="page">{t('storefront.header.storefront')}</span>{!live && <Link to={`${base}/assistant`} className={styles.assistantLink}><Sparkles size={14} aria-hidden="true" />{t('storefront.header.askAssistant')}</Link>}</>}</nav>
  </>
}
