import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Check, ChevronDown, Grid2X2, Search, Sparkles, Store, X } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { Button } from '@/shared/ui/button'
import { Brand } from '@/shared/components/Brand'
import { useI18n } from '@/shared/i18n'
import { StorefrontHeader } from '../components/StorefrontHeader'
import { usePublicStores } from '../components/usePublicStores'
import { storeCategories, storeHostname } from '../data/publicStores'
import shared from '../Storefront.module.css'
import styles from './StoreDirectory.module.css'
import { apiMode } from '@/services/api/config'
import ApiStoreDirectory from './ApiStoreDirectory'

export function StoreDirectory() {
  return apiMode ? <ApiStoreDirectory /> : <DemoStoreDirectory />
}

function DemoStoreDirectory() {
  const { t } = useI18n()
  const stores = usePublicStores()
  const [params, setParams] = useSearchParams()
  const [assistantSlug, setAssistantSlug] = useState('everyday-studio')
  const query = (params.get('q') || '').trim().toLowerCase()
  const category = storeCategories.includes(params.get('category')) ? params.get('category') : 'All stores'
  const visible = stores.filter(store => (category === 'All stores' || store.category === category) && `${store.name} ${storeHostname(store)}`.toLowerCase().includes(query))
  const assistantStore = stores.find(store => store.slug === assistantSlug) || stores[0]
  function chooseCategory(value) {
    const next = new URLSearchParams(params)
    if (value === 'All stores') next.delete('category'); else next.set('category', value)
    setParams(next, { preventScrollReset: true })
  }
  return <div className={shared.store}>
    <StorefrontHeader base="/stores" directory />
    <main id="main-content" className={styles.main} tabIndex={-1}>
      <div className={styles.intro}>
        <section className={styles.hero} aria-labelledby="directory-title"><span className={styles.eyebrow}>{t('storefront.directory.heroEyebrow')}</span><h1 id="directory-title">{t('storefront.directory.heroTitleLine1')}<br />{t('storefront.directory.heroTitleLine2')}</h1><p>{t('storefront.directory.heroDescLine1')}<br />{t('storefront.directory.heroDescLine2')}</p><a href="#stores" className={styles.browse}>{t('storefront.directory.exploreStores')}<ArrowRight size={17} aria-hidden="true" /></a><div className={styles.heroDetail}><Store size={17} strokeWidth={1.5} aria-hidden="true" /><span>{t('storefront.directory.heroDetail')}</span></div></section>
        <section className={styles.assistant} aria-labelledby="assistant-title"><div className={styles.assistantTop}><span className={styles.spark}><Sparkles size={22} strokeWidth={1.5} aria-hidden="true" /></span><span className={styles.eyebrow}>{t('storefront.directory.assistantEyebrow')}</span></div><h2 id="assistant-title">{t('storefront.directory.assistantTitleLine1')}<br />{t('storefront.directory.assistantTitleLine2')}</h2><p>{t('storefront.directory.assistantDesc')}</p><span className={styles.fieldLabel} id="assistant-store-label">{t('storefront.directory.askInStore')}</span><DropdownMenu.Root><DropdownMenu.Trigger asChild><button className={styles.storeSelect} aria-labelledby="assistant-store-label assistant-store-value" disabled={!stores.length}><span id="assistant-store-value">{assistantStore?.name || t('storefront.directory.noStoresAvailable')}</span><ChevronDown size={15} aria-hidden="true" /></button></DropdownMenu.Trigger><DropdownMenu.Portal><DropdownMenu.Content className={`${shared.sortMenu} ${styles.storeMenu}`} align="start" sideOffset={6}>{stores.map(store => <DropdownMenu.Item key={store.slug} className={shared.sortOption} onSelect={() => setAssistantSlug(store.slug)}>{store.name}{assistantStore?.slug === store.slug && <Check size={14} aria-hidden="true" />}</DropdownMenu.Item>)}</DropdownMenu.Content></DropdownMenu.Portal></DropdownMenu.Root>{assistantStore && <Button asChild className={styles.ask}><Link to={`/store/${assistantStore.slug}/assistant`}>{t('storefront.directory.askAssistant')}<ArrowUpRight size={16} aria-hidden="true" /></Link></Button>}<small>{t('storefront.directory.assistantNote')}</small></section>
      </div>
      <section id="stores" className={styles.directory} aria-labelledby="stores-title">
        <aside className={styles.sidebar}><span className={styles.eyebrow}>{t('storefront.directory.sidebarEyebrow')}</span><h2>{t('storefront.directory.browseByInterest')}</h2><nav aria-label={t('storefront.directory.storeCategoriesAria')}>{storeCategories.map(value => <button key={value} onClick={() => chooseCategory(value)} aria-pressed={category === value}>{value === 'All stores' && <Grid2X2 size={15} aria-hidden="true" />}<span>{value}</span><small>{stores.filter(store => value === 'All stores' || store.category === value).length}</small></button>)}</nav><div className={styles.sidebarNote}><Store size={21} strokeWidth={1.4} aria-hidden="true" /><p>{t('storefront.directory.sidebarNote')}</p></div></aside>
        <div className={styles.results}><div className={styles.resultHeading}><div><h2 id="stores-title">{query ? t('storefront.directory.storesMatching', { query: params.get('q') }) : category}</h2><p role="status">{visible.length === 1 ? t('storefront.directory.storesToExploreOne', { count: visible.length }) : t('storefront.directory.storesToExploreOther', { count: visible.length })}</p></div>{(query || category !== 'All stores') && <Button variant="ghost" onClick={() => setParams({})}>{t('storefront.directory.clearFilters')}<X size={14} aria-hidden="true" /></Button>}</div>
          <div className={styles.grid}>{visible.map(store => <Link className={styles.card} key={store.slug} to={`/store/${store.slug}`} aria-label={t('storefront.directory.visitStoreAria', { name: store.name })}><div className={styles.cardArt}><span className={styles.category}>{store.category}</span><img src={store.image} alt="" loading="lazy" className={store.contain ? styles.contain : ''} /><span className={styles.initials}>{store.initials}</span><ArrowUpRight className={styles.cardArrow} size={18} aria-hidden="true" /></div><div className={styles.cardCopy}><h3>{store.name}</h3><p>{store.description}</p><span className={styles.hostname}>{storeHostname(store)}</span><span className={styles.cardAction}>{t('storefront.directory.visitStore')}<ArrowRight size={15} aria-hidden="true" /></span></div></Link>)}</div>
          {!visible.length && <div className={styles.empty}><Search size={28} strokeWidth={1.4} aria-hidden="true" /><h3>{stores.length ? t('storefront.directory.noStoresFound') : t('storefront.directory.noStoresYet')}</h3><p>{stores.length ? t('storefront.directory.tryAnotherSearch') : t('storefront.directory.checkBackSoon')}</p>{stores.length > 0 && <Button variant="outline" onClick={() => setParams({})}>{t('storefront.directory.showAllStores')}</Button>}</div>}
        </div>
      </section>
      <footer className={styles.footer}><span>{t('storefront.directory.footerConnectedBy')}<Brand /></span><p>{t('storefront.directory.footerMeta')}</p><Link to="/">{t('storefront.directory.aboutSmartOmni')}<ArrowUpRight size={13} aria-hidden="true" /></Link></footer>
    </main>
  </div>
}
