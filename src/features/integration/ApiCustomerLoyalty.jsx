import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Award } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { loyaltyApi } from '@/services/api/loyalty'
import { useI18n } from '@/shared/i18n'
import { dateTime, money, newIdempotencyKey } from './apiHelpers'
import { ConfirmationDialog } from './ConfirmationDialog'
import { LoyaltyResource, LoyaltyResults } from './LoyaltyResults'
import { useApiResource } from './useApiResource'
import { Progress, ClaimOrderForm } from './LoyaltyProgress'
import layout from './CustomerWorkspace.module.css'

export default function ApiCustomerLoyalty() {
  const { t, pick } = useI18n()
  const [params, setParams] = useSearchParams()
  const [benefitsOpen, setBenefitsOpen] = useState(false)
  const profile = useApiResource(loyaltyApi.profile)
  const tab = ['history', 'wallet'].includes(params.get('tab')) ? params.get('tab') : 'vouchers'
  const tabs = [['vouchers', pick('Voucher & ưu đãi', 'Vouchers & rewards')], ['wallet', pick('Voucher của tôi', 'My vouchers')], ['history', pick('Lịch sử tích điểm', 'Points history')]]
  function select(value) {
    setParams(previous => { const next = new URLSearchParams(previous); next.set('tab', value); return next })
  }
  return <div className={layout.workspace}>
    <header className={layout.heading}><h1>{t('portal.nav.items.memberRewards')}</h1></header>
    <LoyaltyResource resource={profile}>{data => <div className={layout.overview}>
      <section className={layout.memberCard} aria-label={t('loyalty.customer.currentTier')}>
        <span className={layout.cardBrand}>SMARTOMNI <Award size={22} aria-hidden="true" /></span>
        <strong>{data.tier || pick('Thành viên', 'Member')}</strong>
        <span>{t('loyalty.customer.totalPoints')} <b>{new Intl.NumberFormat().format(data.totalPoints || 0)}</b></span>
      </section>
      <section className={layout.progress} aria-label={t('loyalty.progress.pointsTitle')}>
        <Progress profile={data} reload={profile.reload} compact benefitsOpen={benefitsOpen} onBenefitsToggle={setBenefitsOpen} />
      </section>
    </div>}</LoyaltyResource>
    <details className={layout.claim}><summary>{t('loyalty.progress.earnTitle')}</summary><ClaimOrderForm claimed={profile.reload} /></details>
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
      {tab === 'history' ? <ClaimHistory /> : <CustomerRewards profile={profile} wallet={tab === 'wallet'} />}
    </div>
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

function CustomerRewards({ profile, wallet }) {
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

  return <>
    {!wallet && <OwnerPanel title={t('loyalty.customer.availableCampaignsTitle')}>
      <Feedback value={feedback} />
      <LoyaltyResource resource={profile}>{data => <p>{t('loyalty.customer.availablePoints', { points: data.totalPoints })}</p>}</LoyaltyResource>
      <LoyaltyResource resource={campaigns}>{items => items.length ?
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
