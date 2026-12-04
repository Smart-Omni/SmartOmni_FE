import { useSearchParams } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { ChannelSelect } from '@/shared/ui/channel-select'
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
      <ChannelSelect value={provider} onValueChange={changeProvider} label={t('channels.workspace.marketplaceLabel')} />
    </header>
    <ShopeeConnection key={provider} session={session} provider={provider} />
  </section>
  return <ShopeeCatalog key={provider + screen} screen={screen} provider={provider} onProviderChange={changeProvider} />
}
