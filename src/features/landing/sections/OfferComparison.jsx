import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Check, MousePointer2 } from 'lucide-react'
import { BrandWordmark } from '@/shared/components/Brand'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { useI18n } from '@/shared/i18n'
import { SectionHeading } from '../components/SectionHeading'
import styles from './OfferComparison.module.css'

const colors = [
  { key: 'gold', swatch: '#c7b083', sku: 'WT-GLD', filter: 'none' },
  { key: 'silver', swatch: '#d7d7d5', sku: 'WT-SLV', filter: 'grayscale(1)' },
  { key: 'black', swatch: '#343434', sku: 'WT-BLK', filter: 'grayscale(1) contrast(1.25)' },
]

export function OfferComparison() {
  const { t } = useI18n()
  const [selectedColor, setSelectedColor] = useState(colors[0])
  const selectedColorName = t(`landing.offerComparison.colors.${selectedColor.key}`)
  return <section className={styles.section} id="offer-comparison" aria-labelledby="offer-title">
    <div className={styles.inner}>
      <div className={styles.copy} data-reveal="right" style={{ '--reveal-delay': '90ms' }}>
        <SectionHeading
          id="offer-title"
          align="left"
          reveal={false}
          eyebrow={t('landing.offerComparison.eyebrow')}
          title={t('landing.offerComparison.title')}
          description={t('landing.offerComparison.description')}
        />
        <p className={styles.note}>{t('landing.offerComparison.note')}</p>
        <Link to="/store/everyday-studio" className={styles.storeLink}>{t('landing.offerComparison.storeLink')} <ArrowUpRight size={16} aria-hidden="true" /></Link>
      </div>
      <div className={styles.preview} data-reveal="left" aria-label={t('landing.offerComparison.previewAria', { color: selectedColorName, sku: selectedColor.sku })}>
        <div className={styles.previewHeader}><BrandWordmark /><span>{t('landing.offerComparison.collectionLabel')}</span><MousePointer2 size={14} aria-hidden="true" /></div>
        <div className={styles.productStage}>
          <div className={styles.productInfo}>
            <p className={styles.eyebrow}>{t('landing.offerComparison.productEyebrow')}</p>
            <h3>{t('landing.offerComparison.productLine1')}<br />{t('landing.offerComparison.productLine2')}</h3>
            <p className={styles.productDescription}>{t('landing.offerComparison.productDescLine1')}<br />{t('landing.offerComparison.productDescLine2')}</p>
            <small>SKU {selectedColor.sku}</small>
          </div>
          <img className={styles.productImage} src="/images/product/astronomy-watch.png" alt={t('landing.offerComparison.productImageAlt', { color: selectedColorName })} style={{ filter: selectedColor.filter }} />
          <div className={styles.options}>
            <fieldset className={styles.colors}>
              <legend>{t('landing.offerComparison.colourLabel')} <strong>{selectedColorName}</strong></legend>
              <div className={styles.swatches}>
                {colors.map(color => {
                  const label = t(`landing.offerComparison.colors.${color.key}`)
                  return <label className={styles.swatch} key={color.key} style={{ '--swatch-color': color.swatch }}>
                    <input type="radio" name="watch-colour" value={color.key} checked={selectedColor.key === color.key} onChange={() => setSelectedColor(color)} aria-label={label} />
                    <span aria-hidden="true" />
                  </label>
                })}
              </div>
            </fieldset>
            <div className={styles.details}><span>{t('landing.offerComparison.detailMaterial')}</span><span>{t('landing.offerComparison.detailComfort')}</span><span><Check size={11} aria-hidden="true" /> {t('landing.offerComparison.detailChannels')}</span></div>
          </div>
        </div>
        <div className={styles.offers}>
          <a className={styles.offer} href="https://shopee.vn/" target="_blank" rel="noreferrer" aria-label={t('landing.offerComparison.visitShopeeAria')}>
            <span className={styles.marketplace}><MarketplaceLogo marketplace="shopee" decorative />Shopee<ArrowUpRight size={13} aria-hidden="true" /></span>
            <strong>₫490,000</strong><small>{t('landing.offerComparison.available')}</small>
          </a>
          <a className={styles.offer} href="https://www.tiktok.com/shop" target="_blank" rel="noreferrer" aria-label={t('landing.offerComparison.visitTiktokAria')}>
            <span className={styles.marketplace}><MarketplaceLogo marketplace="tiktok" decorative />TikTok Shop<ArrowUpRight size={13} aria-hidden="true" /></span>
            <strong>₫450,000</strong><small>{t('landing.offerComparison.available')} <span className={styles.lowest}>{t('landing.offerComparison.lowestPrice')}</span></small>
          </a>
        </div>
        <p className={styles.disclaimer}>{t('landing.offerComparison.disclaimer')}</p>
      </div>
    </div>
  </section>
}
