import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy } from 'lucide-react'
import { StatusBadge } from '@/shared/ui/status-badge'
import { Button } from '@/shared/ui/button'
import { Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import portal from '@/features/portal/OwnerWorkspace.module.css'
import { loyaltyApi } from '@/services/api/loyalty'
import { channelLabel } from '@/services/api/storefront'
import { useI18n } from '@/shared/i18n'
import { newIdempotencyKey, useApiAction } from './apiHelpers'
import { LoyaltyResource } from './LoyaltyResults'
import { useApiResource } from './useApiResource'
import styles from './LoyaltyProgress.module.css'

const formatNumber = (value, locale = 'vi-VN') => new Intl.NumberFormat(locale).format(Number(value || 0))

/**
 * Customer loyalty page: one points wallet, and per marketplace a horizontal bar against that shop's tier milestones.
 * A reached milestone can be redeemed once for a voucher on that marketplace; points are never deducted.
 */
export function LoyaltyProgressPage() {
  const { t } = useI18n()
  const profile = useApiResource(loyaltyApi.profile)
  return <>
    <OwnerPanel title={t('loyalty.progress.pointsTitle')}>
      <LoyaltyResource resource={profile}>{data => <Progress profile={data} reload={profile.reload} />}</LoyaltyResource>
    </OwnerPanel>
    <OwnerPanel title={t('loyalty.progress.earnTitle')}>
      <ClaimOrderForm claimed={profile.reload} />
      <p className={portal.note}><Link to="/customer/history">{t('loyalty.progress.viewClaimHistory')}</Link></p>
    </OwnerPanel>
  </>
}

export function Progress({ profile, reload, compact = false, benefitsOpen, onBenefitsToggle, platformId, summaryOnly = false }) {
  const { t, locale } = useI18n()
  const platforms = profile.platforms || []
  const [selected, setSelected] = useState(platforms[0]?.connectionId)
  const current = platforms.find(item => String(item.connectionId) === String(platformId ?? selected)) || platforms[0]
  const hasPending = platforms.some(p => (p.milestones || []).some(m => m.reward?.status === 'pending'))
  const pollCount = useRef(0)

  useEffect(() => {
    if (!hasPending) {
      pollCount.current = 0
      return undefined
    }
    if (pollCount.current >= 10) return undefined
    const timer = setTimeout(() => {
      pollCount.current += 1
      reload?.()
    }, 1500)
    return () => clearTimeout(timer)
  }, [hasPending, profile, reload])
  return <div className={`${styles.progress} ${summaryOnly ? styles.summaryProgress : ''}`}>
    <p className={styles.total}><span>{t('loyalty.progress.yourPoints')}</span><strong>{formatNumber(profile.totalPoints, locale)}</strong></p>
    {!platforms.length && <p className={portal.note}>{t('loyalty.progress.noTiersNote')}</p>}
    {!summaryOnly && platforms.length > 1 && <div role="tablist" aria-label={t('loyalty.progress.chooseMarketplace')} className={styles.tabs}>
      {platforms.map(item => <button key={item.connectionId} type="button" role="tab" id={`tier-tab-${item.connectionId}`}
        aria-selected={item.connectionId === current.connectionId} aria-controls="tier-panel"
        className={item.connectionId === current.connectionId ? styles.tabActive : styles.tab}
        onClick={() => setSelected(item.connectionId)}>{channelLabel(item.platform)}</button>)}
    </div>}
    {current && <div id="tier-panel" role={!summaryOnly && platforms.length > 1 ? 'tabpanel' : undefined}
      aria-labelledby={!summaryOnly && platforms.length > 1 ? `tier-tab-${current.connectionId}` : undefined}>
      <TierBar points={profile.totalPoints} platform={current} />
      <p className={styles.next} role="status">{current.nextTier
        ? t('loyalty.progress.morePointsToTier', {
          points: formatNumber(current.pointsToNextTier, locale),
          tier: current.nextTier,
          platform: channelLabel(current.platform),
        })
        : t('loyalty.progress.reachedTopTier', { platform: channelLabel(current.platform) })}</p>
      {!summaryOnly && <details className={styles.benefits} open={compact ? benefitsOpen : true} onToggle={event => onBenefitsToggle?.(event.currentTarget.open)}><summary>{t('loyalty.progress.platformVouchersAria', { platform: channelLabel(current.platform) })}</summary>
      <ul className={styles.rewards} aria-label={t('loyalty.progress.platformVouchersAria', { platform: channelLabel(current.platform) })}>
        {current.milestones.map(milestone => <Reward key={milestone.campaignId} milestone={milestone} platform={current.platform} reload={reload} />)}
      </ul></details>}
    </div>}
  </div>
}

export function TierRewards({ platform, reload }) {
  const { t } = useI18n()
  if (!platform) return null
  return <ul className={`${styles.rewards} ${styles.visibleRewards}`} aria-label={t('loyalty.progress.platformVouchersAria', { platform: channelLabel(platform.platform) })}>
    {(platform.milestones || []).map(milestone => <Reward key={`${platform.connectionId}:${milestone.campaignId}`} milestone={milestone} platform={platform.platform} reload={reload} />)}
  </ul>
}

function TierBar({ points, platform }) {
  const { t, locale } = useI18n()
  const top = Math.max(...platform.milestones.map(m => m.requiredPoints), 1)
  const fill = Math.min(points / top, 1) * 100
  return <div className={styles.barWrap}>
    <div className={styles.bar} role="progressbar" aria-label={t('loyalty.progress.progressAria', { tier: platform.milestones.at(-1)?.name, platform: channelLabel(platform.platform) })}
      aria-valuemin={0} aria-valuemax={top} aria-valuenow={Math.min(points, top)} aria-valuetext={t('loyalty.progress.progressValueText', { points: formatNumber(points, locale), top: formatNumber(top, locale) })}>
      <div className={styles.fill} style={{ width: `${fill}%` }} />
      {platform.milestones.map(m => <span key={m.campaignId} className={m.reached ? styles.markReached : styles.mark}
        style={{ left: `${(m.requiredPoints / top) * 100}%` }} aria-hidden="true" />)}
    </div>
    <ol className={styles.labels}>
      {platform.milestones.map(m => <li key={m.campaignId} style={{ '--at': `${(m.requiredPoints / top) * 100}%` }} className={m.reached ? styles.reached : undefined}>
        <strong>{m.name}{m.reached && <Check size={13} aria-label={t('loyalty.progress.reachedAria')} />}</strong>
        <span>{t('loyalty.progress.milestoneMeta', { points: formatNumber(m.requiredPoints, locale), percent: Number(m.discountPercent) })}</span>
      </li>)}
    </ol>
  </div>
}

function Reward({ milestone, platform, reload }) {
  const { t } = useI18n()
  const action = useApiAction()
  const [copied, setCopied] = useState(false)
  const reward = milestone.reward
  const label = t('loyalty.progress.rewardLabel', {
    name: milestone.name,
    percent: Number(milestone.discountPercent),
    platform: channelLabel(platform),
  })
  async function copy() {
    try { await navigator.clipboard.writeText(reward.code); setCopied(true) } catch { setCopied(false) }
  }
  let body
  if (reward?.status === 'issued') {
    body = <span className={styles.code}><code>{reward.code}</code><Button variant="ghost" size="icon" className={styles.copyButton} onClick={copy} aria-label={t(copied ? 'loyalty.progress.copied' : 'loyalty.progress.copyCode')} title={t(copied ? 'loyalty.progress.copied' : 'loyalty.progress.copyCode')}>{copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}</Button></span>
  } else if (reward?.status === 'pending') {
    body = <span className={styles.muted}><StatusBadge tone="warning">{t('loyalty.progress.creatingVoucher')}</StatusBadge><Button variant="ghost" size="sm" onClick={reload}>{t('loyalty.progress.refresh')}</Button></span>
  } else if (!milestone.reached) {
    body = <StatusBadge tone="processing">{t('loyalty.progress.locked')}</StatusBadge>
  } else if (milestone.availableQuantity <= 0) {
    body = <StatusBadge tone="warning">{t('loyalty.progress.noVouchersLeft')}</StatusBadge>
  } else {
    body = <Button size="sm" disabled={action.busy} onClick={() => action.run(
      () => loyaltyApi.requestReward({ campaignId: milestone.campaignId, idempotencyKey: newIdempotencyKey() }),
      t('loyalty.progress.voucherRequested'), reload)}>{action.busy ? t('loyalty.progress.requesting') : reward?.status === 'failed' ? t('loyalty.progress.tryAgain') : t('loyalty.progress.getVoucher')}</Button>
  }
  return <li className={styles.reward}>
    <span>{label}{reward?.status === 'failed' && <small className={styles.failed}>{reward.failureReason ? t('loyalty.progress.lastRequestFailedWithReason', { reason: reward.failureReason }) : t('loyalty.progress.lastRequestFailed')}</small>}</span>
    {body}
    <Feedback value={action.feedback?.error ? action.feedback : null} />
  </li>
}

const knownClaimErrorCodes = new Set([
  'ORDER_NOT_FOUND',
  'ORDER_NOT_COMPLETED',
  'ORDER_ALREADY_CLAIMED',
  'PLATFORM_REQUIRED',
  'ORDER_SYNCING',
  'ORDER_HAS_APPROVED_RETURN',
  'TOO_MANY_CLAIM_ATTEMPTS',
])

function claimMessage(error, t) {
  if (error.code === 'ORDER_NOT_ELIGIBLE_YET') {
    const date = /eligible from (\d{4}-\d{2}-\d{2})/.exec(error.message)?.[1]
    return date
      ? t('loyalty.progress.claimForm.errors.ORDER_NOT_ELIGIBLE_YET_DATE', { date: date.split('-').reverse().join('/') })
      : t('loyalty.progress.claimForm.errors.ORDER_NOT_ELIGIBLE_YET')
  }
  if (knownClaimErrorCodes.has(error.code)) {
    return t(`loyalty.progress.claimForm.errors.${error.code}`)
  }
  return error.message
}

/** Claim with the order number shown on Shopee or TikTok Shop. Who placed the order is not checked. */
export function ClaimOrderForm({ claimed, unverified, compact = false, platform = '' }) {
  const { t, pick, locale } = useI18n()
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)
  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    setBusy(true); setFeedback(null)
    try {
      const result = await loyaltyApi.claim({ platformOrderId: values.get('platformOrderId').trim(), ...(values.get('platform') ? { platform: values.get('platform') } : {}) })
      setFeedback({ message: t('loyalty.progress.claimForm.earnedPoints', { points: formatNumber(result.pointsAwarded, locale) }) })
      form.reset()
      claimed?.()
    } catch (error) {
      if (error.code === 'EMAIL_NOT_VERIFIED') {
        setFeedback({ error: true, message: pick('Vui lòng xác minh email trước khi tích điểm.', 'Verify your email before claiming points.') })
        unverified?.()
      } else setFeedback({ error: true, message: claimMessage(error, t) })
    } finally { setBusy(false) }
  }
  return <form className={`${portal.form} ${compact ? styles.compactClaim : ''}`} onSubmit={submit}>
    {!compact && <p className={portal.note}>{t('loyalty.progress.claimForm.note')}</p>}
    <label className={portal.field}>{t('loyalty.progress.claimForm.orderNumber')}<input name="platformOrderId" required maxLength={64} autoComplete="off" inputMode="text" /></label>
    {compact ? <input type="hidden" name="platform" value={platform} /> : <label className={portal.field}>{t('loyalty.progress.claimForm.marketplace')}<select name="platform" defaultValue=""><option value="">{t('loyalty.progress.claimForm.detectAutomatically')}</option><option value="tiktok_shop">TikTok Shop</option><option value="shopee">Shopee</option></select></label>}
    <Feedback value={feedback} />
    <div className={portal.actions}><Button type="submit" disabled={busy}>{busy ? t('loyalty.progress.claimForm.checking') : t('loyalty.progress.claimForm.claimPoints')}</Button></div>
  </form>
}
