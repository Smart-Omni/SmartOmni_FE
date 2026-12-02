import { useDealCountdown } from './useDealCountdown'
import { Link } from 'react-router-dom'
import { ChevronRight, Flame, Zap } from 'lucide-react'
import { useI18n } from '@/shared/i18n'
import { flashDeals, formatPrice, lowestPrice } from '../data/catalog'
import styles from './FlashDeals.module.css'

// Illustrative promotion fixtures; marketplace prices are not changed.
const promotionSamples = [
  { discount: 44, sold: 1200, progress: 79 },
  { discount: 50, sold: 856, progress: 62 },
  { discount: 40, sold: 2300, progress: 86 },
  { discount: 40, sold: 647, progress: 45 },
  { discount: 50, sold: 1500, progress: 71 },
  { discount: 50, sold: 980, progress: 56 },
]

export function FlashDeals({ base }) {
  const { t, locale } = useI18n()
  const { remaining, time } = useDealCountdown()
  return <section id="flash-deals" className={styles.section} aria-label={t('storefront.flashDeals.sectionAria')} aria-describedby="flash-demo-description">
    <p id="flash-demo-description" className="sr-only">{t('storefront.flashDeals.srDescription')}</p>
    <div className={styles.header}>
      <div className={styles.titleGroup}><h2>{t('storefront.flashDeals.titlePrefix')}<Zap size={23} fill="currentColor" aria-hidden="true" />{t('storefront.flashDeals.titleSuffix')}</h2><div className={styles.countdown}><span className={styles.endsIn}>{remaining ? t('storefront.flashDeals.endsIn') : t('storefront.flashDeals.dealsEnded')}</span><div className={styles.clock} role="timer" aria-label={t('storefront.flashDeals.timerAria')}>{time.map((value, index) => <span key={index}>{value}</span>)}</div></div></div>
      <Link className={styles.seeAll} to={`${base}/flash-sale`}>{t('storefront.flashDeals.seeAllDeals')}<ChevronRight size={15} aria-hidden="true" /></Link>
    </div>
    {remaining > 0 ? <div className={styles.grid}>{flashDeals.map((product, index) => {
      const promotion = promotionSamples[index]
      const price = lowestPrice(product)
      const original = Math.round(price / (1 - promotion.discount / 100) / 1000) * 1000
      return <Link className={styles.card} key={product.id} to={`${base}/products/${product.id}`} aria-label={t('storefront.flashDeals.viewDealAria', { name: product.name })}>
        <div className={styles.image}><img src={product.image} alt={product.name} loading="lazy" className={product.imageMode === 'contain' ? styles.contain : ''} /><span className={styles.discount}>−{promotion.discount}%</span></div>
        <div className={styles.price}><strong>{formatPrice(price)}</strong><del>{formatPrice(original)}</del></div>
        <div className={styles.progress} role="progressbar" aria-label={t('storefront.flashDeals.progressAria', { name: product.name })} aria-valuenow={promotion.progress} aria-valuemin={0} aria-valuemax={100}><span className={styles.fill} style={{ width: `${promotion.progress}%` }} /><span className={styles.sold}><Flame size={12} aria-hidden="true" />{promotion.progress > 75 ? t('storefront.flashDeals.sellingFast') : t('storefront.flashDeals.soldCount', { count: promotion.sold.toLocaleString(locale) })}</span></div>
      </Link>
    })}</div> : <div className={styles.expired}>{t('storefront.flashDeals.expiredText')}<a href="#just-for-you">{t('storefront.flashDeals.exploreCollection')}<ChevronRight size={14} aria-hidden="true" /></a></div>}
  </section>
}
