import { useCallback, useEffect } from 'react'
import { Link, useOutletContext, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, ImageOff } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { StatusBadge } from '@/shared/ui/status-badge'
import { useI18n } from '@/shared/i18n'
import { useApiResource } from '@/features/integration/useApiResource'
import { channelLabel, productPriceRange, storefrontApi, storefrontImageUrl, tenantWebsiteUrl } from '@/services/api/storefront'
import { formatPrice } from '../data/catalog'
import { useStorefrontChat } from '../components/storefrontChatContext'
import styles from './ApiCatalog.module.css'

/**
 * One product of the public catalog. The shopper picks an option, compares the marketplace offers and continues to
 * Shopee or TikTok Shop to buy; SmartOmni itself takes no order or payment.
 */
export default function ApiProductDetailPage() {
  const { t } = useI18n()
  const { base, storeSlug, storeName } = useOutletContext()
  const { productId } = useParams()
  const [params, setParams] = useSearchParams()
  const loader = useCallback(signal => storefrontApi.product(storeSlug, productId, signal), [storeSlug, productId])
  const resource = useApiResource(loader)
  const product = resource.data
  // Tell the chat widget which product is open (for its chip); only the id is ever sent to the backend.
  const { setProduct: setChatProduct } = useStorefrontChat()
  const chatProductId = product?.id
  const chatProductName = product?.name
  useEffect(() => {
    if (chatProductId == null) return undefined
    setChatProduct({ id: chatProductId, name: chatProductName })
    return () => setChatProduct(null)
  }, [chatProductId, chatProductName, setChatProduct])
  const back = <Link className={styles.back} to={base || '/'} aria-label={t('storefront.apiProductDetail.backToAll')} title={t('storefront.apiProductDetail.backToAll')}><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></Link>

  if (resource.loading) return <section className={styles.detail} aria-busy="true">{back}<p role="status">{t('storefront.apiProductDetail.loadingProduct')}</p></section>
  if (resource.error || !product) return <section className={styles.detail}>{back}
    <div className={styles.error} role="alert"><h1>{resource.errorStatus === 404 ? t('storefront.apiProductDetail.notFoundTitle') : t('storefront.apiProductDetail.loadErrorTitle')}</h1>
      <p>{resource.errorStatus === 404 ? t('storefront.apiProductDetail.notFoundDesc') : resource.error}</p>
      {resource.errorStatus !== 404 && <Button variant="outline" onClick={resource.reload}>{t('storefront.apiProductDetail.tryAgain')}</Button>}</div>
  </section>

  const selected = product.variants.find(variant => String(variant.id) === params.get('option')) || product.variants[0]
  const { min, soldOut } = productPriceRange({ variants: selected ? [selected] : [] })
  const image = storefrontImageUrl(product.imageUrl)
  const description = plainText(product.description)
  function choose(variant) {
    const next = new URLSearchParams(params)
    next.set('option', String(variant.id))
    setParams(next, { replace: true, preventScrollReset: true })
  }

  return <section className={styles.detail} aria-labelledby="product-heading">
    <div className={styles.detailLayout}>
      <div className={styles.media}>{image ? <img src={image} alt={product.name} /> : <span className={styles.placeholder}><ImageOff size={40} aria-hidden="true" /><span>{t('storefront.apiProductDetail.noImage')}</span></span>}</div>
      <div className={styles.info}>
        <header className={styles.productHeading}><div className={styles.productHeadingTop}><span>{storeName}</span>{back}</div><h1 id="product-heading">{product.name}</h1>
          {min != null && <p className={styles.detailPrice}><small>{t('storefront.apiCatalog.from')}</small>{formatPrice(min)}<StatusBadge tone={soldOut ? 'warning' : 'success'}>{t(soldOut ? 'storefront.apiProductDetail.soldOut' : 'storefront.apiProductDetail.inStock')}</StatusBadge></p>}
        </header>
        {product.variants.length > 1 && <fieldset className={styles.options}>
          <legend>{t('storefront.apiProductDetail.optionLegend')}</legend>
          <div>{product.variants.map(variant => <button type="button" key={variant.id} aria-pressed={variant.id === selected?.id}
            className={variant.id === selected.id ? styles.optionActive : styles.option} onClick={() => choose(variant)}>{variant.variantName}</button>)}</div>
        </fieldset>}
        {product.variants.length === 1 && selected.variantName !== 'Standard' && <p className={styles.single}>{t('storefront.apiProductDetail.singleOption', { name: selected.variantName })}</p>}
        <ul className={styles.offers} aria-label={t('storefront.apiProductDetail.whereToBuyAria', { variant: selected?.variantName || product.name })}>
          {(selected?.offers || []).map(offer => {
            const url = tenantWebsiteUrl(offer.url)
            const label = t('storefront.apiProductDetail.buyOn', { platform: channelLabel(offer.platform) })
            return <li key={offer.platform} className={styles.offer}>
              <div className={styles.offerChannel}><MarketplaceLogo marketplace={offer.platform === 'shopee' ? 'shopee' : 'tiktok'} size={24} decorative /><div><strong>{channelLabel(offer.platform)}</strong><span className={offer.available ? styles.inStock : styles.outOfStock}>{offer.available ? t('storefront.apiProductDetail.inStock') : t('storefront.apiProductDetail.soldOut')}</span></div></div>
              <span className={styles.offerPrice}>{formatPrice(Number(offer.price))}</span>
              {offer.available && url
                ? <Button asChild><a href={url} target="_blank" rel="noopener noreferrer">{label}<ArrowUpRight size={16} aria-hidden="true" /><span className="sr-only">{t('storefront.apiProductDetail.opensNewTab')}</span></a></Button>
                : <Button disabled>{offer.available ? t('storefront.apiProductDetail.linkUnavailable') : t('storefront.apiProductDetail.soldOut')}</Button>}
            </li>
          })}
        </ul>
        <p className={styles.hint}>{t('storefront.apiProductDetail.loyaltyHintBefore')}<Link to="/customer/loyalty">{t('storefront.apiProductDetail.loyaltyPointsLink')}</Link>{t('storefront.apiProductDetail.loyaltyHintAfter')}</p>
      </div>
      {description && <section className={styles.description}><h2>{t('storefront.apiProductDetail.descriptionHeading')}</h2><p>{description}</p></section>}
    </div>
  </section>
}

/** Marketplace descriptions arrive as HTML; only their text is shown (seller HTML is never injected into the page). */
function plainText(html) {
  if (!html) return ''
  const withBreaks = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
  const text = new DOMParser().parseFromString(withBreaks, 'text/html').body.textContent || ''
  return text.replace(/\n{3,}/g, '\n\n').trim()
}
