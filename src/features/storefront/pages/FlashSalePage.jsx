import { useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router-dom'
import { ArrowRight, Bell, Check, ChevronDown, ChevronRight, Star, Truck, Zap } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { Button } from '@/shared/ui/button'
import { useI18n } from '@/shared/i18n'
import { discoveryCategories, formatPrice, matchesCategory } from '../data/catalog'
import { saleProducts as allSaleProducts } from '../data/flashSale'
import { StorefrontBenefits } from '../components/StorefrontDiscovery'
import { SaveProductButton } from '../components/SaveProductButton'
import { useDealCountdown } from '../components/useDealCountdown'
import shared from '../Storefront.module.css'
import styles from './FlashSalePage.module.css'

export function FlashSalePage() {
  const { t, locale } = useI18n()
  const sessions = [
    ['now', t('storefront.flashSalePage.sessions.nowLabel'), t('storefront.flashSalePage.sessions.nowDetail')],
    ['12', '12:00', t('storefront.flashSalePage.sessions.comingUp')],
    ['15', '15:00', t('storefront.flashSalePage.sessions.comingUp')],
    ['18', '18:00', t('storefront.flashSalePage.sessions.comingUp')],
    ['21', '21:00', t('storefront.flashSalePage.sessions.tonightsPicks')],
  ]
  const sorts = [
    ['discount', t('storefront.flashSalePage.sorts.discount')],
    ['price', t('storefront.flashSalePage.sorts.priceAsc')],
    ['price-desc', t('storefront.flashSalePage.sorts.priceDesc')],
  ]
  const { base, products } = useOutletContext()
  const saleProducts = allSaleProducts.filter(product => products.some(item => item.id === product.id))
  const categories = discoveryCategories.filter(category => category.id !== 'all' && saleProducts.some(product => matchesCategory(product, category.id)))
  const [params, setParams] = useSearchParams()
  const [reminders, setReminders] = useState([])
  const { remaining, time } = useDealCountdown()
  const session = sessions.find(([id]) => id === params.get('session')) || sessions[0]
  const category = categories.some(item => item.id === params.get('category')) ? params.get('category') : 'all'
  const sort = sorts.find(([id]) => id === params.get('sort')) || sorts[0]
  const upcoming = session[0] !== 'now'
  function update(values) {
    const next = new URLSearchParams(params)
    Object.entries(values).forEach(([key, value]) => { if (!value) next.delete(key); else next.set(key, value) })
    setParams(next, { preventScrollReset: true })
  }
  const items = saleProducts.filter(product => matchesCategory(product, category)).sort((a, b) => sort[0] === 'price' ? a.price - b.price : sort[0] === 'price-desc' ? b.price - a.price : b.discount - a.discount)
  const toggleReminder = key => setReminders(current => current.includes(key) ? current.filter(id => id !== key) : [...current, key])
  const sessionStatus = upcoming
    ? t('storefront.flashSalePage.previewFor', { time: session[1] })
    : remaining
      ? t('storefront.flashSalePage.liveNow')
      : t('storefront.flashSalePage.sessionEnded')
  return <div className={styles.page}><main id="main-content" className={styles.main} tabIndex={-1}>
    <nav className={styles.breadcrumb} aria-label={t('storefront.flashSalePage.breadcrumbAria')}><Link to={base}>{t('storefront.flashSalePage.home')}</Link><ChevronRight size={12} aria-hidden="true" /><span>{t('storefront.flashSalePage.flashSale')}</span></nav>
    <div className={styles.heading}><h1><Zap size={24} fill="currentColor" aria-hidden="true" />{t('storefront.flashSalePage.heading')}</h1><div className={styles.timerWrap}><span>{upcoming ? t('storefront.flashSalePage.nextSessionAt', { time: session[1] }) : t('storefront.flashSalePage.dealsWontWait')}</span>{!upcoming && <><small>{remaining ? t('storefront.flashSalePage.endsIn') : t('storefront.flashSalePage.ended')}</small><div className={styles.timer} role="timer" aria-label={t('storefront.flashSalePage.timerAria')}>{time.map((value, index) => <b key={index}>{value}</b>)}</div></>}</div></div>
    <section className={styles.hero} aria-label={t('storefront.flashSalePage.heroAria')}><div><span className={styles.eyebrow}>{t('storefront.flashSalePage.heroEyebrow')}</span><h2>{t('storefront.flashSalePage.heroTitleLine1')}<br />{t('storefront.flashSalePage.heroTitleLine2')}</h2><p>{t('storefront.flashSalePage.heroDesc')}</p><a href="#sale-products">{t('storefront.flashSalePage.exploreDeals')}<ArrowRight size={16} aria-hidden="true" /></a></div><div className={styles.heroArt}><Zap size={110} strokeWidth={1} aria-hidden="true" /><span>{t('storefront.flashSalePage.upTo')}<strong>50%</strong>{t('storefront.flashSalePage.offSelectedFinds')}</span></div></section>
    <div className={styles.sessions} role="group" aria-label={t('storefront.flashSalePage.sessionsAria')}>{sessions.map(([id, label, detail]) => <button key={id} aria-pressed={session[0] === id} onClick={() => update({ session: id === 'now' ? '' : id })}><strong>{label}</strong><span>{detail}</span></button>)}</div>
    <div className={styles.categories} role="group" aria-label={t('storefront.flashSalePage.categoriesAria')}><button aria-pressed={category === 'all'} onClick={() => update({ category: '' })}>{t('storefront.flashSalePage.all')}</button>{categories.map(item => <button key={item.id} aria-pressed={category === item.id} onClick={() => update({ category: item.id })}>{item.name}</button>)}</div>
    <div id="sale-products" className={styles.toolbar}><p role="status">{t('storefront.flashSalePage.dealsCount', { count: items.length, status: sessionStatus })}</p><div><span>{t('storefront.flashSalePage.sortBy')}</span><DropdownMenu.Root><DropdownMenu.Trigger asChild><Button variant="outline" className={styles.sortButton} aria-label={t('storefront.flashSalePage.sortDealsAria')}>{sort[1]}<ChevronDown size={12} aria-hidden="true" /></Button></DropdownMenu.Trigger><DropdownMenu.Portal><DropdownMenu.Content className={shared.sortMenu} align="end" sideOffset={6}>{sorts.map(([id, label]) => <DropdownMenu.Item key={id} className={shared.sortOption} onSelect={() => update({ sort: id === 'discount' ? '' : id })} aria-current={sort[0] === id ? 'true' : undefined}>{label}</DropdownMenu.Item>)}</DropdownMenu.Content></DropdownMenu.Portal></DropdownMenu.Root></div></div>
    {upcoming && <p className={styles.previewNote}>{t('storefront.flashSalePage.previewNote')}</p>}
    <section className={styles.grid} aria-label={t('storefront.flashSalePage.saleProductsAria')}>{items.map(product => {
      const key = `${session[0]}-${product.id}`
      const reminded = reminders.includes(key)
      return <article className={styles.card} key={product.id}>
        <div className={styles.image}><Link to={`${base}/products/${product.id}`} aria-label={t('storefront.flashSalePage.viewProductAria', { name: product.name })}><img src={product.image} alt={product.name} loading="lazy" className={product.imageMode === 'contain' ? styles.contain : ''} /></Link><span className={styles.discount}>−{product.discount}%</span><SaveProductButton product={product} compact /><span className={styles.shipping}><Truck size={11} aria-hidden="true" />{t('storefront.flashSalePage.marketplaceOffer')}</span></div>
        <div className={styles.copy}><h2><Link to={`${base}/products/${product.id}`}>{product.name}</Link></h2><p className={styles.price}>{formatPrice(product.price)}</p><p className={styles.savings}>{t('storefront.flashSalePage.percentOff', { percent: product.discount })}<del>{formatPrice(product.original)}</del></p><div className={styles.rating}><span><Star size={11} fill="currentColor" aria-hidden="true" />{product.rating}</span><span>{t('storefront.flashSalePage.soldCount', { count: product.sold.toLocaleString(locale) })}</span></div><p className={styles.location}>{product.location}</p></div>
        <div className={styles.actions}><div className={styles.stock} style={{ '--progress': `${upcoming ? 0 : product.progress}%` }} role="progressbar" aria-label={t('storefront.flashSalePage.stockProgressAria', { name: product.name })} aria-valuenow={upcoming ? 0 : product.progress} aria-valuemin={0} aria-valuemax={100} aria-valuetext={upcoming ? t('storefront.flashSalePage.comingSoon') : t('storefront.flashSalePage.percentSold', { percent: product.progress })}><span><strong>{upcoming ? '—' : `${product.progress}%`}</strong><small>{upcoming ? t('storefront.flashSalePage.soonShort') : t('storefront.flashSalePage.soldShort')}</small></span></div>{upcoming ? <button aria-pressed={reminded} onClick={() => toggleReminder(key)}>{reminded ? <Check size={12} /> : <Bell size={12} />}{reminded ? t('storefront.flashSalePage.saved') : t('storefront.flashSalePage.remindMe')}</button> : <Link to={`${base}/products/${product.id}`}>{remaining ? t('storefront.flashSalePage.shopNow') : t('storefront.flashSalePage.viewProduct')}<ChevronRight size={12} aria-hidden="true" /></Link>}</div>
      </article>
    })}</section>
    <p className={styles.sampleNote}>{t('storefront.flashSalePage.sampleNote')}</p>
    <StorefrontBenefits />
  </main></div>
}
