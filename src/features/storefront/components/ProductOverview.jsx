import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Check, ChevronLeft, ChevronRight, Expand, Share2, ShieldCheck, ShoppingBag, Truck, Undo2, X } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { useI18n } from '@/shared/i18n'
import { SaveProductButton } from './SaveProductButton'
import { ProductRatingSummary } from './ProductExtras'
import { formatPrice, lowestPrice } from '../data/catalog'
import { useStorefront } from './useStorefront'
import detail from '../pages/ProductDetail.module.css'
import styles from './ProductOverview.module.css'

const colourSwatches = { White: '#fafafa', Black: '#353535', Sand: '#c8b79a', Cloud: '#e4e6e7', Natural: '#ddd1b9', Olive: '#72765a' }

export function ProductOverview({ product, item, category, base, chooseSku, onMissingLink }) {
  const { t } = useI18n()
  const { settings, products } = useStorefront()
  const [expanded, setExpanded] = useState(false)
  const [copyStatus, setCopyStatus] = useState('')
  const prices = item.offers.filter(offer => offer.available).map(offer => offer.price)
  const lowest = prices.length ? Math.min(...prices) : null
  const selectedIndex = product.variants.indexOf(item)
  const imageStyle = variant => product.id === 'wireless-mouse' && variant.colour === 'Black' ? { filter: 'brightness(.25)' } : undefined
  async function shareProduct() {
    try {
      if (navigator.share) { await navigator.share({ title: product.name, url: window.location.href }); setCopyStatus('') }
      else { await navigator.clipboard.writeText(window.location.href); setCopyStatus(t('storefront.productOverview.linkCopied')) }
    } catch (error) { if (error.name !== 'AbortError') setCopyStatus(t('storefront.productOverview.unableToShare')) }
  }
  return <>
    <nav className={styles.breadcrumb} aria-label={t('storefront.productOverview.breadcrumbAria')}><Link to={base}>{t('storefront.productOverview.home')}</Link><ChevronRight size={12} aria-hidden="true" /><Link to={`${base}?category=${product.category}`}>{category.name}</Link><ChevronRight size={12} aria-hidden="true" /><span>{product.name}</span></nav>
    <section className={styles.overview} aria-label={t('storefront.productOverview.overviewAria')}>
      <div className={styles.gallery}>
        <div className={styles.stage}><img src={product.image} alt={`${product.name} — ${item.colour}`} style={imageStyle(item)} className={product.imageMode === 'contain' ? styles.contain : ''} /><button className={styles.expand} onClick={() => setExpanded(true)}><Expand size={13} aria-hidden="true" />{t('storefront.productOverview.expandOverview')}</button></div>
        <div className={styles.previewRow}>
          <Button variant="ghost" size="icon" aria-label={t('storefront.productOverview.previousColourAria')} disabled={product.variants.length < 2} onClick={() => chooseSku(product.variants[(selectedIndex - 1 + product.variants.length) % product.variants.length].sku)}><ChevronLeft size={18} /></Button>
          <div className={styles.thumbnails} aria-label={t('storefront.productOverview.colourPreviewsAria')}>{product.variants.map(variant => <button key={variant.sku} type="button" aria-label={t('storefront.productOverview.previewColourAria', { colour: variant.colour })} aria-pressed={item.sku === variant.sku} onClick={() => chooseSku(variant.sku)}><img src={product.image} style={imageStyle(variant)} alt="" /><span>{variant.colour}</span></button>)}</div>
          <Button variant="ghost" size="icon" aria-label={t('storefront.productOverview.nextColourAria')} disabled={product.variants.length < 2} onClick={() => chooseSku(product.variants[(selectedIndex + 1) % product.variants.length].sku)}><ChevronRight size={18} /></Button>
        </div>
        <div className={styles.galleryActions}><button onClick={shareProduct}><Share2 size={15} aria-hidden="true" />{t('storefront.productOverview.share')}</button><span className={styles.divider} aria-hidden="true">|</span><SaveProductButton product={product} label={t('storefront.productOverview.saveToFavourites')} savedLabel={t('storefront.productOverview.savedToFavourites')} /><span role="status">{copyStatus}</span></div>
      </div>
      <div className={styles.info}>
        <h1>{product.name}</h1>
        <ProductRatingSummary productId={product.id} className={styles.rating} />
        <div className={styles.pricePanel}><p>{lowest !== null ? <><span>{t('storefront.productOverview.from')}</span> <strong>{formatPrice(lowest)}</strong><small>{t('storefront.productOverview.compareOffers')}</small></> : <strong>{t('storefront.productOverview.currentlyUnavailable')}</strong>}</p><span>{t('storefront.productOverview.everydayValue')}</span></div>
        <p className={styles.intro}>{product.description}</p>
        <dl className={styles.delivery}><div><dt>{t('storefront.productOverview.shopOffers')}</dt><dd><a href="#product-offers"><ShoppingBag size={14} aria-hidden="true" />{t('storefront.productOverview.exploreOffers')}<ChevronRight size={12} aria-hidden="true" /></a></dd></div><div><dt>{t('storefront.productOverview.delivery')}</dt><dd><Truck size={16} aria-hidden="true" /><div>{t('storefront.productOverview.shipsFromMarketplace')}<small>{t('storefront.productOverview.deliveryNote')}</small></div></dd></div><div><dt>{t('storefront.productOverview.returns')}</dt><dd><Undo2 size={16} aria-hidden="true" /><div>{t('storefront.productOverview.reviewReturnPolicy')}<small>{t('storefront.productOverview.returnsNote')}</small></div></dd></div></dl>
        <div className={styles.options}><fieldset className={detail.colourPicker}><legend>{t('storefront.productOverview.colourLabel')}<strong>{item.colour}</strong></legend><div>{product.variants.map(variant => <button type="button" key={variant.sku} aria-label={variant.colour} title={variant.colour} aria-pressed={variant.sku === item.sku} onClick={() => chooseSku(variant.sku)}><span style={{ backgroundColor: colourSwatches[variant.colour] || '#ccc' }} aria-hidden="true" /></button>)}</div></fieldset><p className={styles.sku}>{t('storefront.productOverview.skuPrefix', { sku: item.sku })}</p></div>
        <section id="product-offers" className={styles.offers} aria-labelledby="where-to-buy"><h2 id="where-to-buy">{t('storefront.productOverview.chooseWhereToBuy')}</h2><div className={styles.offerGrid}>{item.offers.map(offer => {
          const marketplace = offer.channel === 'shopee' ? 'Shopee' : 'TikTok Shop'
          return <div className={styles.offer} key={offer.channel}><div className={styles.offerTitle}><span><MarketplaceLogo marketplace={offer.channel} size={21} decorative />{marketplace}</span><strong>{formatPrice(offer.price)}</strong></div><p>{offer.available ? <><Check size={11} aria-hidden="true" />{t('storefront.productOverview.inStock')}{offer.price === lowest && prices.length > 1 && <span>{t('storefront.productOverview.lowestPrice')}</span>}</> : t('storefront.productOverview.outOfStock')}</p>{offer.available ? <Button asChild={Boolean(offer.listingUrl)} variant="outline" className={styles.buy} onClick={offer.listingUrl ? undefined : () => onMissingLink(offer.channel)}>{offer.listingUrl ? <a href={offer.listingUrl} target="_blank" rel="noopener noreferrer">{t('storefront.productOverview.viewOnMarketplace', { marketplace })}<ArrowUpRight size={14} aria-hidden="true" /></a> : <>{t('storefront.productOverview.viewOnMarketplace', { marketplace })}<ArrowUpRight size={14} aria-hidden="true" /></>}</Button> : <Button className={styles.buy} disabled variant="outline">{t('storefront.productOverview.currentlyUnavailable')}</Button>}</div>
        })}</div></section>
        <div className={styles.confidence}><ShieldCheck size={21} aria-hidden="true" /><span>{t('storefront.productOverview.shopWithConfidence')}<small>{t('storefront.productOverview.compareBeforeBuy')}</small></span></div>
      </div>
    </section>
    <section className={styles.storePanel} aria-label={t('storefront.productOverview.aboutStorefrontAria')}><div className={styles.storeIdentity}><span className={styles.storeIcon}><ShoppingBag size={25} strokeWidth={1.4} aria-hidden="true" /></span><div><h2>{settings.profile.name}</h2><p>{settings.profile.description}</p><Link to={base}>{t('storefront.productOverview.viewShop')}<ArrowRight size={13} aria-hidden="true" /></Link></div></div><dl><div><dt>{t('storefront.productOverview.productsStat')}</dt><dd>{products.length}</dd></div><div><dt>{t('storefront.productOverview.marketplacesStat')}</dt><dd>Shopee / TikTok Shop</dd></div><div><dt>{t('storefront.productOverview.shoppingStat')}</dt><dd>{t('storefront.productOverview.onYourMarketplace')}</dd></div><div><dt>{t('storefront.productOverview.collectionStat')}</dt><dd>{t('storefront.productOverview.everydayEssentials')}</dd></div></dl></section>
    <Dialog open={expanded} onOpenChange={setExpanded}><DialogContent className={styles.lightbox} showCloseButton={false}><div className={styles.lightboxHeader}><DialogTitle>{product.name}</DialogTitle><DialogClose asChild><Button variant="ghost" size="icon" aria-label={t('storefront.productOverview.closeImageAria')}><X size={19} /></Button></DialogClose></div><DialogDescription className="sr-only">{t('storefront.productOverview.lightboxDesc', { colour: item.colour })}</DialogDescription><img src={product.image} alt={`${product.name} — ${item.colour}`} style={imageStyle(item)} /></DialogContent></Dialog>
  </>
}

export function ProductRecommendations({ title, items, base }) {
  const { t } = useI18n()
  return <section className={styles.recommendations} aria-label={title}><div className={styles.sectionHeading}><h2>{title}</h2><span>{t('storefront.productOverview.recommendationsSubtitle')}</span></div><div className={styles.productGrid}>{items.map(product => <article key={product.id}><div className={styles.cardImage}><Link to={`${base}/products/${product.id}`} aria-label={t('storefront.productOverview.viewProductAria', { name: product.name })}><img src={product.image} alt={product.name} loading="lazy" className={product.imageMode === 'contain' ? styles.contain : ''} /></Link><SaveProductButton product={product} compact /></div><div className={styles.cardCopy}><h3><Link to={`${base}/products/${product.id}`}>{product.name}</Link></h3><p><span>{t('storefront.productOverview.from')}</span> <strong>{formatPrice(lowestPrice(product))}</strong></p><small>{[...new Set(product.variants.flatMap(variant => variant.offers.filter(offer => offer.available).map(offer => offer.channel)))].map(channel => channel === 'shopee' ? 'Shopee' : 'TikTok Shop').join(' / ')}</small></div></article>)}</div></section>
}
