import { Check, Edit2, X } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { StatusBadge } from '@/shared/ui/status-badge'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { useI18n } from '@/shared/i18n'
import styles from '../ProductsPage.module.css'

function EditableValue({ label, value, display, editing, saving, step = 1, onStart, onChange, onSave, onCancel, saveLabel, cancelLabel }) {
  return editing ? <div className={styles.inlineEditor}>
    <input aria-label={label} type="number" min="0" step={step} autoFocus disabled={saving} value={value} onChange={event => onChange(event.target.value)}
      onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); onSave() } if (event.key === 'Escape') onCancel() }} />
    <Button size="icon-sm" disabled={saving} aria-label={saveLabel} title={saveLabel} onClick={onSave}><Check size={14} aria-hidden="true" /></Button>
    <Button size="icon-sm" variant="ghost" disabled={saving} aria-label={cancelLabel} title={cancelLabel} onClick={onCancel}><X size={14} aria-hidden="true" /></Button>
  </div> : <Button variant="ghost" className={styles.editValue} title={label} aria-label={label} onClick={onStart}><span>{display}</span><Edit2 size={14} aria-hidden="true" /></Button>
}

export default function ProductSkuTable({ product, channelFilter = 'ALL', isShopeeConnected, isTiktokConnected,
  editingStockSkuId, stockInputVal, isSavingStock, onStartEditStock, onStockInputChange, onSaveEditStock, onCancelEditStock,
  editingCostSkuId, costInputVal, isSavingCost, onStartEditCost, onCostInputChange, onSaveEditCost, onCancelEditCost,
  onOpenMapping, onUnlink, formatMoney }) {
  const { t } = useI18n()
  const channels = [
    { key: 'shopeeMapping', platform: 'SHOPEE', name: 'Shopee', logo: 'shopee', connected: isShopeeConnected, link: 'linkShopee', unlink: 'unlinkShopee', tooltip: 'linkShopeeSku', disconnected: 'shopeeNotConnected' },
    { key: 'tiktokMapping', platform: 'TIKTOK_SHOP', name: 'TikTok Shop', logo: 'tiktok', connected: isTiktokConnected, link: 'linkTiktok', unlink: 'unlinkTiktok', tooltip: 'linkTiktokSku', disconnected: 'tiktokNotConnected' },
  ].filter(channel => channelFilter === 'SHOPEE' ? channel.platform === 'SHOPEE' : channelFilter === 'TIKTOK' ? channel.platform === 'TIKTOK_SHOP' : true)
  const skus = product.skus.filter(sku => {
    if (channelFilter === 'SHOPEE') return Boolean(sku.shopeeMapping)
    if (channelFilter === 'TIKTOK') return Boolean(sku.tiktokMapping)
    if (channelFilter === 'SUGGESTIONS') return Boolean(sku.suggestedMapping)
    if (channelFilter === 'UNMAPPED') return channels.some(channel => (channel.connected || (!isShopeeConnected && !isTiktokConnected)) && !sku[channel.key])
    return true
  })
  return <div className={styles.tableFrame}>
    <table className={styles.skuTable} aria-label={t('catalog.products.layout.skuTable', { name: product.name })}>
      <thead><tr>
        <th scope="col">{t('catalog.products.table.colProductSku')}</th>
        <th scope="col">{t('catalog.products.table.colAvailableStock')}</th>
        <th scope="col">{t('catalog.products.layout.costPrice')}</th>
        {channels.map(channel => <th scope="col" key={channel.key}><span className={styles.channelHeading}><MarketplaceLogo marketplace={channel.logo} size={18} decorative />{channel.name}</span></th>)}
      </tr></thead>
      <tbody>{skus.map(sku => <tr key={sku.id}>
        <td data-label={t('catalog.products.table.colProductSku')}><strong className={styles.skuCode}>{sku.skuCode}</strong><span className={styles.variantName}>{sku.variantName || '—'}</span><small className={styles.skuId}>#{sku.id}</small></td>
        <td data-label={t('catalog.products.table.colAvailableStock')}>
          <EditableValue label={`${t('catalog.products.tooltips.editStock')} · ${sku.skuCode}`} value={stockInputVal} display={sku.availableQuantity ?? 0}
            editing={editingStockSkuId === sku.id} saving={isSavingStock} onStart={() => onStartEditStock(sku.id, sku.availableQuantity)} onChange={onStockInputChange}
            onSave={() => onSaveEditStock(sku.id)} onCancel={onCancelEditStock} saveLabel={t('catalog.products.actions.saveAndSyncOutbox')} cancelLabel={t('catalog.products.actions.cancel')} />
        </td>
        <td data-label={t('catalog.products.layout.costPrice')}>
          <EditableValue label={`${t('catalog.products.tooltips.editCostPrice')} · ${sku.skuCode}`} value={costInputVal} display={sku.costPrice != null ? formatMoney(sku.costPrice) : t('catalog.products.table.costPriceUnset')}
            editing={editingCostSkuId === sku.id} saving={isSavingCost} step={1000} onStart={() => onStartEditCost(sku.id, sku.costPrice)} onChange={onCostInputChange}
            onSave={() => onSaveEditCost(sku.id)} onCancel={onCancelEditCost} saveLabel={t('catalog.products.actions.saveCostPrice')} cancelLabel={t('catalog.products.actions.cancel')} />
        </td>
          {channels.map(channel => {
            const mapping = sku[channel.key]
            return <td data-label={channel.name} className={styles.channelCell} key={channel.key}><div className={styles.channelRow}>
              {mapping && channelFilter === 'UNMAPPED' ? <span className={styles.mappingComplete}>—</span> : mapping ? <>
                <span className={styles.mappingValue}><strong>{formatMoney(mapping.platformPrice)}</strong><StatusBadge>{t('catalog.products.table.skuLinked')}</StatusBadge></span>
                <Button size="icon-sm" variant="ghost" disabled={!mapping.id} aria-label={`${t('catalog.products.tooltips.' + channel.unlink)} · ${sku.skuCode}`} title={t('catalog.products.tooltips.' + channel.unlink)} onClick={() => onUnlink(mapping.id, sku.skuCode, channel.name)}><X size={14} aria-hidden="true" /></Button>
              </> : <Button variant="outline" statusTone="warning" className={styles.linkMapping} disabled={!channel.connected} title={t('catalog.products.tooltips.' + (channel.connected ? channel.tooltip : channel.disconnected))} onClick={() => onOpenMapping(sku, channel.platform)}>{t('catalog.products.actions.' + channel.link)}</Button>}
            </div></td>
          })}
      </tr>)}</tbody>
    </table>
  </div>
}
