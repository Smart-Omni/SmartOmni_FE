import { LayoutDashboard, Package, Boxes } from 'lucide-react'
import { BrandWordmark } from '@/shared/components/Brand'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { ProductImage } from '@/shared/components/ProductImage'
import { useI18n } from '@/shared/i18n'
import { cn } from '@/shared/lib/utils'
import { landingPreviewFixture as landingPreview } from '../data/previewData'
import styles from './DashboardPreview.module.css'

const { inventory, orders, products } = landingPreview
const menu = [
  { id: 'products', labelKey: 'landing.preview.tabs.products', icon: Package },
  { id: 'orders', labelKey: 'landing.preview.tabs.orders', icon: LayoutDashboard },
  { id: 'inventory', labelKey: 'landing.preview.tabs.inventory', icon: Boxes },
]

function ProductThumb({ type }) {
  return <span className={styles.thumb}><ProductImage type={type} /></span>
}

function Channel({ channel, short = false }) {
  const isShopee = channel === 'shopee'
  return <span className={styles.channel}>
    <MarketplaceLogo marketplace={channel} size={19} decorative={!short} />
    {!short && <span>{isShopee ? 'Shopee' : 'TikTok Shop'}</span>}
  </span>
}

function ProductRows({ t }) {
  return <div className={styles.rows}>
    <div className={styles.columns}>
      <span>{t('landing.preview.columns.productSku')}</span>
      <span>{t('landing.preview.columns.channelListings')}</span>
      <span>{t('landing.preview.columns.mapping')}</span>
    </div>
    {products.map(product => <div className={styles.row} key={product.sku}>
      <div className={styles.productCell}><ProductThumb type={product.type} /><div><strong>{t(product.nameKey)}</strong><small>{t(product.variantKey)} · {product.sku}</small></div></div>
      <div className={styles.channelCell}>{product.channels.map(channel => <Channel key={channel} channel={channel} short />)}</div>
      <span className={cn(styles.status, product.mapping === 'Mapped' ? styles.ready : styles.review)}><i />{t(product.mappingKey)}</span>
    </div>)}
  </div>
}

function OrderRows({ t }) {
  return <div className={styles.rows}>
    <div className={styles.columns}>
      <span>{t('landing.preview.columns.orderProduct')}</span>
      <span>{t('landing.preview.columns.marketplace')}</span>
      <span>{t('landing.preview.columns.status')}</span>
    </div>
    {orders.map(order => <div className={styles.row} key={order.id}>
      <div className={styles.productCell}><ProductThumb type={order.type} /><div><strong>{order.id}</strong><small>{t(order.nameKey)}</small></div></div>
      <div className={styles.channelCell}><Channel channel={order.channel} /></div>
      <span className={cn(styles.status, order.status === 'Completed' ? styles.ready : styles.neutral)}><i />{t(order.statusKey)}</span>
    </div>)}
  </div>
}

function InventoryRows({ t }) {
  return <div className={styles.rows}>
    <div className={styles.columns}>
      <span>{t('landing.preview.columns.productSku')}</span>
      <span>{t('landing.preview.columns.available')}</span>
      <span>{t('landing.preview.columns.syncStatus')}</span>
    </div>
    {inventory.map(item => <div className={styles.row} key={item.sku}>
      <div className={styles.productCell}><ProductThumb type={item.type} /><div><strong>{t(item.nameKey)}</strong><small>{item.sku}</small></div></div>
      <strong className={styles.quantity}>{item.quantity}</strong>
      <span className={cn(styles.status, item.sync === 'Synced' ? styles.ready : styles.review)}><i />{t(item.syncKey)}</span>
    </div>)}
  </div>
}

export function DashboardPreview({ mode = 'products', className }) {
  const { t } = useI18n()
  const title = t(`landing.preview.tabs.${mode}`)
  return <div className={cn(styles.dashboard, className)} aria-label={t('landing.preview.ariaLabel', { title })}>
    <div className={styles.sidebar}>
      <div className={styles.sidebarBrand}><BrandWordmark /></div>
      <p className={styles.sidebarLabel}>{t('landing.preview.workspaceLabel')}</p>
      <div className={styles.sidebarMenu} aria-hidden="true">
        {menu.map(({ id, labelKey, icon: Icon }) => <span key={id} className={cn(styles.sidebarItem, mode === id && styles.sidebarActive)}><Icon size={15} strokeWidth={1.8} />{t(labelKey)}</span>)}
      </div>
      <div className={styles.sidebarBottom}><span className={styles.avatar}>S</span><span>{t('landing.preview.sampleWorkspace')}<small>{t('landing.preview.demoPreview')}</small></span></div>
    </div>
    <div className={styles.main}>
      <div className={styles.toolbar}><span>{t('landing.preview.sampleWorkspace')} <span className={styles.crumb}>/ {title}</span></span><span className={styles.demoBadge}>{t('landing.preview.demoBadge')}</span></div>
      <div className={styles.content}>
        <div className={styles.titleRow}><div><h3>{title}</h3><p>{t(`landing.preview.subtitles.${mode}`)}</p></div><span className={styles.count}>{t(`landing.preview.counts.${mode}`)}</span></div>
        <div className={styles.table}>{mode === 'products' ? <ProductRows t={t} /> : mode === 'orders' ? <OrderRows t={t} /> : <InventoryRows t={t} />}</div>
        <div className={styles.tableFoot}>{t('landing.preview.tableFoot')}</div>
      </div>
    </div>
  </div>
}
