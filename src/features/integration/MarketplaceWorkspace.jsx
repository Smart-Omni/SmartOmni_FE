import { useSearchParams } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { marketplaces } from './marketplaces'
import ShopeeConnection from './ShopeeConnection'
import ShopeeCatalog from './ShopeeCatalog'
import styles from '@/features/portal/OwnerWorkspace.module.css'
import pageStyles from './MarketplaceWorkspace.module.css'

export default function MarketplaceWorkspace({ session, screen }) {
  const { t } = useI18n()
  const [params, setParams] = useSearchParams()
  const provider = Object.hasOwn(marketplaces, params.get('marketplace')) ? params.get('marketplace') : 'shopee'
  function changeProvider(value) {
    setParams(current => {
      const next = new URLSearchParams(current)
      if (value === 'shopee') next.delete('marketplace')
      else next.set('marketplace', value)
      return next
    })
  }
  if (screen === 'shops') return <section className={`${styles.panel} ${pageStyles.panel}`} aria-labelledby="shop-connections-title">
    <header className={pageStyles.header}>
      <h1 id="shop-connections-title">{t('portal.nav.items.shopConnections')}</h1>
      <div className={pageStyles.providers} role="group" aria-label={t('channels.workspace.marketplaceLabel')}>
        {Object.entries(marketplaces).map(([key, item]) => <Button key={key} type="button" variant={key === provider ? 'secondary' : 'ghost'}
          className={pageStyles.provider} aria-pressed={key === provider} onClick={() => changeProvider(key)}>
          <MarketplaceLogo marketplace={key === 'shopee' ? 'shopee' : 'tiktok'} size={20} decorative />{item.name}
        </Button>)}
      </div>
    </header>
    <ShopeeConnection key={provider} session={session} provider={provider} />
  </section>
  return <><label className={styles.field}>{t('channels.workspace.marketplaceLabel')}<select value={provider} onChange={event => changeProvider(event.target.value)}>{Object.entries(marketplaces).map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}</select></label><ShopeeCatalog key={provider + screen} screen={screen} provider={provider} /></>
}
