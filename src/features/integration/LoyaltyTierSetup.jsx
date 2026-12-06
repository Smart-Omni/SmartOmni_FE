import underline from '@/shared/ui/underline-fields.module.css'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, Plus, RefreshCw, Save, Sparkles, Trash2 } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import portal from '@/features/portal/OwnerWorkspace.module.css'
import { loyaltyApi } from '@/services/api/loyalty'
import { channelLabel } from '@/services/api/storefront'
import { tiktokApi } from '@/services/api/tiktok'
import { useI18n } from '@/shared/i18n'
import { dateTime, useApiAction } from './apiHelpers'
import { LoyaltyResource } from './LoyaltyResults'
import { useApiResource } from './useApiResource'
import styles from './LoyaltyTierSetup.module.css'
import WorkspaceFilter from './WorkspaceFilter'
import { MembershipCard } from './MembershipCard'

import { MembershipCardCollection } from './MembershipCardCollection'
import { cardDesignKey, cardIds, readCardDesigns, saveCardDesigns, tierDesignLink } from './membershipDesigns'
const MAX_TIERS = 10
const noBatches = () => Promise.resolve([])
function TierSelect({ label, value, onChange, options, invalid, title }) {
  return <WorkspaceFilter label={label} value={value || '__empty__'} onChange={next => onChange(next === '__empty__' ? '' : next)}
    options={options.map(option => ({ ...option, value: option.value || '__empty__' }))}
    className={styles.tierSelect} popupClassName={styles.tierPopup} invalid={invalid} title={title} />
}

/** Tier milestones per connected marketplace: points needed and voucher % (each tier is a reward campaign). */
export function LoyaltyTierSetup({ saved, compact = false }) {
  const { t, pick } = useI18n()
  const setup = useApiResource(loyaltyApi.tiers)
  const [designs, setDesigns] = useState(readCardDesigns)
  function saveDesigns(next) {
    saveCardDesigns(next)
    setDesigns(next)
  }
  return <OwnerPanel title={t('loyalty.tiers.panelTitle')}>
    {compact ? <details className={styles.guide}><summary>{pick('Hướng dẫn', 'Guide')}</summary><p>{t('loyalty.tiers.panelNote')}</p></details> : <p className={portal.note}>{t('loyalty.tiers.panelNote')}</p>}
    {compact && <MembershipCardCollection designs={designs} onSave={saveDesigns} />}
    <LoyaltyResource resource={setup}>{shops => compact ? <div className={styles.marketplaces}>
      {[
        ['shopee', 'Shopee', 'shopee'],
        ['tiktok_shop', 'TikTok Shop', 'tiktok'],
      ].map(([platform, label, logo]) => <section className={styles.marketplace} key={platform} aria-label={`${label} ${pick('hạng thành viên', 'loyalty tiers')}`}>
        <header className={styles.marketplaceHeading}><MarketplaceLogo marketplace={logo} size={20} decorative /><h3>{label}</h3></header>
        {shops.filter(shop => shop.platform === platform).length
          ? shops.filter(shop => shop.platform === platform).map(shop => <ShopTiers key={`${shop.connectionId}:${shop.tiers.map(tier => tier.campaignId).join(',')}`} shop={shop} designs={designs} saveDesigns={saveDesigns} compact saved={() => { setup.reload(); saved?.() }} />)
          : <div className={styles.noShop}><p>{pick('Chưa có gian hàng kết nối.', 'No connected shop.')}</p><Button asChild variant="outline"><Link to="/merchant/shops">{t('loyalty.merchant.editor.shopConnectionsLink')}</Link></Button></div>}
      </section>)}
    </div> : shops.length
      ? shops.map(shop => <ShopTiers key={`${shop.connectionId}:${shop.tiers.map(tier => tier.campaignId).join(',')}`} shop={shop} designs={designs} saveDesigns={saveDesigns} saved={() => { setup.reload(); saved?.() }} />)
      : <p>{t('loyalty.tiers.noShops')}</p>}</LoyaltyResource>
  </OwnerPanel>
}

const toRow = tier => ({
  campaignId: tier.campaignId ?? null,
  name: tier.name ?? '',
  requiredPoints: tier.requiredPoints ?? '',
  discountPercent: tier.discountPercent != null ? Number(tier.discountPercent) : '',
  minOrderAmount: tier.minOrderAmount != null && Number(tier.minOrderAmount) > 0 ? Number(tier.minOrderAmount) : '',
  maxDiscountAmount: tier.maxDiscountAmount != null && Number(tier.maxDiscountAmount) > 0 ? Number(tier.maxDiscountAmount) : '',
  batchTitle: tier.tiktokBatchTitle ?? '',
})

const sameText = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase()
const givesPercent = (batch, percent) => batch.discountType === 'PERCENT_OFF' && Number(batch.discountValue) === Number(percent)

/** The batch a tier would use (exact title, tier percent); null when there is none. */
function batchFor(batches, row) {
  return batches.find(b => sameText(b.title, row.batchTitle) && givesPercent(b, row.discountPercent)) ?? null
}

/** Suggested batch for a tier: its title contains the tier name and it gives the tier's percent. */
function suggestBatch(batches, row) {
  const name = row.name.trim().toLowerCase()
  return (name && batches.find(b => b.title.toLowerCase().includes(name) && givesPercent(b, row.discountPercent)))?.title ?? ''
}

function ShopTiers({ shop, saved, compact, designs, saveDesigns }) {
  const { t, locale, pick } = useI18n()
  const tiktok = shop.platform === 'tiktok_shop'
  const batchResource = useApiResource(tiktok ? tiktokApi.voucherBatches : noBatches)
  const batches = batchResource.data || []
  const [rows, setRows] = useState(() => shop.tiers.length ? shop.tiers.map(tier => ({ ...toRow(tier), cardDesignId: designs._links?.[tierDesignLink(shop.connectionId, tier.name)] ?? '' })) : [])
  const [validation, setValidation] = useState('')
  const action = useApiAction()
  const headingId = `tiers-${shop.connectionId}`

  const discountText = batch => batch.discountType === 'PERCENT_OFF'
    ? `${Number(batch.discountValue)}%`
    : t('loyalty.tiers.discountVndOff', { amount: Number(batch.discountValue).toLocaleString(locale) })
  const batchLabel = batch => t('loyalty.tiers.batchLabel', {
    title: batch.title,
    discount: discountText(batch),
    free: batch.freeCodes,
    ongoing: batch.ongoingCodes,
    endTime: dateTime(batch.endTime),
  })

  function update(index, field, value) {
    setRows(current => current.map((row, i) => i === index ? { ...row, [field]: value } : row))
  }
  function applySuggestion() {
    // Reuse existing tiers in order so their campaigns (and issued vouchers) are kept.
    setRows(shop.suggested.map((tier, i) => {
      const row = { ...toRow(tier), campaignId: rows[i]?.campaignId ?? null }
      return tiktok ? { ...row, batchTitle: suggestBatch(batches, row) } : row
    }))
    setValidation('')
  }
  function tiktokProblem(tiers) {
    for (const tier of tiers) {
      if (!tier.tiktokBatchTitle) return t('loyalty.tiers.validation.chooseBatch', { name: tier.name })
      const titled = batches.filter(b => sameText(b.title, tier.tiktokBatchTitle))
      if (batchResource.data && !titled.length) return t('loyalty.tiers.validation.batchNoOngoing', { title: tier.tiktokBatchTitle })
      if (titled.length && !titled.some(b => givesPercent(b, tier.discountPercent))) {
        return t('loyalty.tiers.validation.batchWrongDiscount', {
          title: tier.tiktokBatchTitle,
          gives: discountText(titled[0]),
          name: tier.name,
          needs: tier.discountPercent,
        })
      }
    }
    return new Set(tiers.map(tier => tier.tiktokBatchTitle.toLowerCase())).size !== tiers.length ? t('loyalty.tiers.validation.duplicateBatch') : ''
  }
  function submit(event) {
    event.preventDefault()
    const tiers = rows.map(row => ({
      campaignId: row.campaignId, name: row.name.trim(), requiredPoints: Number(row.requiredPoints), discountPercent: Number(row.discountPercent),
      ...(!tiktok && row.minOrderAmount !== '' && { minOrderAmount: Number(row.minOrderAmount) }),
      ...(!tiktok && row.maxDiscountAmount !== '' && { maxDiscountAmount: Number(row.maxDiscountAmount) }),
      ...(tiktok && { tiktokBatchTitle: row.batchTitle.trim() }),
    }))
    const problem = !tiers.length ? t('loyalty.tiers.validation.atLeastOne')
      : tiers.some(tier => !tier.name) ? t('loyalty.tiers.validation.needName')
        : new Set(tiers.map(tier => tier.name.toLowerCase())).size !== tiers.length ? t('loyalty.tiers.validation.uniqueNames')
          : new Set(tiers.map(tier => tier.requiredPoints)).size !== tiers.length ? t('loyalty.tiers.validation.uniquePoints')
            : tiers.some(tier => !Number.isInteger(tier.discountPercent)) ? (tiktok ? t('loyalty.tiers.validation.wholePercentTiktok') : t('loyalty.tiers.validation.wholePercentShopee'))
              : tiers.some(tier => tier.minOrderAmount != null && tier.minOrderAmount < 0) ? t('loyalty.tiers.validation.minSpendNonNegative')
                : tiers.some(tier => tier.maxDiscountAmount != null && tier.maxDiscountAmount < 0) ? t('loyalty.tiers.validation.maxDiscountNonNegative')
                  : tiktok ? tiktokProblem(tiers) : ''
    setValidation(problem)
    if (problem) return
    try {
      const links = { ...designs._links }
      rows.forEach(row => {
        const id = row.cardDesignId ?? designs._links?.[tierDesignLink(shop.connectionId, row.name)]
        const key = tierDesignLink(shop.connectionId, row.name)
        if (id && cardIds(designs).includes(id)) links[key] = id
        else delete links[key]
      })
      saveDesigns({ ...designs, _links: links })
    } catch { setValidation(pick('Không thể lưu mẫu thẻ trên trình duyệt này.', 'Unable to save card designs in this browser.')); return }
    void action.run(() => loyaltyApi.saveTiers({ connectionId: shop.connectionId, tiers }), t('loyalty.tiers.saved'), saved)
  }

  return <section className={styles.shop} aria-labelledby={headingId}>
    <div className={styles.head}>
      <h4 id={headingId}>{shop.shopName || channelLabel(shop.platform)}</h4>
      <div className={styles.shopActions}>
        {tiktok && <Button type="button" className={styles.refreshButton} variant="ghost" size="icon-sm" aria-label={batchResource.loading ? t('loyalty.tiers.loadingBatches') : t('loyalty.tiers.refreshBatches')} title={t('loyalty.tiers.refreshBatches')} disabled={batchResource.loading} onClick={batchResource.reload}><RefreshCw size={16} aria-hidden="true" /></Button>}
        <Button className={styles.suggestButton} type="button" variant="ghost" size="sm" disabled={tiktok && batchResource.loading} onClick={applySuggestion}><Sparkles size={14} aria-hidden="true" />{t('loyalty.tiers.useSuggestion')}</Button>
      </div>
    </div>
    {compact ? <details className={styles.guide}><summary>{pick('Thông tin voucher', 'Voucher information')}</summary><p>{tiktok ? t('loyalty.tiers.tiktokNote') : t('loyalty.tiers.shopeeNote')}</p></details> : <p className={portal.note}>{tiktok ? t('loyalty.tiers.tiktokNote') : t('loyalty.tiers.shopeeNote')}</p>}
    {tiktok && batchResource.error && <Feedback value={{ error: true, message: t('loyalty.tiers.batchesLoadError', { error: batchResource.error }) }} />}
    {tiktok && batchResource.data && !batches.length && <p className={portal.note}>{t('loyalty.tiers.noOngoingBatch')}</p>}
    <form onSubmit={submit} className={`${styles.form} ${underline.fields}`} onInvalidCapture={event => {
      const section = event.target.closest('details')
      if (section) section.open = true
    }}>
      {rows.length > 0 && <div className={styles.tierRows} role="group" aria-label={t('loyalty.tiers.tableAriaLabel', { platform: channelLabel(shop.platform) })}>
        {rows.map((row, i) => {
          const selectedDesign = row.cardDesignId ?? designs._links?.[tierDesignLink(shop.connectionId, row.name)] ?? ''
          const designId = cardIds(designs).includes(selectedDesign) ? selectedDesign : cardDesignKey(row.name)
          const savedTier = shop.tiers.find(tier => tier.campaignId != null && tier.campaignId === row.campaignId)
          const linked = tiktok && row.batchTitle ? batchFor(batches, row) : null
          const missing = tiktok && row.batchTitle && !batches.some(b => sameText(b.title, row.batchTitle))
          return <details key={i} className={styles.tierRow} open={!compact || !row.campaignId}>
            <summary className={styles.tierSummary}>
              <MembershipCard name={designId || row.name} appearance={designs?.[designId]} miniature decorative />
              <strong>{row.name || pick('Hạng mới', 'New tier')}</strong>
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <div className={styles.tierContent}>
            <div className={styles.tierIdentity}>
              <label>{t('loyalty.tiers.columns.tierName')}<input aria-label={t('loyalty.tiers.aria.tierName', { index: i + 1 })} value={row.name} maxLength={60} required onChange={e => update(i, 'name', e.target.value)} /></label>
              <Button className={styles.removeButton} type="button" variant="ghost" size="icon-sm" aria-label={t('loyalty.tiers.aria.removeTier', { index: i + 1 })} onClick={() => setRows(current => current.filter((_, j) => j !== i))}><Trash2 size={15} aria-hidden="true" /></Button>
            </div>
            <div className={styles.tierFields}>
              <label className={styles.batchField}>{pick('Mẫu thẻ', 'Card design')}<TierSelect label={pick(`Mẫu thẻ hạng ${i + 1}`, `Tier ${i + 1} card design`)} value={cardIds(designs).includes(selectedDesign) ? selectedDesign : ''} onChange={value => update(i, 'cardDesignId', value)}
                options={[{ value: '', label: pick('Tự động theo tên hạng', 'Match tier name') }, ...cardIds(designs).map(id => ({ value: id, label: designs[id]?.label || id }))]} /></label>
              <label>{t('loyalty.tiers.columns.pointsNeeded')}<input aria-label={t('loyalty.tiers.aria.tierPoints', { index: i + 1 })} type="number" min="1" step="1" value={row.requiredPoints} required onChange={e => update(i, 'requiredPoints', e.target.value)} /></label>
              <label>{t('loyalty.tiers.columns.voucherPercent')}<input aria-label={t('loyalty.tiers.aria.tierPercent', { index: i + 1 })} type="number" min="1" max="100" step="1" value={row.discountPercent} required onChange={e => update(i, 'discountPercent', e.target.value)} /></label>
              {!tiktok && <>
                <label>{t('loyalty.tiers.columns.minSpend')}<input aria-label={t('loyalty.tiers.aria.tierMinSpend', { index: i + 1 })} type="number" min="0" step="1000" placeholder={t('loyalty.tiers.placeholders.noMin')} value={row.minOrderAmount} onChange={e => update(i, 'minOrderAmount', e.target.value)} /></label>
                <label>{t('loyalty.tiers.columns.maxDiscount')}<input aria-label={t('loyalty.tiers.aria.tierMaxDiscount', { index: i + 1 })} type="number" min="0" step="1000" placeholder={t('loyalty.tiers.placeholders.noCap')} value={row.maxDiscountAmount} onChange={e => update(i, 'maxDiscountAmount', e.target.value)} /></label>
              </>}
              {tiktok && <label className={styles.batchField}>{t('loyalty.tiers.columns.tiktokBatch')}<TierSelect label={t('loyalty.tiers.aria.tierBatch', { index: i + 1 })} value={row.batchTitle} onChange={value => update(i, 'batchTitle', value)}
                invalid={Boolean(row.batchTitle) && !linked} title={linked ? batchLabel(linked) : undefined}
                options={[
                  { value: '', label: t('loyalty.tiers.placeholders.chooseBatch') },
                  ...(missing ? [{ value: row.batchTitle, label: t('loyalty.tiers.placeholders.noOngoingCodesSuffix', { title: row.batchTitle }) }] : []),
                  ...batches.filter((batch, index) => batches.findIndex(item => item.title === batch.title) === index).map(batch => ({ value: batch.title, label: batchLabel(batch) })),
                ]} /></label>}
            </div>
            {tiktok && savedTier?.tiktokBatchTitle && <dl className={styles.voucherDetails}>
              <div><dt>{pick('Mã còn lại', 'Codes remaining')}</dt><dd>{savedTier.availableQuantity} / {savedTier.quantity}</dd></div>
              <div><dt>{pick('Hạn dùng', 'Expires')}</dt><dd>{dateTime(savedTier.endsAt)}</dd></div>
              <div className={styles.batchDetail}><dt>{pick('Lô voucher', 'Voucher batch')}</dt><dd>{savedTier.tiktokBatchTitle}</dd></div>
            </dl>}
            </div>
          </details>
        })}
      </div>}
      {!rows.length && <p className={portal.note}>{t('loyalty.tiers.emptyNote')}</p>}
      <Feedback value={validation ? { error: true, message: validation } : action.feedback} />
      <div className={styles.formActions}>
        <Button className={styles.addButton} type="button" variant="ghost" size="sm" disabled={rows.length >= MAX_TIERS} onClick={() => setRows(current => [...current, toRow({})])}><Plus size={16} aria-hidden="true" />{t('loyalty.tiers.addTier')}</Button>
        <Button className={styles.saveButton} type="submit" size="sm" disabled={action.busy}><Save size={14} aria-hidden="true" />{action.busy ? t('loyalty.tiers.saving') : t('loyalty.tiers.saveTiers')}</Button>
      </div>
    </form>
  </section>
}
