import { StatusBadge } from '@/shared/ui/status-badge'
import { Boxes, Package, ShoppingBag, Layers3 } from 'lucide-react'
import { BrandWordmark } from '@/shared/components/Brand'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { ProductImage } from '@/shared/components/ProductImage'
import { useI18n } from '@/shared/i18n'
import { showcaseData } from '../data/showcaseData'
import styles from './AuthShowcase.module.css'

export function AuthShowcase() {
  const { t } = useI18n()
  const { products, order, inventory } = showcaseData
  return <aside className={styles.showcase} aria-labelledby="auth-showcase-title">
    <div className={styles.ambient} aria-hidden="true" />
    <div className={styles.topline}><Layers3 size={16} aria-hidden="true" /><span>{t('auth.showcase.topline')}</span></div>
    <div className={styles.scene}>
      <div className={styles.orbit} aria-hidden="true" />
      <div className={styles.workspace}>
        <div className={styles.toolbar}><BrandWordmark /><span className={styles.sample}>{t('auth.showcase.demoPreview')}</span></div>
        <div className={styles.workspaceBody}>
          <p className={styles.workspaceLabel}>{t('auth.showcase.sampleWorkspace')}</p>
          <div className={styles.workspaceHeading}><h3>{t('auth.showcase.catalogHeading')}</h3><Package size={20} aria-hidden="true" /></div>
          <p className={styles.description}>{t('auth.showcase.catalogDescription')}</p>
          <div className={styles.channels}><span><MarketplaceLogo marketplace="shopee" size={16} decorative />Shopee</span><span><MarketplaceLogo marketplace="tiktok" size={16} decorative />TikTok Shop</span></div>
          <div className={styles.products}>
            {products.map(product => <div className={styles.product} key={product.sku}>
              <span className={styles.productIcon}><ProductImage type={product.type} /></span>
              <div><strong>{t(product.nameKey)}</strong><small>{product.sku} · {t(product.variantKey)}</small></div>
              <span className={styles.listings}>{t('auth.showcase.listingsCount', { count: product.channels.length })}</span>
            </div>)}
          </div>
          <p className={styles.sampleFoot}>{t('auth.showcase.sampleFoot')}</p>
        </div>
      </div>
      <div className={styles.orderCard}>
        <span className={styles.cardIcon}><ShoppingBag size={18} aria-hidden="true" /></span>
        <div><small>{t('auth.showcase.orderPreview')}</small><strong>{order.id}</strong><p>{t(order.nameKey)}</p></div>
        <StatusBadge status={order.status}>{t(order.statusKey)}</StatusBadge>
      </div>
      <div className={styles.inventoryCard}>
        <span className={styles.cardIcon}><Boxes size={18} aria-hidden="true" /></span>
        <div><small>{t('auth.showcase.inventoryPreview')}</small><strong>{t('auth.showcase.unitsAvailable', { count: inventory.quantity })}</strong><p>{t('auth.showcase.sampleStock', { sku: inventory.sku })}</p></div>
      </div>
    </div>
    <div className={styles.copy}>
      <p className={styles.eyebrow}>{t('auth.showcase.eyebrow')}</p>
      <h2 id="auth-showcase-title">{t('auth.showcase.titleLine1')}<br />{t('auth.showcase.titleLine2')}</h2>
      <p>{t('auth.showcase.copyLine1')}<br className={styles.desktopBreak} /> {t('auth.showcase.copyLine2')}</p>
    </div>
    <p className={styles.caption}>{t('auth.showcase.caption')}</p>
  </aside>
}
