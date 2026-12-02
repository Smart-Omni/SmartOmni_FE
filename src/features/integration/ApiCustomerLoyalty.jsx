import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/shared/ui/button'
import { DataTable, Feedback, OwnerPanel, SummaryMetrics } from '@/features/portal/components/OwnerWorkspaceUI'
import styles from '@/features/portal/OwnerWorkspace.module.css'
import { loyaltyApi } from '@/services/api/loyalty'
import { useI18n } from '@/shared/i18n'
import { dateTime, money, newIdempotencyKey } from './apiHelpers'
import { ConfirmationDialog } from './ConfirmationDialog'
import { LoyaltyResource, LoyaltyResults } from './LoyaltyResults'
import { useApiResource } from './useApiResource'
import { LoyaltyProgressPage } from './LoyaltyProgress'

export default function ApiCustomerLoyalty({ screen }) {
  if (screen === '/customer/loyalty') return <LoyaltyProgressPage />
  if (screen === '/customer/history') return <ClaimHistory />
  if (screen === '/customer/vouchers') return <CustomerRewards />
  return <Membership />
}

function Membership() {
  const { t } = useI18n()
  const profile = useApiResource(loyaltyApi.profile)
  return <OwnerPanel title={t('loyalty.customer.balanceTitle')}>
    <LoyaltyResource resource={profile}>{data => <>
      <SummaryMetrics items={[
        [t('loyalty.customer.totalPoints'), data.totalPoints],
        [t('loyalty.customer.currentTier'), data.tier],
        ...(data.nextTier ? [[t('loyalty.customer.pointsToNextTier', { tier: data.nextTier }), data.pointsToNextTier]] : []),
      ]} />
      <div className={styles.actions}>
        <Button asChild><Link to="/customer/loyalty">{t('loyalty.customer.claimOrderPoints')}</Link></Button>
        <Button asChild variant="outline"><Link to="/customer/history">{t('loyalty.customer.viewClaimHistory')}</Link></Button>
      </div>
    </>}</LoyaltyResource>
  </OwnerPanel>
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

function CustomerRewards() {
  const { t } = useI18n()
  const profile = useApiResource(loyaltyApi.profile)
  const campaigns = useApiResource(loyaltyApi.campaigns)
  const vouchers = useApiResource(loyaltyApi.myVouchers)
  const [draft, setDraft] = useState(null)
  const [feedback, setFeedback] = useState(null)

  function review(campaign) {
    setFeedback(null)
    setDraft({ campaign, idempotencyKey: newIdempotencyKey() })
  }

  return <>
    <OwnerPanel title={t('loyalty.customer.availableCampaignsTitle')}>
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
    </OwnerPanel>
    <OwnerPanel title={t('loyalty.customer.myVoucherRequestsTitle')}><LoyaltyResults resource={vouchers} /></OwnerPanel>
    {draft && <ConfirmationDialog title={t('loyalty.customer.confirmTitle')}
      description={t('loyalty.customer.confirmDescription', { percent: draft.campaign.discountPercent, name: draft.campaign.name })}
      close={() => setDraft(null)} submit={() => loyaltyApi.requestReward({ campaignId: draft.campaign.id, idempotencyKey: draft.idempotencyKey })}
      done={() => {
        setDraft(null)
        setFeedback({ message: t('loyalty.customer.voucherRequestedFeedback') })
        vouchers.reload()
        campaigns.reload()
      }} />}
  </>
}
