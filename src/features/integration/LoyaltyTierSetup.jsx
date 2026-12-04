import { useState } from 'react'
import { Plus, RefreshCw, Trash2 } from 'lucide-react'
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

const MAX_TIERS = 10
const noBatches = () => Promise.resolve([])

/** Tier milestones per connected marketplace: points needed and voucher % (each tier is a reward campaign). */
export function LoyaltyTierSetup({ saved, compact = false }) {
  const { t, pick } = useI18n()
  const setup = useApiResource(loyaltyApi.tiers)
  return <OwnerPanel title={t('loyalty.tiers.panelTitle')}>
    {compact ? <details className={styles.guide}><summary>{pick('Hướng dẫn', 'Guide')}</summary><p>{t('loyalty.tiers.panelNote')}</p></details> : <p className={portal.note}>{t('loyalty.tiers.panelNote')}</p>}
    <LoyaltyResource resource={setup}>{shops => shops.length
      ? shops.map(shop => <ShopTiers key={`${shop.connectionId}:${shop.tiers.map(tier => tier.campaignId).join(',')}`} shop={shop} compact={compact}
        saved={() => { setup.reload(); saved?.() }} />)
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

function ShopTiers({ shop, saved, compact }) {
  const { t, locale, pick } = useI18n()
  const tiktok = shop.platform === 'tiktok_shop'
  const batchResource = useApiResource(tiktok ? tiktokApi.voucherBatches : noBatches)
  const batches = batchResource.data || []
  const [rows, setRows] = useState(() => shop.tiers.length ? shop.tiers.map(toRow) : [])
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
    void action.run(() => loyaltyApi.saveTiers({ connectionId: shop.connectionId, tiers }), t('loyalty.tiers.saved'), saved)
  }

  const columns = tiktok ? styles.tableTiktok : styles.tableShopee
  return <section className={styles.shop} aria-labelledby={headingId}>
    <div className={styles.head}>
      <h3 id={headingId}><MarketplaceLogo marketplace={tiktok ? 'tiktok' : 'shopee'} size={18} decorative />{channelLabel(shop.platform)}{shop.shopName ? ` · ${shop.shopName}` : ''}</h3>
      <div className={portal.actions}>
        {tiktok && <Button type="button" variant="outline" size="sm" disabled={batchResource.loading} onClick={batchResource.reload}>
          <RefreshCw size={16} aria-hidden="true" />{batchResource.loading ? t('loyalty.tiers.loadingBatches') : t('loyalty.tiers.refreshBatches')}</Button>}
        <Button type="button" variant="outline" size="sm" disabled={tiktok && batchResource.loading} onClick={applySuggestion}>{t('loyalty.tiers.useSuggestion')}</Button>
      </div>
    </div>
    {compact ? <details className={styles.guide}><summary>{pick('Thông tin voucher', 'Voucher information')}</summary><p>{tiktok ? t('loyalty.tiers.tiktokNote') : t('loyalty.tiers.shopeeNote')}</p></details> : <p className={portal.note}>{tiktok ? t('loyalty.tiers.tiktokNote') : t('loyalty.tiers.shopeeNote')}</p>}
    {tiktok && batchResource.error && <Feedback value={{ error: true, message: t('loyalty.tiers.batchesLoadError', { error: batchResource.error }) }} />}
    {tiktok && batchResource.data && !batches.length && <p className={portal.note}>{t('loyalty.tiers.noOngoingBatch')}</p>}
    <form onSubmit={submit} className={styles.form}>
      {rows.length > 0 && <div className={`${styles.table} ${columns}`} role="group" aria-label={t('loyalty.tiers.tableAriaLabel', { platform: channelLabel(shop.platform) })}>
        <span aria-hidden="true">{t('loyalty.tiers.columns.tierName')}</span><span aria-hidden="true">{t('loyalty.tiers.columns.pointsNeeded')}</span><span aria-hidden="true">{t('loyalty.tiers.columns.voucherPercent')}</span>
        {tiktok ? <span aria-hidden="true">{t('loyalty.tiers.columns.tiktokBatch')}</span> : <><span aria-hidden="true">{t('loyalty.tiers.columns.minSpend')}</span><span aria-hidden="true">{t('loyalty.tiers.columns.maxDiscount')}</span></>}
        <span />
        {rows.map((row, i) => {
          const linked = tiktok && row.batchTitle ? batchFor(batches, row) : null
          const missing = tiktok && row.batchTitle && !batches.some(b => sameText(b.title, row.batchTitle))
          return <div key={i} className={styles.row}>
            <input aria-label={t('loyalty.tiers.aria.tierName', { index: i + 1 })} value={row.name} maxLength={60} required onChange={e => update(i, 'name', e.target.value)} />
            <input aria-label={t('loyalty.tiers.aria.tierPoints', { index: i + 1 })} type="number" min="1" step="1" value={row.requiredPoints} required onChange={e => update(i, 'requiredPoints', e.target.value)} />
            <input aria-label={t('loyalty.tiers.aria.tierPercent', { index: i + 1 })} type="number" min="1" max="100" step="1" value={row.discountPercent} required onChange={e => update(i, 'discountPercent', e.target.value)} />
            {!tiktok && <>
              <input aria-label={t('loyalty.tiers.aria.tierMinSpend', { index: i + 1 })} type="number" min="0" step="1000" placeholder={t('loyalty.tiers.placeholders.noMin')} value={row.minOrderAmount} onChange={e => update(i, 'minOrderAmount', e.target.value)} />
              <input aria-label={t('loyalty.tiers.aria.tierMaxDiscount', { index: i + 1 })} type="number" min="0" step="1000" placeholder={t('loyalty.tiers.placeholders.noCap')} value={row.maxDiscountAmount} onChange={e => update(i, 'maxDiscountAmount', e.target.value)} />
            </>}
            {tiktok && <select aria-label={t('loyalty.tiers.aria.tierBatch', { index: i + 1 })} value={row.batchTitle} onChange={e => update(i, 'batchTitle', e.target.value)}
              aria-invalid={Boolean(row.batchTitle) && !linked} title={linked ? batchLabel(linked) : undefined}>
              <option value="">{t('loyalty.tiers.placeholders.chooseBatch')}</option>
              {missing && <option value={row.batchTitle}>{t('loyalty.tiers.placeholders.noOngoingCodesSuffix', { title: row.batchTitle })}</option>}
              {batches.map((b, j) => <option key={j} value={b.title}>{batchLabel(b)}</option>)}
            </select>}
            <Button type="button" variant="ghost" size="icon" aria-label={t('loyalty.tiers.aria.removeTier', { index: i + 1 })} onClick={() => setRows(current => current.filter((_, j) => j !== i))}><Trash2 size={16} aria-hidden="true" /></Button>
          </div>
        })}
      </div>}
      {tiktok && shop.tiers.some(tier => tier.tiktokBatchTitle) && <ul className={styles.usage} aria-label={t('loyalty.tiers.aria.savedTiktokTiers')}>
        {shop.tiers.filter(tier => tier.tiktokBatchTitle).map(tier => <li key={tier.campaignId}>
          {t('loyalty.tiers.usageLine', {
            name: tier.name,
            available: tier.availableQuantity,
            quantity: tier.quantity,
            batchTitle: tier.tiktokBatchTitle,
            endsAt: dateTime(tier.endsAt),
          })}
        </li>)}
      </ul>}
      {!rows.length && <p className={portal.note}>{t('loyalty.tiers.emptyNote')}</p>}
      <Feedback value={validation ? { error: true, message: validation } : action.feedback} />
      <div className={portal.actions}>
        <Button type="button" variant="outline" disabled={rows.length >= MAX_TIERS} onClick={() => setRows(current => [...current, toRow({})])}><Plus size={16} aria-hidden="true" />{t('loyalty.tiers.addTier')}</Button>
        <Button type="submit" disabled={action.busy}>{action.busy ? t('loyalty.tiers.saving') : t('loyalty.tiers.saveTiers')}</Button>
      </div>
    </form>
  </section>
}
