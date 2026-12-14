import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Award, Diamond, Shield, Sparkles } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { loyaltyApi } from '@/services/api/loyalty'
import { useI18n } from '@/shared/i18n'
import { dateTime, money, newIdempotencyKey } from './apiHelpers'
import { EmailVerificationDialog, MemberIdentity } from './CustomerIdentity'
import { ConfirmationDialog } from './ConfirmationDialog'
import { LoyaltyResource, LoyaltyResults } from './LoyaltyResults'
import { useApiResource } from './useApiResource'
import { Progress, TierRewards, ClaimOrderForm } from './LoyaltyProgress'
import WorkspaceFilter from './WorkspaceFilter'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { channelLabel } from '@/services/api/storefront'
import layout from './CustomerWorkspace.module.css'

export default function ApiCustomerLoyalty() {
  const { t, pick } = useI18n()
  const [params, setParams] = useSearchParams()
  const [platformId, setPlatformId] = useState('')
  const [verifying, setVerifying] = useState(false)
  const profile = useApiResource(loyaltyApi.profile)
  const platforms = profile.data?.platforms || []
  const current = platforms.find(item => String(item.connectionId) === platformId) || platforms[0]
  const tab = ['history', 'wallet'].includes(params.get('tab')) ? params.get('tab') : 'vouchers'
  const tabs = [['vouchers', pick('Voucher & ưu đãi', 'Vouchers & rewards')], ['wallet', pick('Voucher của tôi', 'My vouchers')], ['history', pick('Lịch sử tích điểm', 'Points history')]]
  function select(value) {
    setParams(previous => { const next = new URLSearchParams(previous); next.set('tab', value); return next })
  }
  return <div className={layout.workspace}>
    <header className={layout.heading}><h1>{t('portal.nav.items.memberRewards')}</h1>
      {platforms.length > 0 && <WorkspaceFilter label={t('loyalty.progress.chooseMarketplace')} value={String(current.connectionId)} onChange={setPlatformId}
        options={platforms.map(item => ({ value: String(item.connectionId), label: [channelLabel(item.platform), platforms.filter(p => p.platform === item.platform).length > 1 ? item.shopName : ''].filter(Boolean).join(' · '), icon: <MarketplaceLogo marketplace={item.platform === 'shopee' ? 'shopee' : 'tiktok'} size={16} decorative /> }))} />}
    </header>
    <div className={layout.dashboard}>
      <aside className={layout.memberSummary}>
        <LoyaltyResource resource={profile}>{data => <>
          <MemberCard tier={resolveActiveTier(current, data)} current />
          <Progress profile={data} reload={profile.reload} platformId={current?.connectionId} summaryOnly />
          <MemberIdentity profile={data} reload={profile.reload} verify={() => setVerifying(true)} />
        </>}</LoyaltyResource>
      </aside>
      <div className={layout.mainColumn}>
        <section className={layout.claimBox} aria-labelledby="claim-heading"><h2 id="claim-heading">{t('loyalty.progress.earnTitle')}</h2><ClaimOrderForm claimed={profile.reload} unverified={() => setVerifying(true)} compact platform={current?.platform} /></section>
    <div className={layout.tabs} role="tablist" aria-label={t('portal.nav.items.memberRewards')}>
      {tabs.map(([key, label]) => <button key={key} type="button" role="tab" id={`rewards-${key}-tab`}
        aria-selected={tab === key} aria-controls="rewards-panel" tabIndex={tab === key ? 0 : -1}
        onClick={() => select(key)} onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
          event.preventDefault()
          const index = tabs.findIndex(([key]) => key === tab)
          const next = tabs[event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length][0]
          select(next)
          document.getElementById(`rewards-${next}-tab`)?.focus()
        }}>{label}</button>)}
    </div>
    <div id="rewards-panel" role="tabpanel" aria-labelledby={`rewards-${tab}-tab`} className={layout.panel}>
      {tab === 'history' ? <ClaimHistory /> : <>
        {tab === 'vouchers' && current && <section><h2>{pick('Quyền lợi theo hạng', 'Tier benefits')}</h2><TierRewards platform={current} reload={profile.reload} /></section>}
        <CustomerRewards profile={profile} wallet={tab === 'wallet'} platform={current} />
      </>}
    </div>
      </div>
    </div>
    <section className={layout.collection}><h2>{pick('Bộ sưu tập thẻ thành viên', 'Membership card collection')}</h2>
      <div className={layout.cards}>{['Standard', 'Gold', 'Platinum', 'Diamond'].map(tier => <MemberCard key={tier} tier={tier} />)}</div>
    </section>
    {verifying && <EmailVerificationDialog close={() => setVerifying(false)} done={() => { setVerifying(false); profile.reload() }} />}
  </div>
}

function resolveActiveTier(platform, profile) {
  const raw = platform
    ? (platform.milestones?.length && !platform.milestones.some(item => item.reached) ? '' : (platform.currentTier || platform.tier))
    : profile?.tier
  const clean = String(raw || '').trim()
  if (!clean || ['thanh vien', 'member', 'standard'].includes(clean.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase())) {
    return 'Standard'
  }
  return clean
}

function MemberCard({ tier, current = false }) {
  const { pick } = useI18n()
  const name = tier || 'Standard'
  const normalized = String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  const style = normalized.includes('diamond') || normalized.includes('kim cuong')
    ? 'diamond'
    : normalized.includes('platinum') || normalized.includes('bach kim') || normalized.includes('silver') || normalized.includes('bac')
      ? 'platinum'
      : normalized.includes('gold') || normalized.includes('vang')
        ? 'gold'
        : 'standard'
  const Icon = style === 'diamond' ? Diamond : style === 'platinum' ? Sparkles : style === 'gold' ? Award : Shield
  return <div className={`${layout.memberCard} ${layout[style]}`} aria-label={`${name} ${pick('thẻ thành viên', 'membership card')}`}>
    <span className={layout.cardBrand}>SMARTOMNI <Icon size={24} aria-hidden="true" /></span>
    <strong>{name}</strong><span>{current ? pick('HẠNG HIỆN TẠI', 'CURRENT TIER') : pick('THẺ THÀNH VIÊN', 'MEMBERSHIP CARD')}</span>
  </div>
}

function ClaimHistory() {
  const { t } = useI18n()
  const claims = useApiResource(loyaltyApi.claims)
  return <OwnerPanel title={t('loyalty.customer.claimedOrdersTitle')}>
    <LoyaltyResource resource={claims}>{items => items.length ?
      <DataTable label={t('loyalty.customer.claimedOrdersTitle')} headings={[
        t('loyalty.customer.claimedHeadings.orderId'),
        t('loyalty.customer.claimedHeadings.eligibleAmount'),
        t('loyalty.customer.claimedHeadings.pointsEarned'),
        t('loyalty.customer.claimedHeadings.claimedAt'),
      ]}>
        {items.map(item => <tr key={item.id}>
          <th scope="row">{item.orderId}</th><td>{money(item.eligibleAmountVnd)}</td>
          <td>{item.pointsAwarded}</td><td>{dateTime(item.claimedAt)}</td>
        </tr>)}
      </DataTable> : <p>{t('loyalty.customer.noClaimedOrders')}</p>}</LoyaltyResource>
  </OwnerPanel>
}

function CustomerRewards({ profile, wallet, platform }) {
  const { t } = useI18n()
  const [, setParams] = useSearchParams()
  const selectWallet = () => setParams(previous => { const next = new URLSearchParams(previous); next.set('tab', 'wallet'); return next })
  const campaigns = useApiResource(loyaltyApi.campaigns)
  const vouchers = useApiResource(loyaltyApi.myVouchers)
  const [draft, setDraft] = useState(null)
  const [feedback, setFeedback] = useState(null)

  function review(campaign) {
    setFeedback(null)
    setDraft({ campaign, idempotencyKey: newIdempotencyKey() })
  }

  const tierIds = new Set((platform?.milestones || []).map(item => item.campaignId))
  const visibleCampaigns = campaigns.data?.filter(item => !tierIds.has(item.id) && (!platform || !item.platform || item.platform === platform.platform))
  const hasTierBenefits = Boolean(platform?.milestones?.length)
  return <>
    {!wallet && (!hasTierBenefits || campaigns.loading || campaigns.error || visibleCampaigns?.length > 0) && <OwnerPanel title={t('loyalty.customer.availableCampaignsTitle')}>
      <Feedback value={feedback} />
      <LoyaltyResource resource={profile}>{data => <p>{t('loyalty.customer.availablePoints', { points: data.totalPoints })}</p>}</LoyaltyResource>
      <LoyaltyResource resource={{ ...campaigns, data: visibleCampaigns }}>{items => items.length ?
        <DataTable label={t('loyalty.customer.availableTableLabel')} headings={[
          t('loyalty.customer.availableHeadings.campaign'),
          t('loyalty.customer.availableHeadings.discount'),
          t('loyalty.customer.availableHeadings.requiredPoints'),
          t('loyalty.customer.availableHeadings.remaining'),
          t('loyalty.customer.availableHeadings.ends'),
          t('loyalty.customer.availableHeadings.request'),
        ]}>
          {items.map(item => {
            const requested = vouchers.data?.some(voucher => voucher.campaignId === item.id && ['pending', 'issued'].includes(voucher.status))
            const eligible = profile.data && profile.data.totalPoints >= item.requiredPoints && item.availableQuantity > 0
            return <tr key={item.id}>
              <th scope="row">{item.name}<p>{item.shopName || item.platform}</p></th>
              <td>{item.discountPercent}%</td><td>{item.requiredPoints}</td><td>{item.availableQuantity}</td><td>{dateTime(item.endsAt)}</td>
              <td>{requested ? t('loyalty.customer.requested') : <Button variant="outline" disabled={!eligible || !vouchers.data}
                onClick={() => review(item)}>{t('loyalty.customer.requestVoucher')}</Button>}</td>
            </tr>
          })}
        </DataTable> : <p>{t('loyalty.customer.noActiveCampaigns')}</p>}</LoyaltyResource>
    </OwnerPanel>}
    {wallet && <OwnerPanel title={t('loyalty.customer.myVoucherRequestsTitle')}><LoyaltyResults resource={vouchers} /></OwnerPanel>}
    {draft && <ConfirmationDialog title={t('loyalty.customer.confirmTitle')}
      description={t('loyalty.customer.confirmDescription', { percent: draft.campaign.discountPercent, name: draft.campaign.name })}
      close={() => setDraft(null)} submit={() => loyaltyApi.requestReward({ campaignId: draft.campaign.id, idempotencyKey: draft.idempotencyKey })}
      done={() => {
        setDraft(null)
        setFeedback({ message: t('loyalty.customer.voucherRequestedFeedback') })
        selectWallet()
        vouchers.reload()
        campaigns.reload()
      }} />}
  </>
}
