import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Clock3, MessageSquare, Star } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { useI18n } from '@/shared/i18n'
import { formatPrice, lowestPrice } from '../data/catalog'
import { useStorefront } from './useStorefront'
import detail from '../pages/ProductDetail.module.css'
import recentStyles from './RecentlyViewed.module.css'
import { useRecordProductView } from './useRecordProductView'

const storageEvent = 'smartomni-store-storage'
function subscribe(listener) {
  window.addEventListener('storage', listener)
  window.addEventListener(storageEvent, listener)
  return () => { window.removeEventListener('storage', listener); window.removeEventListener(storageEvent, listener) }
}
function useStoredList(key) {
  const getSnapshot = useCallback(() => { try { return localStorage.getItem(key) || '[]' } catch { return '[]' } }, [key])
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => '[]')
  const entries = useMemo(() => { try { const value = JSON.parse(snapshot); return Array.isArray(value) ? value : [] } catch { return [] } }, [snapshot])
  const save = useCallback(value => {
    try { localStorage.setItem(key, JSON.stringify(value)); window.dispatchEvent(new Event(storageEvent)); return true } catch { return false }
  }, [key])
  return [entries, save]
}

export function ProductReviews({ productId }) {
  const { t } = useI18n()
  const { store } = useStorefront()
  const [stored, save] = useStoredList(`smartomni:${store.slug}:reviews:${productId}`)
  const [status, setStatus] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const reviews = stored.filter(entry => entry && typeof entry.name === 'string' && typeof entry.text === 'string' && Number.isInteger(entry.rating) && entry.rating >= 1 && entry.rating <= 5).slice(0, 50)
  const average = reviews.length ? reviews.reduce((sum, entry) => sum + entry.rating, 0) / reviews.length : 0
  function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    const name = String(values.get('name') || '').trim()
    const text = String(values.get('review') || '').trim()
    if (name.length < 2 || text.length < 10) { setStatus(t('storefront.productExtras.reviewValidation')); return }
    if (save([{ name, text, rating: Number(values.get('rating')), createdAt: new Date().toISOString() }, ...reviews].slice(0, 50))) {
      form.reset()
      setStatus(t('storefront.productExtras.reviewSaved'))
    } else setStatus(t('storefront.productExtras.reviewSaveError'))
  }
  return <div className={detail.reviews}>
    <div className={detail.reviewSummary}><strong>{reviews.length ? average.toFixed(1) : '—'}<small> / 5</small></strong><div><div className={detail.stars} aria-label={reviews.length ? t('storefront.productExtras.starsAria', { rating: average.toFixed(1) }) : t('storefront.productExtras.noRatingsYet')}>{[1, 2, 3, 4, 5].map(value => <Star key={value} size={16} fill={value <= Math.round(average) ? 'currentColor' : 'none'} aria-hidden="true" />)}</div><p>{reviews.length === 1 ? t('storefront.productExtras.reviewCountOnDeviceOne', { count: reviews.length }) : t('storefront.productExtras.reviewCountOnDeviceOther', { count: reviews.length })}</p></div></div>
    <p className={detail.note}>{t('storefront.productExtras.demoReviewsNote')}</p>
    {reviews.length ? <div className={detail.reviewList}>{reviews.map((review, index) => <article key={`${review.createdAt}-${index}`}><header><strong>{review.name}</strong><span aria-label={t('storefront.productExtras.starsAria', { rating: review.rating })}>{review.rating} <Star size={12} fill="currentColor" aria-hidden="true" /></span></header><p>{review.text}</p></article>)}</div> : <div className={detail.reviewEmpty}><MessageSquare size={22} aria-hidden="true" /><div><h2>{t('storefront.productExtras.noReviewsTitle')}</h2><p>{t('storefront.productExtras.noReviewsDesc')}</p></div></div>}
    <Button type="button" variant="outline" className={detail.reviewToggle} aria-expanded={formOpen} aria-controls="product-review-form" onClick={() => setFormOpen(!formOpen)}>{formOpen ? t('storefront.productExtras.collapseReviewForm') : t('storefront.productExtras.writeReview')}</Button>
    {formOpen && <form id="product-review-form" className={detail.reviewForm} onSubmit={submit}>
      <h2>{t('storefront.productExtras.writeReview')}</h2>
      <fieldset><legend>{t('storefront.productExtras.yourRating')}</legend><div className={detail.ratingChoices}>{[1, 2, 3, 4, 5].map(value => <label key={value}><input type="radio" name="rating" value={value} required aria-label={value === 1 ? t('storefront.productExtras.starAriaOne', { value }) : t('storefront.productExtras.starAriaOther', { value })} /><span>{value} <Star size={13} aria-hidden="true" /></span></label>)}</div></fieldset>
      <label htmlFor="review-name">{t('storefront.productExtras.yourName')}</label><input id="review-name" name="name" required minLength={2} maxLength={60} autoComplete="name" placeholder={t('storefront.productExtras.namePlaceholder')} />
      <label htmlFor="review-text">{t('storefront.productExtras.yourReview')}</label><textarea id="review-text" name="review" required minLength={10} maxLength={2000} rows={4} placeholder={t('storefront.productExtras.reviewPlaceholder')} />
      <Button type="submit">{t('storefront.productExtras.post')}</Button><p role="status">{status}</p>
    </form>}
  </div>
}

export function ProductRatingSummary({ productId, className }) {
  const { t } = useI18n()
  const { store } = useStorefront()
  const [stored] = useStoredList(`smartomni:${store.slug}:reviews:${productId}`)
  const reviews = stored.filter(review => review && Number.isFinite(review.rating) && review.rating >= 1 && review.rating <= 5)
  const average = reviews.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : 0
  return <div className={className}><strong>{reviews.length ? average.toFixed(1) : '—'}</strong><span aria-label={reviews.length ? t('storefront.productExtras.starsAria', { rating: average.toFixed(1) }) : t('storefront.productExtras.noRatingsYet')}>{[1, 2, 3, 4, 5].map(value => <Star key={value} size={12} fill={value <= Math.round(average) ? 'currentColor' : 'none'} aria-hidden="true" />)}</span><a href="#product-information">{reviews.length === 1 ? t('storefront.productExtras.reviewCountOne', { count: reviews.length }) : t('storefront.productExtras.reviewCountOther', { count: reviews.length })}</a><small>{t('storefront.productExtras.onThisDevice')}</small></div>
}

export function RecentlyViewed({ productId, base, contained = false }) {
  const { t } = useI18n()
  const { store, products } = useStorefront()
  const [stored] = useStoredList(`smartomni:${store.slug}:recently-viewed`)
  const ids = useMemo(() => [...new Set(stored.filter(id => products.some(product => product.id === id)))].slice(0, 12), [stored, products])
  useRecordProductView(productId)
  const recent = ids.filter(id => id !== productId).slice(0, 10).map(id => products.find(product => product.id === id))
  return <section className={`${recentStyles.section} ${contained ? recentStyles.contained : ''}`} aria-labelledby="recently-viewed">
    <div className={recentStyles.heading}><h2 id="recently-viewed">{t('storefront.productExtras.recentlyViewed')}</h2><span><Clock3 size={14} aria-hidden="true" />{t('storefront.productExtras.onThisDevice')}</span></div>
    {recent.length ? <div className={recentStyles.grid}>{recent.map(product => <article className={recentStyles.card} key={product.id}>
      <Link to={`${base}/products/${product.id}`} className={recentStyles.image} aria-label={t('storefront.productExtras.viewProductAria', { name: product.name })}><img src={product.image} alt={product.name} loading="lazy" className={product.imageMode === 'contain' ? recentStyles.contain : ''} /></Link>
      <div className={recentStyles.copy}><h3><Link to={`${base}/products/${product.id}`}>{product.name}</Link></h3><p>{lowestPrice(product) !== null ? <><span>{t('storefront.productExtras.from')}</span> <strong>{formatPrice(lowestPrice(product))}</strong></> : t('storefront.productExtras.unavailable')}</p></div>
    </article>)}</div> : <div className={recentStyles.empty}>
      <div className={recentStyles.emptyIcon}><Clock3 size={26} strokeWidth={1.4} aria-hidden="true" /></div>
      <div className={recentStyles.emptyCopy}><h3>{t('storefront.productExtras.emptyRecentTitle')}</h3><p>{t('storefront.productExtras.emptyRecentDesc')}</p></div>
      <a className={recentStyles.explore} href={contained ? '#just-for-you' : base}>{t('storefront.productExtras.exploreCollection')}<ArrowRight size={16} aria-hidden="true" /></a>
    </div>}
  </section>
}
