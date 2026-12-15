import { StatusBadge } from '@/shared/ui/status-badge'
import { ChartNoAxesCombined, ChevronDown, CircleUserRound, CreditCard, HeartHandshake, Package, Search, Store, Boxes, Zap } from 'lucide-react'
import { BrandWordmark } from '@/shared/components/Brand'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { ProductImage } from '@/shared/components/ProductImage'
import { useI18n } from '@/shared/i18n'
import { cn } from '@/shared/lib/utils'
import { landingPreviewFixture as landingPreview } from '../data/previewData'
import styles from './DashboardPreview.module.css'

const { inventory, orders, products } = landingPreview
const menu = [
  { id: 'channels', labelKey: 'portal.nav.groups.channels', icon: Store },
  { id: 'products', labelKey: 'portal.nav.groups.catalogStock', icon: Boxes },
  { id: 'orders', labelKey: 'portal.nav.groups.orders', icon: Package },
  { id: 'finance', labelKey: 'portal.nav.groups.finance', icon: CreditCard },
  { id: 'loyalty', labelKey: 'portal.nav.groups.loyalty', icon: HeartHandshake },
  { id: 'analytics', labelKey: 'portal.nav.groups.analytics', icon: ChartNoAxesCombined },
  { id: 'settings', labelKey: 'portal.nav.groups.settings', icon: CircleUserRound },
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
  const selected = products[0]
  return <div className={styles.catalog}>
    <div className={styles.catalogToolbar}>
      <span className={styles.searchField}><Search size={13} />{t('catalog.products.filters.searchPlaceholder')}</span>
      <span className={styles.filterPill}>{t('catalog.products.filters.stockAll')}<ChevronDown size={12} /></span>
      <span className={styles.filterPill}>{t('catalog.products.filters.all', { count: products.length })}<ChevronDown size={12} /></span>
    </div>
    <div className={styles.catalogSplit}>
      <div className={styles.catalogList}>
        {products.map((product, index) => <div className={cn(styles.catalogItem, index === 0 && styles.catalogSelected)} key={product.sku}>
          <ProductThumb type={product.type} />
          <span><strong>{t(product.nameKey)}</strong><small>{t(product.variantKey)} · {product.sku}</small></span>
        </div>)}
      </div>
      <div className={styles.catalogDetail}>
        <div className={styles.detailHeader}><strong>{t(selected.nameKey)}</strong><small>{t(selected.variantKey)} · {selected.sku}</small></div>
        <div className={styles.skuTable}>
          <div className={styles.skuColumns}>
            <span>{t('catalog.products.table.colProductSku')}</span>
            <span>{t('catalog.products.table.colAvailableStock')}</span>
            <span>{t('catalog.products.layout.costPrice')}</span>
            <span><Channel channel="shopee" short /> Shopee</span>
            <span><Channel channel="tiktok" short /> TikTok Shop</span>
          </div>
          <div className={styles.skuRow}>
            <span><strong>{selected.sku}</strong><small>{t(selected.variantKey)}</small></span>
            <strong>{inventory[0].quantity}</strong>
            <span>{t('catalog.products.table.costPriceUnset')}</span>
            <StatusBadge className={styles.status} status="Mapped">{t('catalog.products.table.skuLinked')}</StatusBadge>
            <StatusBadge className={styles.status} status="Mapped">{t('catalog.products.table.skuLinked')}</StatusBadge>
          </div>
        </div>
      </div>
    </div>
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
      <StatusBadge className={styles.status} status={order.status}>{t(order.statusKey)}</StatusBadge>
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
      <StatusBadge className={styles.status} status={item.sync}>{t(item.syncKey)}</StatusBadge>
    </div>)}
  </div>
}

export function DashboardPreview({ mode = 'products', className }) {
  const { t } = useI18n()
  const title = t(`landing.preview.tabs.${mode}`)
  return <div className={cn(styles.dashboard, className)} aria-label={t('landing.preview.ariaLabel', { title })}>
    <div className={styles.sidebar}>
      <div className={styles.sidebarBrand}><BrandWordmark /></div>
      <div className={styles.sidebarMenu} aria-hidden="true">
        {menu.map(({ id, labelKey, icon: Icon }) => <span key={id} className={cn(styles.sidebarItem, (mode === id || mode === 'inventory' && id === 'products') && styles.sidebarActive)}><Icon size={15} strokeWidth={1.8} />{t(labelKey)}</span>)}
      </div>
      <div className={styles.sidebarBottom}><span className={styles.avatar}>S</span><span>{t('landing.preview.sampleWorkspace')}<small>{t('landing.preview.demoPreview')}</small></span></div>
    </div>
    <div className={styles.main}>
      <div className={styles.toolbar}><span>{t('portal.shell.workspace')} <span className={styles.crumb}>/ {title}</span></span><span className={styles.demoBadge}>{t('landing.preview.demoBadge')}</span></div>
      <div className={styles.content}>
        <div className={styles.titleRow}><div><h3>{mode === 'products' ? t('catalog.products.title') : title}</h3>{mode !== 'products' && <p>{t(`landing.preview.subtitles.${mode}`)}</p>}</div>{mode === 'products' ? <div className={styles.headerActions}><span><Zap size={12} />{t('catalog.products.actions.reconciliationWizard')}</span><span>{t('catalog.products.actions.syncProducts')}<ChevronDown size={12} /></span></div> : <span className={styles.count}>{t(`landing.preview.counts.${mode}`)}</span>}</div>
        <div className={styles.table}>{mode === 'products' ? <ProductRows t={t} /> : mode === 'orders' ? <OrderRows t={t} /> : <InventoryRows t={t} />}</div>
        <div className={styles.tableFoot}>{t('landing.preview.tableFoot')}</div>
      </div>
    </div>
  </div>
}
