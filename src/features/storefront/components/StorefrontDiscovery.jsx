import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ChevronLeft, ChevronRight, Zap, Truck, ShoppingBag, Ticket, TrendingUp, Sparkles, CalendarDays, Grid2X2, Shirt, Smartphone, House, Headphones, Briefcase, Footprints, Watch, Dumbbell, Heart, Blocks, Apple, BookOpen, Cat, Car, Gem, Plane, Gamepad2, Ellipsis, Flower2, ShieldCheck, ArrowUpRight } from 'lucide-react'
import { useI18n } from '@/shared/i18n'
import { discoveryCategories, products } from '../data/catalog'
import styles from './StorefrontDiscovery.module.css'
import { FlashDeals } from './FlashDeals'

const categoryIcons = [Shirt, Shirt, Flower2, Smartphone, House, Headphones, Briefcase, Footprints, Watch, Dumbbell, Heart, Blocks, Apple, BookOpen, Cat, Car, Gem, Plane, Gamepad2, Ellipsis]
const shortcutDefs = [
  ['storefront.discovery.shortcuts.flashDeals', Zap, '/flash-sale'],
  ['storefront.discovery.shortcuts.shopee', Truck, '?channel=shopee'],
  ['storefront.discovery.shortcuts.marketplaces', ShoppingBag, '#marketplaces'],
  ['storefront.discovery.shortcuts.comparePrices', Ticket, '#just-for-you'],
  ['storefront.discovery.shortcuts.topSearches', TrendingUp, '#top-searches'],
  ['storefront.discovery.shortcuts.workspace', Sparkles, '?category=workspace'],
  ['storefront.discovery.shortcuts.everydayFinds', CalendarDays, '?category=everyday'],
  ['storefront.discovery.shortcuts.categories', Grid2X2, '#categories'],
]
const slideDefs = [
  { key: 's1', category: 'lighting', image: products[2].image },
  { key: 's2', category: 'audio', image: products[1].image },
  { key: 's3', category: 'workspace', image: products[0].image },
]
function SectionHeading({ title, subtitle, to }) {
  const { t } = useI18n()
  return <div className={styles.sectionHeading}><h2>{title}</h2>{to ? <a href={to}>{t('storefront.discovery.seeAll')}<ChevronRight size={14} aria-hidden="true" /></a> : <span>{subtitle}</span>}</div>
}
export function StorefrontDiscovery({ base }) {
  const { t } = useI18n()
  const [active, setActive] = useState(0)
  const slideDef = slideDefs[active]
  const slide = {
    eyebrow: t(`storefront.discovery.slides.${slideDef.key}Eyebrow`),
    title: t(`storefront.discovery.slides.${slideDef.key}Title`),
    description: t(`storefront.discovery.slides.${slideDef.key}Desc`),
    cta: t(`storefront.discovery.slides.${slideDef.key}Cta`),
    category: slideDef.category,
    image: slideDef.image,
  }
  const categoryItems = discoveryCategories
  return <>
    <div className={styles.top}>
      <div className={styles.banners}>
        <section className={styles.hero} aria-label={t('storefront.discovery.featuredCollectionsAria')} aria-roledescription="carousel">
          <div className={styles.heroCopy}><span className={styles.eyebrow}>{slide.eyebrow}</span><h1>{slide.title}</h1><p>{slide.description}</p><Link className={styles.cta} to={`${base}?category=${slide.category}`}>{slide.cta}<ArrowRight size={17} aria-hidden="true" /></Link></div>
          <div className={styles.art}><span className={styles.circle} /><img src={slide.image} alt="" /><span className={styles.tag}>{t('storefront.discovery.freshFinds')}</span></div>
          <button className={`${styles.arrow} ${styles.previous}`} aria-label={t('storefront.discovery.previousCollectionAria')} onClick={() => setActive((active + slideDefs.length - 1) % slideDefs.length)}><ChevronLeft size={18} /></button>
          <button className={`${styles.arrow} ${styles.next}`} aria-label={t('storefront.discovery.nextCollectionAria')} onClick={() => setActive((active + 1) % slideDefs.length)}><ChevronRight size={18} /></button>
          <div className={styles.dots}>{slideDefs.map((item, index) => <button key={item.key} aria-label={t('storefront.discovery.showCollectionAria', { index: index + 1 })} aria-pressed={index === active} onClick={() => setActive(index)}><span /></button>)}</div><span className={styles.slideCount}>0{active + 1} / 03</span>
        </section>
        <div className={styles.sideBanners}><Link to={`${base}?channel=shopee`} className={styles.lightBanner}><span className={styles.eyebrow}>{t('storefront.discovery.sideBanners.shopeeEyebrow')}</span><h2>{t('storefront.discovery.sideBanners.shopeeTitleLine1')}<br />{t('storefront.discovery.sideBanners.shopeeTitleLine2')}</h2><span>{t('storefront.discovery.sideBanners.shopeeCta')}<ArrowRight size={14} aria-hidden="true" /></span></Link><Link to={`${base}?channel=tiktok`} className={styles.darkBanner}><span className={styles.eyebrow}>{t('storefront.discovery.sideBanners.tiktokEyebrow')}</span><h2>{t('storefront.discovery.sideBanners.tiktokTitleLine1')}<br />{t('storefront.discovery.sideBanners.tiktokTitleLine2')}</h2><span>{t('storefront.discovery.sideBanners.tiktokCta')}<ArrowRight size={14} aria-hidden="true" /></span><ShoppingBag className={styles.bagArt} size={65} strokeWidth={1} aria-hidden="true" /></Link></div>
      </div>
      <nav className={styles.quick} aria-label={t('storefront.discovery.shortcutsAria')}>{shortcutDefs.map(([labelKey, Icon, to]) => {
        const label = t(labelKey)
        const content = <><span><Icon size={25} strokeWidth={1.4} aria-hidden="true" /></span>{label}</>
        return to.startsWith('#') ? <a key={labelKey} href={to}>{content}</a> : <Link key={labelKey} to={`${base}${to}`}>{content}</Link>
      })}</nav>
    </div>
    <section id="categories" className={styles.panel} aria-label={t('storefront.discovery.categoriesAria')}><SectionHeading title={t('storefront.discovery.categoriesTitle')} subtitle={t('storefront.discovery.categoriesSubtitle')} /><div className={styles.categories}>{categoryItems.map((category, index) => {
      const Icon = categoryIcons[index]
      return <Link key={category.id} to={`${base}?category=${category.id}`}><span><Icon size={32} strokeWidth={1.25} aria-hidden="true" /></span>{category.name}</Link>
    })}</div></section>
    <FlashDeals base={base} />
    <section id="top-searches" className={styles.panel} aria-label={t('storefront.discovery.topSearchesAria')}><SectionHeading title={t('storefront.discovery.topSearchesTitle')} to="#just-for-you" /><div className={styles.picks}>{products.slice(0, 6).map((product, index) => <Link key={product.id} to={`${base}?q=${encodeURIComponent(product.name)}`}><div><img src={product.image} alt="" loading="lazy" className={product.imageMode === 'contain' ? styles.contain : ''} /><span>{t('storefront.discovery.topRank', { rank: index + 1 })}</span></div><h3>{product.name}</h3></Link>)}</div></section>
    <section id="marketplaces" className={styles.panel} aria-label={t('storefront.discovery.marketplacesAria')}><SectionHeading title={t('storefront.discovery.marketplacesTitle')} to="#just-for-you" /><div className={styles.marketplaces}><div className={styles.marketIntro}><span className={styles.eyebrow}>{t('storefront.discovery.marketIntroEyebrow')}</span><h2>{t('storefront.discovery.marketIntroTitle')}</h2><p>{t('storefront.discovery.marketIntroLine1')}<br />{t('storefront.discovery.marketIntroLine2')}</p><a href="#just-for-you">{t('storefront.discovery.exploreCollection')}<ArrowRight size={15} aria-hidden="true" /></a></div><Link to={`${base}?channel=shopee`}><strong>SHOPEE</strong><span>{t('storefront.discovery.shopeeCardDesc')}</span><small>{t('storefront.discovery.exploreCollection')}<ArrowUpRight size={13} aria-hidden="true" /></small></Link><Link to={`${base}?channel=tiktok`}><strong className={styles.serif}>TikTok Shop</strong><span>{t('storefront.discovery.tiktokCardDesc')}</span><small>{t('storefront.discovery.tiktokCardCta')}<ArrowUpRight size={13} aria-hidden="true" /></small></Link><Link to={`${base}?category=workspace`}><strong>{t('storefront.discovery.workspaceCardTitle')}</strong><span>{t('storefront.discovery.workspaceCardDesc')}</span><small>{t('storefront.discovery.workspaceCardCta')}<ArrowUpRight size={13} aria-hidden="true" /></small></Link></div></section>
  </>
}
export function StorefrontBenefits() {
  const { t } = useI18n()
  return <div className={styles.benefits}>{[
    [Truck, t('storefront.discovery.benefits.b1Title'), t('storefront.discovery.benefits.b1Detail')],
    [ShieldCheck, t('storefront.discovery.benefits.b2Title'), t('storefront.discovery.benefits.b2Detail')],
    [ShoppingBag, t('storefront.discovery.benefits.b3Title'), t('storefront.discovery.benefits.b3Detail')],
  ].map(([Icon, title, detail]) => <div key={title}><Icon size={30} strokeWidth={1.3} aria-hidden="true" /><span><strong>{title}</strong><small>{detail}</small></span></div>)}</div>
}
