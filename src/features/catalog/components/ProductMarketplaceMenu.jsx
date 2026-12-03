import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { Button } from '@/shared/ui/button'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { useI18n } from '@/shared/i18n'
import styles from '../ProductsPage.module.css'

export default function ProductMarketplaceMenu({ shopeeUrl, tiktokUrl }) {
  const { t } = useI18n()
  const channels = [
    { key: 'shopee', name: 'Shopee', url: shopeeUrl, label: 'shopeeSimLink' },
    { key: 'tiktok', name: 'TikTok Shop', url: tiktokUrl, label: 'tiktokSimLink' },
  ]
  return <DropdownMenu.Root>
    <DropdownMenu.Trigger asChild><Button variant="outline">{t('catalog.products.actions.viewMarketplace')}<ChevronDown size={14} aria-hidden="true" /></Button></DropdownMenu.Trigger>
    <DropdownMenu.Portal><DropdownMenu.Content className={styles.syncMenu} align="end" sideOffset={8} collisionPadding={16} aria-label={t('catalog.products.actions.viewMarketplace')}>
      {channels.map(channel => {
        const content = <><MarketplaceLogo marketplace={channel.key} size={28} decorative /><span><strong>{channel.name}</strong><small>{t('catalog.products.' + (channel.url ? 'table.' + channel.label : 'tooltips.productLinkUnavailable'))}</small></span>{channel.url && <ArrowUpRight size={14} aria-hidden="true" />}</>
        return channel.url
          ? <DropdownMenu.Item key={channel.key} asChild><a className={styles.syncMenuItem} href={channel.url} target="_blank" rel="noopener noreferrer" aria-label={t('catalog.products.table.' + channel.label)}>{content}</a></DropdownMenu.Item>
          : <DropdownMenu.Item key={channel.key} className={styles.syncMenuItem} disabled aria-label={t('catalog.products.table.' + channel.label)}>{content}</DropdownMenu.Item>
      })}
    </DropdownMenu.Content></DropdownMenu.Portal>
  </DropdownMenu.Root>
}
