import { useCallback, useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, ChevronRight, ImageOff, MapPin, Phone, Search } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { useI18n } from '@/shared/i18n'
import { useApiResource } from '@/features/integration/useApiResource'
import { channelLabel, productPriceRange, storefrontApi, storefrontImageUrl } from '@/services/api/storefront'
import { formatPrice } from '../data/catalog'
import grid from './CatalogPage.module.css'
import styles from './ApiCatalog.module.css'

const PAGE_SIZE = 20

/** Public catalog of one store (API mode): server-side search and paging, no demo fixtures. */
export default function ApiCatalogPage() {
  const [params] = useSearchParams()
  const query = (params.get('q') || '').trim()
  // A new search starts over: fresh input value and first page.
  return <Catalog key={query} query={query} />
}

function Catalog({ query }) {
  const { t } = useI18n()
  const { base, storeSlug, profile } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const [draft, setDraft] = useState(query)
  const [pages, setPages] = useState(1)

  const loader = useCallback(async signal => {
    const loaded = []
    let last = null
    for (let page = 0; page < pages; page++) {
      last = await storefrontApi.products(storeSlug, { page, size: PAGE_SIZE, ...(query ? { search: query } : {}) }, signal)
      loaded.push(...(last?.content || []))
      if (!last || last.last) break
    }
    return { products: loaded, total: last?.totalElements ?? loaded.length }
  }, [storeSlug, query, pages])
  const resource = useApiResource(loader)
  // Keep the products on screen while the next page loads.
  const [shown, setShown] = useState(null)
  if (resource.data && resource.data !== shown) setShown(resource.data)
  const data = resource.data || (resource.loading ? shown : null)

  function search(event) {
    event.preventDefault()
    const next = new URLSearchParams(params)
    if (draft.trim()) next.set('q', draft.trim()); else next.delete('q')
    setParams(next)
  }

  const phone = profile?.supportPhone?.replace(/[^\d+]/g, '')
  return <div className={styles.shopLayout}>
    <aside className={styles.sidebar} aria-label={t('storefront.apiStorefront.storeInfoAria')}>
      <section className={styles.browse}><h2>{t('storefront.layout.collectionHeading')}</h2><Link to={base || '/'} aria-current={!query ? 'page' : undefined}>{t('storefront.apiCatalog.allProducts')}<ArrowUpRight size={14} aria-hidden="true" /></Link>
      <form role="search" className={styles.search} onSubmit={search}>
        <label htmlFor="store-search" className="sr-only">{t('storefront.apiCatalog.searchStoreLabel')}</label>
        <input id="store-search" type="search" value={draft} onChange={event => setDraft(event.target.value)} placeholder={t('storefront.apiCatalog.searchStorePlaceholder')} maxLength={100} />
        <button type="submit" aria-label={t('storefront.apiCatalog.searchButtonAria')}><Search size={17} strokeWidth={1.5} aria-hidden="true" /></button>
      </form></section>
      {(profile?.address || profile?.supportPhone) && <section className={styles.storeContact}><h2>{t('storefront.apiStorefront.storeInfoAria')}</h2>{profile.address && <p><MapPin size={15} aria-hidden="true" /><span>{profile.address}</span></p>}{profile.supportPhone && <p><Phone size={15} aria-hidden="true" />{phone ? <a href={`tel:${phone}`}>{profile.supportPhone}</a> : <span>{profile.supportPhone}</span>}</p>}</section>}
      <section className={styles.shoppingNote}><h2>{t('storefront.layout.howToShopHeading')}</h2><p>{t('storefront.layout.howToShopLine3')}</p><Link to="/customer/loyalty">{t('storefront.apiStorefront.loyaltyPoints')}<ArrowUpRight size={14} aria-hidden="true" /></Link></section>
    </aside>
    <section className={styles.catalog} aria-labelledby="catalog-heading">
    <div className={styles.toolbar}>
      <h2 id="catalog-heading">{query ? t('storefront.apiCatalog.resultsFor', { query }) : t('storefront.apiCatalog.allProducts')}</h2>
      {data && <p className={styles.count} role="status">{data.total === 1 ? t('storefront.apiCatalog.productCountOne', { count: data.total }) : t('storefront.apiCatalog.productCountOther', { count: data.total })}</p>}
    </div>
    {resource.error && !resource.loading && <div className={styles.error} role="alert"><p>{resource.error}</p><Button variant="outline" onClick={resource.reload}>{t('storefront.apiCatalog.tryAgain')}</Button></div>}
    {!data && resource.loading && <p role="status" className={styles.count}>{t('storefront.apiCatalog.loadingProducts')}</p>}
    {data && <div className={styles.productGrid}>
      {data.products.map(product => {
        const { min, soldOut, channels } = productPriceRange(product)
        const image = storefrontImageUrl(product.imageUrl)
        const url = `${base}/products/${product.id}`
        return <article className={styles.productCard} key={product.id}>
          <Link className={styles.productImage} to={url} aria-label={t('storefront.apiCatalog.viewProductAria', { name: product.name })}>
            {image ? <img src={image} alt={product.name} loading="lazy" decoding="async" /> : <span className={styles.placeholder}><ImageOff size={28} aria-hidden="true" /><span>{t('storefront.apiCatalog.noImage')}</span></span>}
            {soldOut && <span className={styles.soldOut}>{t('storefront.apiCatalog.soldOut')}</span>}
          </Link>
          <div className={styles.productBody}>
            <h2><Link to={url}>{product.name}</Link></h2>
            {min != null && <p className={styles.productPrice}><span>{t('storefront.apiCatalog.from')}</span> {formatPrice(min)}</p>}
            <p className={grid.variants}>{product.variants.length === 1 ? t('storefront.apiCatalog.optionCountOne', { count: product.variants.length }) : t('storefront.apiCatalog.optionCountOther', { count: product.variants.length })}</p>
            <p className={styles.productChannels} aria-label={channels.map(channelLabel).join(' / ')}><span className="sr-only">{channels.map(channelLabel).join(' / ')}</span>{channels.map(channel => <MarketplaceLogo key={channel} marketplace={channel === 'shopee' ? 'shopee' : 'tiktok'} size={16} decorative />)}</p>
          </div>
        </article>
      })}
      {!data.products.length && <div className={grid.empty}><h2>{query ? t('storefront.apiCatalog.noMatchingProducts') : t('storefront.apiCatalog.noProductsOnSale')}</h2><p>{query ? t('storefront.apiCatalog.tryAnotherKeyword') : t('storefront.apiCatalog.checkBackSoon')}</p>{query && <Button variant="outline" onClick={() => setParams({})}>{t('storefront.apiCatalog.clearSearch')}</Button>}</div>}
    </div>}
    {data && data.products.length < data.total && <Button variant="outline" className={grid.discoverMore} disabled={resource.loading} onClick={() => setPages(value => value + 1)}>
      {resource.loading ? t('storefront.apiCatalog.loading') : t('storefront.apiCatalog.discoverMore')}<ChevronRight size={16} aria-hidden="true" />
    </Button>}
  </section></div>
}
