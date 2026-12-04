import { ChevronDown, RefreshCw } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { Button } from '@/shared/ui/button'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { useI18n } from '@/shared/i18n'
import styles from '../ProductsPage.module.css'

export default function ProductSyncMenu({ isShopeeConnected, isTiktokConnected, isSyncingShopee, isSyncingTiktok, onSyncShopee, onSyncTiktok }) {
  const { t } = useI18n()
  const syncing = isSyncingShopee || isSyncingTiktok
  const channels = [
    { key: 'shopee', name: 'Shopee', connected: isShopeeConnected, action: onSyncShopee, label: 'syncShopee', description: 'syncShopeeEnabled', unavailable: 'shopeeNotConnected' },
    { key: 'tiktok', name: 'TikTok Shop', connected: isTiktokConnected, action: onSyncTiktok, label: 'syncTiktok', description: 'syncTiktokEnabled', unavailable: 'tiktokNotConnected' },
  ]
  return <DropdownMenu.Root>
    <DropdownMenu.Trigger asChild>
      <Button variant="outline" disabled={syncing} statusTone={syncing ? 'processing' : undefined} aria-busy={syncing}>
        <RefreshCw size={16} className={syncing ? 'animate-spin' : undefined} aria-hidden="true" />
        {syncing ? t('catalog.products.actions.syncingChannel', { channel: isSyncingShopee ? 'Shopee' : 'TikTok Shop' }) : t('catalog.products.actions.syncProducts')}
        <ChevronDown size={14} aria-hidden="true" />
      </Button>
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal><DropdownMenu.Content className={styles.syncMenu} align="end" sideOffset={8} collisionPadding={16} aria-label={t('catalog.products.actions.syncProducts')}>
      {channels.map(channel => <DropdownMenu.Item key={channel.key} className={styles.syncMenuItem} disabled={!channel.connected || syncing} onSelect={channel.action} aria-label={t('catalog.products.actions.' + channel.label)}>
        <MarketplaceLogo marketplace={channel.key} size={28} decorative />
        <span><strong>{channel.name}</strong><small>{t('catalog.products.tooltips.' + (channel.connected ? channel.description : channel.unavailable))}</small></span>
      </DropdownMenu.Item>)}
    </DropdownMenu.Content></DropdownMenu.Portal>
  </DropdownMenu.Root>
}
