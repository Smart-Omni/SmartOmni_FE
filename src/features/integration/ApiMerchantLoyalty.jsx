import underline from '@/shared/ui/underline-fields.module.css'
import { StatusBadge } from '@/shared/ui/status-badge'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Pencil, Plus, RefreshCw, Search, Ticket, Users, X } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { DataTable, Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import styles from '@/features/portal/OwnerWorkspace.module.css'
import { loyaltyApi } from '@/services/api/loyalty'
import { shopeeApi } from '@/services/api/shopee'
import { tiktokApi } from '@/services/api/tiktok'
import { useI18n } from '@/shared/i18n'
import { dateTime, money, useApiAction } from './apiHelpers'
import { LoyaltyResource } from './LoyaltyResults'
import { useApiResource } from './useApiResource'
import { LoyaltyTierSetup } from './LoyaltyTierSetup'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { Pagination } from '@/shared/ui/pagination'
import { LoadingState } from '@/shared/ui/loading-state'
import WorkspaceFilter from './WorkspaceFilter'
import css from './ApiMerchantLoyalty.module.css'
import MerchantVoucherRequests from './MerchantVoucherRequests'

const campaignStatuses = ['draft', 'active', 'paused', 'closed']

export default function ApiMerchantLoyalty({ results }) {
  return results ? <MerchantVoucherRequests /> : <MerchantCampaigns />
}

function campaignStatusLabel(status, pick) {
  const labels = { draft: ['Nháp', 'Draft'], active: ['Đang hoạt động', 'Active'], paused: ['Tạm dừng', 'Paused'], closed: ['Đã kết thúc', 'Closed'] }
  return labels[status] ? pick(...labels[status]) : status
}

function MerchantCampaigns() {
  const { t, pick, locale } = useI18n()
  const campaigns = useApiResource(loyaltyApi.campaigns)
  const [editor, setEditor] = useState(null)
  const [feedback, setFeedback] = useState(null)
  const [tab, setTab] = useState('campaigns')
  const [query, setQuery] = useState('')
  const [platform, setPlatform] = useState('ALL')
  const [status, setStatus] = useState('ALL')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const editorFocus = useRef(null)
  const newCampaignButton = useRef(null)
  const items = campaigns.data || []
  const filtered = items.filter(item => (platform === 'ALL' || item.platform === platform)
    && (status === 'ALL' || item.status === status)
    && `${item.name} ${item.shopName || ''}`.toLocaleLowerCase(locale).includes(query.trim().toLocaleLowerCase(locale)))
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, pageCount)
  const visibleCampaigns = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)
  const count = value => new Intl.NumberFormat(locale).format(value)
  const unavailable = campaigns.loading || Boolean(campaigns.error)
  const openEditor = campaign => { editorFocus.current = document.activeElement; setTab('campaigns'); setFeedback(null); setEditor(campaign) }

  return <section className={css.workspace}>
    <header className={css.header}>
      <h1>{t('portal.nav.items.voucherCampaigns')}</h1>
      <div className={css.actions}>
        <Button className={css.iconButton} variant="outline" size="icon" aria-label={pick('Làm mới chiến dịch', 'Refresh campaigns')} disabled={campaigns.loading} onClick={campaigns.reload}><RefreshCw size={16} /></Button>
        <Button asChild variant="outline"><Link to="/merchant/voucher-results">{t('loyalty.merchant.viewVoucherRequests')}<ArrowUpRight size={14} /></Link></Button>
        <Button ref={newCampaignButton} onClick={() => openEditor({})} disabled={Boolean(editor)}><Plus size={16} />{t('loyalty.merchant.newCampaign')}</Button>
      </div>
    </header>
    <div className={css.metrics} aria-label={pick('Thống kê chiến dịch', 'Campaign statistics')}>
      {[
        [pick('Tổng chiến dịch', 'Total campaigns'), items.length, 'blue'],
        [pick('Đang hoạt động', 'Active campaigns'), items.filter(item => item.status === 'active').length, 'green'],
        [pick('Voucher còn lại', 'Available vouchers'), items.reduce((sum, item) => sum + Number(item.availableQuantity || 0), 0), 'purple'],
      ].map(([label, value, tone]) => <div key={label}><span>{label}</span><strong data-tone={tone}>{unavailable ? '—' : count(value)}</strong></div>)}
    </div>
    <nav className={css.tabs} role="tablist" aria-label={pick('Quản lý voucher', 'Voucher management')}>
      <button type="button" role="tab" data-liquid-glass-tab="" data-gradient-rim={tab === 'campaigns' ? '' : undefined} aria-selected={tab === 'campaigns'} onClick={() => setTab('campaigns')}><Ticket size={16} />{pick('Chiến dịch', 'Campaigns')}</button>
      <button type="button" role="tab" data-liquid-glass-tab="" data-gradient-rim={tab === 'tiers' ? '' : undefined} aria-selected={tab === 'tiers'} onClick={() => setTab('tiers')}><Users size={16} />{pick('Hạng thành viên', 'Loyalty tiers')}</button>
    </nav>
    <div className={css.feedback}><Feedback value={feedback} /></div>
    {tab === 'tiers' ? <div className={css.tierSetup}><LoyaltyTierSetup compact saved={campaigns.reload} /></div> : <>
      <div className={css.toolbar}>
        <div className={css.search}><Search size={16} /><input type="search" aria-label={pick('Tìm chiến dịch', 'Search campaigns')} placeholder={pick('Tìm chiến dịch hoặc gian hàng...', 'Search campaign or shop...')} value={query} onChange={event => { setQuery(event.target.value); setPage(1) }} /></div>
        <WorkspaceFilter label={pick('Trạng thái chiến dịch', 'Campaign status')} value={status} onChange={value => { setStatus(value); setPage(1) }} options={[
          { value: 'ALL', label: pick('Tất cả trạng thái', 'All statuses') },
          ...campaignStatuses.map(value => ({ value, label: campaignStatusLabel(value, pick) })),
        ]} />
        <WorkspaceFilter label={pick('Sàn chiến dịch', 'Campaign marketplace')} value={platform} onChange={value => { setPlatform(value); setPage(1) }} options={[
          { value: 'ALL', label: pick('Tất cả sàn', 'All marketplaces') },
          { value: 'shopee', label: 'Shopee', icon: <MarketplaceLogo marketplace="shopee" size={16} decorative /> },
          { value: 'tiktok_shop', label: 'TikTok Shop', icon: <MarketplaceLogo marketplace="tiktok" size={16} decorative /> },
        ]} />
      </div>
      {campaigns.loading ? <LoadingState title={t('loyalty.resource.loading')} /> : <LoyaltyResource resource={campaigns}>{() => <>
        <div className={css.campaignTable}>
        <DataTable label={t('loyalty.merchant.tableLabel')} headings={[
          t('loyalty.merchant.headings.campaign'),
          t('loyalty.merchant.headings.discount'),
          t('loyalty.merchant.headings.requiredPoints'),
          t('loyalty.merchant.headings.remaining'),
          t('loyalty.merchant.headings.status'),
          t('loyalty.merchant.headings.ends'),
          t('loyalty.merchant.headings.edit'),
        ]}>
          {visibleCampaigns.map(item => <tr key={item.id}>
            <th scope="row"><span>{item.name}</span><p className={css.channelName}><MarketplaceLogo marketplace={item.platform === 'shopee' ? 'shopee' : 'tiktok'} size={14} decorative />{item.shopName || item.platform}</p></th>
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
            <td><StatusBadge status={item.status}>{campaignStatusLabel(item.status, pick)}</StatusBadge></td><td>{dateTime(item.endsAt)}</td>
            <td><Button className={css.editButton} variant="ghost" size="icon-sm" aria-label={t('loyalty.merchant.editCampaign')} title={t('loyalty.merchant.editCampaign')} disabled={Boolean(editor)} onClick={() => openEditor(item)}><Pencil size={15} aria-hidden="true" /></Button></td>
          </tr>)}
          {!visibleCampaigns.length && <tr><td colSpan={7} className={css.emptyCell}>{items.length ? pick('Không có chiến dịch phù hợp bộ lọc.', 'No campaigns match these filters.') : t('loyalty.merchant.noCampaigns')}</td></tr>}
        </DataTable>
        </div>
        <footer className={css.footer}>
          <span>{pick('Hiển thị', 'Showing')} {filtered.length ? count((safePage - 1) * pageSize + 1) : '0'}–{count(Math.min(safePage * pageSize, filtered.length))} / {count(filtered.length)}</span>
          <Pagination page={safePage} pageCount={pageCount} onPageChange={setPage} label={pick('Phân trang chiến dịch', 'Campaign pagination')} previousLabel={t('orders.common.previousPage')} nextLabel={t('orders.common.nextPage')} pageLabel={number => t('orders.common.pageNumber', { page: number })} />
          <div className={css.pageSize}><span>{pick('Mỗi trang', 'Per page')}</span><WorkspaceFilter label={pick('Số chiến dịch mỗi trang', 'Campaigns per page')} value={String(pageSize)} onChange={value => { setPageSize(Number(value)); setPage(1) }} options={[10, 20, 50].map(size => ({ value: String(size), label: String(size) }))} /></div>
        </footer>
      </>}</LoyaltyResource>}
    </>}
    {editor && <CampaignEditor campaign={editor} close={() => setEditor(null)} restoreFocus={() => (editorFocus.current?.isConnected ? editorFocus.current : newCampaignButton.current)?.focus()} saved={() => {
      setFeedback({ message: editor.id ? t('loyalty.merchant.campaignUpdated') : t('loyalty.merchant.campaignCreated') })
      setEditor(null)
      campaigns.reload()
    }} />}
  </section>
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

function CampaignEditor({ campaign, close, saved, restoreFocus }) {
  const { t, pick } = useI18n()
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

  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}><DialogContent className={`${css.editor} ${underline.fields}`} showCloseButton={false} onCloseAutoFocus={event => { event.preventDefault(); restoreFocus() }}>
    <header className={css.editorHeader}><div><DialogTitle asChild><h2>{campaign.id ? t('loyalty.merchant.editor.editTitle') : t('loyalty.merchant.editor.newTitle')}</h2></DialogTitle><DialogDescription className="sr-only">{t('loyalty.merchant.campaignsTitle')}</DialogDescription></div><button type="button" className={css.close} aria-label={pick('Đóng form chiến dịch', 'Close campaign form')} disabled={action.busy} onClick={close}><X size={18} /></button></header>
    <form className={css.editorForm} onSubmit={submit}>
      {campaign.id ? <p>{t('loyalty.merchant.editor.shopLabel', { shop: campaign.shopName || campaign.platform })}</p> : <ConnectedShop onPlatformChange={handleShopChange} />}
      <label className={`${styles.field} ${css.fullField}`}>{t('loyalty.merchant.editor.campaignName')}<input name="name" defaultValue={campaign.name} required /></label>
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
        {campaignStatuses.map(status => <option key={status} value={status}>{campaignStatusLabel(status, pick)}</option>)}
      </select></label>
      <label className={styles.field}>{t('loyalty.merchant.editor.startsLocalTime')}<input name="startsAt" type="datetime-local" step="1" defaultValue={toLocalInput(campaign.startsAt)} required /></label>
      <label className={styles.field}>{t('loyalty.merchant.editor.endsLocalTime')}<input name="endsAt" type="datetime-local" step="1" defaultValue={toLocalInput(campaign.endsAt)} required /></label>
      <Feedback value={validation ? { error: true, message: validation } : action.feedback} />
      <div className={css.editorActions}>
        <Button type="submit" disabled={action.busy}>{action.busy ? t('loyalty.merchant.editor.saving') : t('loyalty.merchant.editor.saveCampaign')}</Button>
      </div>
    </form>
  </DialogContent></Dialog>
}

function ConnectedShop({ onPlatformChange }) {
  const { t, pick } = useI18n()
  const tiktok = useApiResource(tiktokApi.connection)
  const shopee = useApiResource(shopeeApi.connection)
  const [selected, setSelected] = useState('')
  const shops = [[tiktok.data, 'TikTok Shop', 'tiktok_shop'], [shopee.data, 'Shopee', 'shopee']].filter(([shop]) => shop?.status === 'CONNECTED' && shop.id)
  const selectedEntry = shops.find(([shop]) => String(shop.id) === selected)
  return <>
    <label className={`${styles.field} ${css.fullField}`}>{t('loyalty.merchant.editor.connectedShop')}<select name="connectionId" required value={selected} onChange={event => {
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
    {selectedEntry?.[2] === 'shopee' && <details className={css.guide}><summary>{pick('Hướng dẫn Shopee', 'Shopee guide')}</summary><p>{t('loyalty.merchant.editor.shopeeNote')}</p></details>}
  </>
}
