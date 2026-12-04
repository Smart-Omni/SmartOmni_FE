import { Check, ChevronDown } from 'lucide-react'
import { Select } from 'radix-ui'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import styles from './channel-select.module.css'

const marketplaces = [
  { value: 'shopee', label: 'Shopee', marketplace: 'shopee' },
  { value: 'tiktok-shop', label: 'TikTok Shop', marketplace: 'tiktok' },
]

export function ChannelSelect({ value, onValueChange, label, options = marketplaces }) {
  const selected = options.find(option => option.value === value)
  return <Select.Root value={value} onValueChange={onValueChange}>
    <Select.Trigger className={styles.trigger} aria-label={label}>
      {selected?.marketplace && <MarketplaceLogo marketplace={selected.marketplace} size={18} decorative />}
      <span className={styles.value}><Select.Value /></span><ChevronDown size={14} aria-hidden="true" />
    </Select.Trigger>
    <Select.Portal><Select.Content className={styles.menu} position="popper" align="end" sideOffset={6} collisionPadding={16}><Select.Viewport>
      {options.map(option => <Select.Item className={styles.option} key={option.value} value={option.value}>
        {option.marketplace && <MarketplaceLogo marketplace={option.marketplace} size={18} decorative />}
        <Select.ItemText>{option.label}</Select.ItemText><Select.ItemIndicator className={styles.indicator}><Check size={14} aria-hidden="true" /></Select.ItemIndicator>
      </Select.Item>)}
    </Select.Viewport></Select.Content></Select.Portal>
  </Select.Root>
}
