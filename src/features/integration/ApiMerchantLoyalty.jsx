import { StatusBadge } from '@/shared/ui/status-badge'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/shared/ui/button'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import styles from '@/features/portal/OwnerWorkspace.module.css'
import { loyaltyApi } from '@/services/api/loyalty'
import { shopeeApi } from '@/services/api/shopee'
import { tiktokApi } from '@/services/api/tiktok'
import { useI18n } from '@/shared/i18n'
import { dateTime, money, useApiAction } from './apiHelpers'
import { LoyaltyResource, LoyaltyResults } from './LoyaltyResults'
import { useApiResource } from './useApiResource'
import { LoyaltyTierSetup } from './LoyaltyTierSetup'

const campaignStatuses = ['draft', 'active', 'paused', 'closed']

export default function ApiMerchantLoyalty({ results }) {
  return results ? <MerchantRewards /> : <MerchantCampaigns />
}

function MerchantRewards() {
  const { t } = useI18n()
  const requests = useApiResource(loyaltyApi.rewardRequests)
  return <OwnerPanel title={t('loyalty.merchant.voucherRequestsTitle')}><LoyaltyResults resource={requests} merchant /></OwnerPanel>
}

function MerchantCampaigns() {
  const { t } = useI18n()
  const campaigns = useApiResource(loyaltyApi.campaigns)
  const [editor, setEditor] = useState(null)
  const [feedback, setFeedback] = useState(null)
  return <>
    <LoyaltyTierSetup saved={campaigns.reload} />
    <OwnerPanel title={t('loyalty.merchant.campaignsTitle')}>
      <div className={styles.actions}>
        <Button onClick={() => { setFeedback(null); setEditor({}) }} disabled={Boolean(editor)}>{t('loyalty.merchant.newCampaign')}</Button>
        <Button asChild variant="outline"><Link to="/merchant/voucher-results">{t('loyalty.merchant.viewVoucherRequests')}</Link></Button>
      </div>
      <Feedback value={feedback} />
      <LoyaltyResource resource={campaigns}>{items => items.length ?
        <DataTable label={t('loyalty.merchant.tableLabel')} headings={[
          t('loyalty.merchant.headings.campaign'),
          t('loyalty.merchant.headings.discount'),
          t('loyalty.merchant.headings.requiredPoints'),
          t('loyalty.merchant.headings.remaining'),
          t('loyalty.merchant.headings.status'),
          t('loyalty.merchant.headings.ends'),
          t('loyalty.merchant.headings.edit'),
        ]}>
          {items.map(item => <tr key={item.id}>
            <th scope="row">{item.name}<p>{item.shopName || item.platform}</p></th>
            <td>
              {item.discountPercent}%
              {(item.minOrderAmount > 0 || item.maxDiscountAmount > 0) && (
                <p>
                  {item.minOrderAmount > 0 ? t('loyalty.merchant.minOrder', { amount: money(item.minOrderAmount) }) : ''}
                  {item.minOrderAmount > 0 && item.maxDiscountAmount > 0 ? ' · ' : ''}
                  {item.maxDiscountAmount > 0 ? t('loyalty.merchant.maxDiscount', { amount: money(item.maxDiscountAmount) }) : ''}
                </p>
              )}
            </td>
            <td>{item.requiredPoints}</td><td>{t('loyalty.merchant.remainingOf', { available: item.availableQuantity, total: item.quantity })}</td>
            <td><StatusBadge status={item.status}>{item.status}</StatusBadge></td><td>{dateTime(item.endsAt)}</td>
            <td><Button variant="outline" disabled={Boolean(editor)} onClick={() => { setFeedback(null); setEditor(item) }}>{t('loyalty.merchant.editCampaign')}</Button></td>
          </tr>)}
        </DataTable> : <p>{t('loyalty.merchant.noCampaigns')}</p>}</LoyaltyResource>
    </OwnerPanel>
    {editor && <CampaignEditor campaign={editor} close={() => setEditor(null)} saved={() => {
      setFeedback({ message: editor.id ? t('loyalty.merchant.campaignUpdated') : t('loyalty.merchant.campaignCreated') })
      setEditor(null)
      campaigns.reload()
    }} />}
  </>
}

function toLocalInput(value) {
  if (!value) return ''
  const date = parseDate(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 19)
}

function parseDate(value) {
  return new Date(typeof value === 'number' ? value * 1000 : value)
}

function campaignDate(input, previous) {
  const localTime = input.length === 16 ? input + ':00' : input
  return previous && localTime === toLocalInput(previous) ? parseDate(previous) : new Date(input)
}

function CampaignEditor({ campaign, close, saved }) {
  const { t } = useI18n()
  const [selectedPlatform, setSelectedPlatform] = useState(campaign.platform || '')
  const [mode, setMode] = useState(
    campaign.provisioningMode || (campaign.platform === 'shopee' ? 'api' : 'import'),
  )
  const [validation, setValidation] = useState('')
  const action = useApiAction()
  const isShopee = selectedPlatform === 'shopee'

  function handleShopChange(platform) {
    setSelectedPlatform(platform)
    if (platform === 'shopee') setMode('api')
    else if (platform === 'tiktok_shop') setMode('import')
  }

  function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const name = fields.get('name').trim()
    const startsAt = campaignDate(fields.get('startsAt'), campaign.startsAt)
    const endsAt = campaignDate(fields.get('endsAt'), campaign.endsAt)
    if (!name || !(endsAt > startsAt)) {
      setValidation(!name ? t('loyalty.merchant.editor.validationName') : t('loyalty.merchant.editor.validationDates'))
      return
    }
    const minOrderRaw = isShopee ? String(fields.get('minOrderAmount') || '').trim() : ''
    const maxDiscountRaw = isShopee ? String(fields.get('maxDiscountAmount') || '').trim() : ''
    setValidation('')
    const body = {
      name,
      discountPercent: fields.get('discountPercent'),
      requiredPoints: fields.get('requiredPoints'),
      quantity: Number(fields.get('quantity')),
      provisioningMode: mode,
      externalCouponId: mode === 'import' ? fields.get('externalCouponId').trim() : '',
      ...(minOrderRaw !== '' ? { minOrderAmount: Number(minOrderRaw) } : {}),
      ...(maxDiscountRaw !== '' ? { maxDiscountAmount: Number(maxDiscountRaw) } : {}),
      status: fields.get('status'),
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
    }
    void action.run(
      () => campaign.id ? loyaltyApi.updateCampaign(campaign.id, body) : loyaltyApi.createCampaign({ ...body, connectionId: fields.get('connectionId') }),
      t('loyalty.merchant.editor.saved'),
      saved,
    )
  }

  return <OwnerPanel title={campaign.id ? t('loyalty.merchant.editor.editTitle') : t('loyalty.merchant.editor.newTitle')}>
    <form className={styles.form} onSubmit={submit}>
      {campaign.id ? <p>{t('loyalty.merchant.editor.shopLabel', { shop: campaign.shopName || campaign.platform })}</p> : <ConnectedShop onPlatformChange={handleShopChange} />}
      <label className={styles.field}>{t('loyalty.merchant.editor.campaignName')}<input name="name" defaultValue={campaign.name} required /></label>
      <label className={styles.field}>{t('loyalty.merchant.editor.discountPercent')}<input name="discountPercent" type="number" min={isShopee ? '1' : '0.01'} max="100" step={isShopee ? '1' : '0.01'} defaultValue={campaign.discountPercent} required /></label>
      {isShopee && <>
        <label className={styles.field}>{t('loyalty.merchant.editor.minSpend')}<input name="minOrderAmount" type="number" min="0" step="1000" placeholder={t('loyalty.merchant.editor.minSpendPlaceholder')} defaultValue={campaign.minOrderAmount ?? ''} /></label>
        <label className={styles.field}>{t('loyalty.merchant.editor.maxDiscount')}<input name="maxDiscountAmount" type="number" min="0" step="1000" placeholder={t('loyalty.merchant.editor.maxDiscountPlaceholder')} defaultValue={campaign.maxDiscountAmount ?? ''} /></label>
      </>}
      <label className={styles.field}>{t('loyalty.merchant.editor.requiredPoints')}<input name="requiredPoints" type="number" min="1" step="1" defaultValue={campaign.requiredPoints} required /></label>
      <label className={styles.field}>{t('loyalty.merchant.editor.voucherQuantity')}<input name="quantity" type="number" min={Math.max(1, campaign.reservedCount || 0)} max="2147483647" step="1" defaultValue={campaign.quantity} required /></label>
      <label className={styles.field}>{t('loyalty.merchant.editor.voucherSource')}<select value={mode} disabled={Boolean(selectedPlatform)} onChange={event => setMode(event.target.value)}>
        <option value="import">{t('loyalty.merchant.editor.sourceImport')}</option><option value="api">{t('loyalty.merchant.editor.sourceApi')}</option>
      </select></label>
      {mode === 'import' && <label className={styles.field}>{t('loyalty.merchant.editor.marketplaceCouponId')}<input name="externalCouponId" defaultValue={campaign.externalCouponId || ''} /></label>}
      <label className={styles.field}>{t('loyalty.merchant.editor.status')}<select name="status" defaultValue={campaign.status || 'draft'}>
        {campaignStatuses.map(status => <option key={status} value={status}>{status}</option>)}
      </select></label>
      <label className={styles.field}>{t('loyalty.merchant.editor.startsLocalTime')}<input name="startsAt" type="datetime-local" step="1" defaultValue={toLocalInput(campaign.startsAt)} required /></label>
      <label className={styles.field}>{t('loyalty.merchant.editor.endsLocalTime')}<input name="endsAt" type="datetime-local" step="1" defaultValue={toLocalInput(campaign.endsAt)} required /></label>
      <Feedback value={validation ? { error: true, message: validation } : action.feedback} />
      <div className={styles.actions}>
        <Button type="submit" disabled={action.busy}>{action.busy ? t('loyalty.merchant.editor.saving') : t('loyalty.merchant.editor.saveCampaign')}</Button>
        <Button type="button" variant="outline" disabled={action.busy} onClick={close}>{t('loyalty.merchant.editor.cancel')}</Button>
      </div>
    </form>
  </OwnerPanel>
}

function ConnectedShop({ onPlatformChange }) {
  const { t } = useI18n()
  const tiktok = useApiResource(tiktokApi.connection)
  const shopee = useApiResource(shopeeApi.connection)
  const [selected, setSelected] = useState('')
  const shops = [[tiktok.data, 'TikTok Shop', 'tiktok_shop'], [shopee.data, 'Shopee', 'shopee']].filter(([shop]) => shop?.status === 'CONNECTED' && shop.id)
  const selectedEntry = shops.find(([shop]) => String(shop.id) === selected)
  return <>
    <label className={styles.field}>{t('loyalty.merchant.editor.connectedShop')}<select name="connectionId" required value={selected} onChange={event => {
      const value = event.target.value
      setSelected(value)
      const match = shops.find(([shop]) => String(shop.id) === value)
      onPlatformChange?.(match?.[2] || '')
    }}>
      <option value="">{t('loyalty.merchant.editor.selectConnectedShop')}</option>
      {shops.map(([shop, platform]) => <option key={shop.id} value={shop.id}>{platform} · {shop.shopName || shop.shopId}</option>)}
    </select></label>
    {(tiktok.loading || shopee.loading) && <p role="status">{t('loyalty.merchant.editor.loadingShops')}</p>}
    {tiktok.error && <LoyaltyResource resource={tiktok} />}
    {shopee.error && <LoyaltyResource resource={shopee} />}
    {!tiktok.loading && !shopee.loading && !tiktok.error && !shopee.error && !shops.length &&
      <p>{t('loyalty.merchant.editor.noShopsBefore')}<Link to="/merchant/shops">{t('loyalty.merchant.editor.shopConnectionsLink')}</Link>{t('loyalty.merchant.editor.noShopsAfter')}</p>}
    {selectedEntry?.[2] === 'shopee' && <p className={styles.note}>{t('loyalty.merchant.editor.shopeeNote')}</p>}
  </>
}
