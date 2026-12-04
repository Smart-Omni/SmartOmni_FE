import { StatusBadge } from '@/shared/ui/status-badge'
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CalendarDays, CircleHelp, Clock3, RefreshCw, ShieldAlert, TrendingDown } from 'lucide-react'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { insightsApi } from '@/services/api/insights'
import { useI18n } from '@/shared/i18n'
import ApiOrderOutcomes from './ApiOrderOutcomes'
import MetricInfoHint from './MetricInfoHint'
import { Button } from '@/shared/ui/button'
import { LoadingState } from '@/shared/ui/loading-state'
import styles from './InsightsWorkspace.module.css'

function buildHints(t) {
  const keys = ['shopeePenalty', 'shopeeLsr', 'shopeeNfr', 'tiktokLdr', 'tiktokSfcr', 'tiktokCollection', 'dueSoon']
  return Object.fromEntries(keys.map(k => [
    k,
    {
      title: t(`insights.health.hints.${k}.title`),
      definition: t(`insights.health.hints.${k}.definition`),
      formula: t(`insights.health.hints.${k}.formula`),
      period: t(`insights.health.hints.${k}.period`),
    },
  ]))
}

function penaltyTone(points) {
  if (points == null) return null
  if (points <= 0) return 'healthy'
  if (points <= 2) return 'warning'
  return 'danger'
}

function rateTone(value, target) {
  if (value == null || Number.isNaN(Number(value))) return null
  const num = Number(value)
  const limit = Number(target || 10)
  if (num >= limit) return 'danger'
  if (num >= limit * 0.6) return 'warning'
  return 'healthy'
}

function formatVnDate(iso, locale) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString(locale, {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatEpochDay(epochSec, locale) {
  if (!epochSec) return ''
  return new Date(epochSec * 1000).toLocaleDateString(locale, {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
  })
}

export default function ApiShopHealth() {
  const { t, locale, lang, pick } = useI18n()
  const hints = useMemo(() => buildHints(t), [t])
  const [showGuide, setShowGuide] = useState(false)
  const [reloadTick, setReloadTick] = useState(0)
  const [state, setState] = useState({ loading: true, error: '', data: null })

  const number = value => new Intl.NumberFormat(locale).format(Number(value || 0))
  const percent = value => {
    if (value == null) return '—'
    const fixed = Number(value).toFixed(1)
    return `${lang === 'vi' ? fixed.replace('.', ',') : fixed}%`
  }

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    insightsApi.health(controller.signal)
      .then(data => {
        if (active) setState({ loading: false, error: '', data })
      })
      .catch(err => {
        if (active && err?.name !== 'CanceledError' && err?.code !== 'ERR_CANCELED') {
          setState(prev => ({ ...prev, loading: false, error: err?.message || t('insights.health.loadError') }))
        }
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [reloadTick, t])

  const data = state.data
  const shopee = data?.shopee
  const tiktok = data?.tiktok
  const shopeeAvailable = shopee?.state === 'AVAILABLE'
  const tiktokAvailable = tiktok?.connected && tiktok?.state !== 'UNAVAILABLE'

  return (
    <div className={`${styles.page} ${styles.shopHealthPage}`}>
      <header className={styles.pageHeading}>
        <h1>{t('portal.nav.items.shopHealth')}</h1>
        <div className={styles.headerActions}>
          <button type="button" className={styles.guideButton} aria-expanded={showGuide} aria-controls="health-guide" onClick={() => setShowGuide(value => !value)}><CircleHelp size={15} aria-hidden="true" />{pick('Hướng dẫn', 'Guide')}</button>
          <Button className={styles.refreshButton} variant="outline" size="icon-sm" aria-label={t('insights.common.refresh')} title={t('insights.common.refresh')} disabled={state.loading} onClick={() => { setState(prev => ({ ...prev, loading: true, error: '' })); setReloadTick(tick => tick + 1) }}><RefreshCw size={16} aria-hidden="true" /></Button>
        </div>
      </header>
      {showGuide && <div id="health-guide" className={styles.guide}><p>{t('insights.health.subtitle')}</p><p>{t('insights.health.periodHint')}</p><p>{t('insights.health.outcomesSubtitle')}</p></div>}

      <div className={styles.toolbar}>
        <span className={styles.dateLabel}>
          <CalendarDays size={15} />
          {data ? t('insights.health.updatedAt', { time: formatVnDate(data.updatedAt, locale) }) : t('insights.health.syncing')}
          <span>· GMT+7</span>
        </span>

      </div>

      {state.error && (
        <div className={styles.historyRangeNotice} role="alert">{state.error}</div>
      )}

      {state.loading && !data ? (
        <LoadingState title={t('insights.health.loadingSummary')} />
      ) : data && (
        <>
          <div className={styles.metricGrid}>
            <HealthMetric
              icon={ShieldAlert}
              label={t('insights.health.penaltyLabel')}
              value={shopeeAvailable && shopee.penaltyPoints != null ? t('insights.health.pointsUnit', { count: number(shopee.penaltyPoints) }) : '—'}
              detail={shopeeAvailable ? t('insights.health.quarterlyAccumulated', { quarter: shopee.quarterLabel }) : (shopee?.unavailableReason || t('insights.health.noShopeeData'))}
              hint={hints.shopeePenalty}
              tone={shopeeAvailable ? penaltyTone(shopee.penaltyPoints) : null}
            />
            <HealthMetric
              icon={TrendingDown}
              label={t('insights.health.shopeeLsrLabel')}
              value={shopeeAvailable ? percent(shopee.lsr?.currentPeriod) : '—'}
              detail={shopeeAvailable ? t('insights.health.shopeeLsrDetail', { week: shopee.weekLabel }) : t('insights.health.cannotLoadShopee')}
              hint={hints.shopeeLsr}
              tone={shopeeAvailable ? rateTone(shopee.lsr?.currentPeriod, shopee.lsr?.targetValue ?? 10) : null}
            />
            <HealthMetric
              icon={Clock3}
              label={t('insights.health.tiktokLdrLabel')}
              value={tiktokAvailable ? percent(tiktok.estimatedLdr) : '—'}
              detail={tiktokAvailable ? t('insights.health.tiktokLdrDetail', { window: tiktok.windowLabel }) : (tiktok?.unavailableReason || t('insights.health.tiktokNotConnected'))}
              hint={hints.tiktokLdr}
              tone={tiktokAvailable ? rateTone(tiktok.estimatedLdr, 4) : null}
            />
            <HealthMetric
              icon={AlertTriangle}
              label={t('insights.health.dueSoonLabel')}
              value={number(data.totalDueSoon)}
              detail={t('insights.health.dueSoonDetail', { shopee: number(shopee?.dueSoon), tiktok: number(tiktok?.dueSoon) })}
              hint={hints.dueSoon}
              hintAlign="right"
              attention={data.totalDueSoon > 0}
            />
          </div>

          <div className={styles.shopHealthGrid}>
            <ShopeeHealthCard data={shopee} hints={hints} number={number} percent={percent} />
            <TiktokHealthCard data={tiktok} hints={hints} number={number} percent={percent} />
          </div>
        </>
      )}

      <section className={styles.outcomeTrendSection}>
        <div className={styles.outcomeSectionHeading}>
          <div>
            <h2>{t('insights.health.outcomesTitle')}</h2>
          </div>
        </div>
        <ApiOrderOutcomes embedded />
      </section>
    </div>
  )
}

function HealthMetric({ icon: Icon, label, value, detail, hint, hintAlign = 'left', attention = false, tone = null }) {
  const toneClass = tone === 'healthy'
    ? styles.healthMetricHealthy
    : tone === 'warning'
      ? styles.healthMetricWarning
      : tone === 'danger'
        ? styles.healthMetricDanger
        : (attention ? styles.healthMetricAttention : '')
  return (
    <article className={`${styles.metricCard} ${toneClass}`}>
      <span className={styles.metricLabel}>
        {label}
        {hint && <MetricInfoHint {...hint} align={hintAlign} />}
      </span>
      <strong>{value}</strong>
      <span className={styles.metricFoot}>{detail}</span>
      <span className={styles.metricIcon}><Icon size={18} /></span>
    </article>
  )
}

function ShopeeHealthCard({ data, hints, number, percent }) {
  const { t, locale } = useI18n()
  const available = data?.state === 'AVAILABLE'
  const lsrVal = Number(data?.lsr?.currentPeriod ?? 0)
  const nfrVal = Number(data?.nfr?.currentPeriod ?? 0)
  const pTone = available ? penaltyTone(data?.penaltyPoints) : null
  const penaltyToneClass = pTone === 'healthy'
    ? styles.penaltyHealthy
    : pTone === 'warning'
      ? styles.penaltyWarning
      : pTone === 'danger'
        ? styles.penaltyDanger
        : ''

  return (
    <section className={`${styles.card} ${styles.healthPlatformCard}`}>
      <div className={styles.healthPlatformHeader}>
        <div>
          <MarketplaceLogo marketplace="shopee" size={29} decorative />
          <div><span>{t('insights.health.platformHealth')}</span><h3>Shopee</h3></div>
        </div>
        <span className={styles.healthPeriodPill}>{data?.weekLabel || t('insights.health.latestWeek')}</span>
      </div>

      {!available ? (
        <div className={styles.healthStateNotice}>
          <strong>{t('insights.health.shopeeUnavailableTitle')}</strong>
          {data?.unavailableReason || t('insights.health.shopeeUnavailableFallback')}
        </div>
      ) : (
        <>
          <div className={`${styles.penaltySummary} ${penaltyToneClass}`}>
            <div>
              <span className={styles.metricLabel}>
                {t('insights.health.penaltyQuarterTitle', { quarter: data.quarterLabel })}
                <MetricInfoHint {...hints.shopeePenalty} />
              </span>
              <strong>{number(data.penaltyPoints)}<small>{t('insights.health.pointsSuffix')}</small></strong>
            </div>
            <StatusBadge tone={data.ongoingPunishments?.length > 0 ? 'error' : 'success'}>
              {data.ongoingPunishments?.length > 0
                ? t('insights.health.ongoingPunishments', { count: data.ongoingPunishments.length })
                : t('insights.health.noPunishments')}
            </StatusBadge>
          </div>
          <div className={styles.penaltyBreakdown}>
            {data.penaltyEvents?.length > 0 ? (
              data.penaltyEvents.slice(0, 4).map(ev => (
                <span key={ev.referenceId}>
                  <i />{formatEpochDay(ev.issueTimeEpochSec, locale)} · {t('insights.health.pointsUnit', { count: ev.points })} ({ev.label})
                </span>
              ))
            ) : (
              <span className={styles.penaltyCycle}>{t('insights.health.noPenaltyEvents')}</span>
            )}
          </div>
          <div className={styles.healthDivider} />
          <HealthRate
            label={t('insights.health.lsrShort')}
            value={percent(data.lsr?.currentPeriod)}
            target={t('insights.health.targetFormat', { comp: data.lsr?.targetComparator || '<', value: number(data.lsr?.targetValue ?? 10) })}
            count={[
              data.lsr?.affectedCount != null ? t('insights.health.lateOrdersCount', { count: number(data.lsr.affectedCount) }) : null,
              data.lsr?.lastPeriod != null ? t('insights.health.lastPeriodPct', { pct: percent(data.lsr.lastPeriod) }) : null,
            ].filter(Boolean).join(' · ') || t('insights.health.officialShopeeData')}
            width={lsrVal * 5}
            platform="shopee"
            tone={rateTone(data.lsr?.currentPeriod, data.lsr?.targetValue ?? 10)}
            hint={hints.shopeeLsr}
          />
          <HealthRate
            label={t('insights.health.nfrShort')}
            value={percent(data.nfr?.currentPeriod)}
            target={t('insights.health.targetFormat', { comp: data.nfr?.targetComparator || '<', value: number(data.nfr?.targetValue ?? 10) })}
            count={[
              data.nfr?.affectedCount != null ? t('insights.health.sellerFaultOrdersCount', { count: number(data.nfr.affectedCount) }) : null,
              data.nfr?.lastPeriod != null ? t('insights.health.lastPeriodPct', { pct: percent(data.nfr.lastPeriod) }) : null,
            ].filter(Boolean).join(' · ') || t('insights.health.officialShopeeData')}
            width={nfrVal * 5}
            platform="shopee"
            tone={rateTone(data.nfr?.currentPeriod, data.nfr?.targetValue ?? 10)}
            hint={hints.shopeeNfr}
          />
        </>
      )}

      <div className={`${styles.lateOrdersCallout} ${(data?.dueSoon ?? 0) > 0 ? styles.lateOrdersCalloutWarning : ''}`}>
        <Clock3 size={16} />
        <span>
          <strong>{t('insights.health.dueSoonCalloutTitle', { count: number(data?.dueSoon) })}</strong>
          <small>
            {available && data?.lateOrdersCount > 0
              ? t('insights.health.shopeeOverdueNote', { count: number(data.lateOrdersCount) })
              : t('insights.health.dueSoonFallbackNote')}
          </small>
        </span>
      </div>
    </section>
  )
}

function TiktokHealthCard({ data, hints, number, percent }) {
  const { t, pick } = useI18n()
  const connected = data?.connected && data?.state !== 'UNAVAILABLE'
  const ldrVal = Number(data?.estimatedLdr ?? 0)
  const sfcrVal = Number(data?.estimatedSfcr ?? 0)
  const colVal = Number(data?.collectionDelayRate ?? 0)

  const ldrTone = connected ? rateTone(data.estimatedLdr, 4) : null
  const heroToneClass = ldrTone === 'danger'
    ? styles.healthRateHeroWarning
    : ldrTone === 'warning'
      ? styles.healthRateHeroCaution
      : ldrTone === 'healthy'
        ? styles.healthRateHeroHealthy
        : ''

  return (
    <section className={`${styles.card} ${styles.healthPlatformCard}`}>
      <div className={styles.healthPlatformHeader}>
        <div>
          <MarketplaceLogo marketplace="tiktok" size={29} decorative />
          <div><span>{t('insights.health.platformHealth')}</span><h3>TikTok Shop</h3></div>
        </div>
        <div className={styles.healthHeaderPills}>
          <StatusBadge tone="warning">{t('insights.health.smartomniEstimated')}</StatusBadge>
          <span className={styles.healthPeriodPill}>{data?.windowLabel || t('insights.health.last7Days')}</span>
        </div>
      </div>

      {!connected ? (
        <div className={styles.healthStateNotice}>
          <strong>{t('insights.health.tiktokUnavailableTitle')}</strong>
          {data?.unavailableReason || t('insights.health.tiktokUnavailableFallback')}
        </div>
      ) : (
        <>
          <div className={`${styles.healthRateHero} ${heroToneClass}`}>
            <div>
              <span className={styles.metricLabel}>
                {t('insights.health.tiktokLdrHeroLabel')}
                <MetricInfoHint {...hints.tiktokLdr} />
              </span>
              <strong>{percent(data.estimatedLdr)}</strong>
            </div>
            <span>{t('insights.health.targetWord')}<br /><b>&lt; 4%</b></span>
          </div>
          <HealthRate
            label={t('insights.health.tiktokLdrRowLabel')}
            value={percent(data.estimatedLdr)}
            target={t('insights.health.tiktokVn7Days')}
            count={t('insights.health.tiktokLdrCount', { late: number(data.lateDispatchCount), checked: number(data.checkedOrders) })}
            width={ldrVal * 5}
            platform="tiktok"
            tone={ldrTone}
            hint={hints.tiktokLdr}
          />
          <HealthRate
            label={t('insights.health.tiktokSfcrLabel')}
            value={data.sfcrState === 'ESTIMATED' ? percent(data.estimatedSfcr) : '—'}
            target={t('insights.health.tiktokSfcrTarget')}
            count={data.sfcrState === 'ESTIMATED'
              ? t('insights.health.tiktokSfcrCount', { count: number(data.sfcrOrders), checked: number(data.checkedOrders) })
              : t('insights.health.tiktokSfcrMissing')}
            width={sfcrVal * 5}
            platform="tiktok"
            tone={data.sfcrState === 'ESTIMATED' ? rateTone(data.estimatedSfcr, 2.5) : null}
            hint={hints.tiktokSfcr}
          />
          <div className={styles.healthDivider} />
          <HealthRate
            label={t('insights.health.tiktokCollectionLabel')}
            value={data.collectionDelayState === 'ESTIMATED' ? percent(data.collectionDelayRate) : '—'}
            target={t('insights.health.tiktokCollectionTarget')}
            count={data.collectionDelayState === 'ESTIMATED'
              ? t('insights.health.tiktokCollectionCount', { late: number(data.lateCollectionCount), checked: number(data.checkedOrders) })
              : t('insights.health.tiktokCollectionMissing')}
            width={colVal * 5}
            platform="tiktok"
            tone={data.collectionDelayState === 'ESTIMATED' ? rateTone(data.collectionDelayRate, 5) : null}
            hint={hints.tiktokCollection}
          />
        </>
      )}

      <div className={`${styles.lateOrdersCallout} ${(data?.dueSoon ?? 0) > 0 ? styles.lateOrdersCalloutWarning : ''}`}>
        <Clock3 size={16} />
        <span>
          <strong>{t('insights.health.tiktokDueSoonTitle', { count: number(data?.dueSoon) })}</strong>
          <small>{t('insights.health.tiktokDueSoonNote')}</small>
        </span>
      </div>
      <details className={styles.guideInline}><summary>{pick('Cách tính TikTok', 'About TikTok estimates')}</summary><p>{t('insights.health.tiktokFootnote')}</p></details>
    </section>
  )
}

function HealthRate({ label, value, target, count, width, platform, hint, tone = null, warning = false }) {
  const barWidth = width > 0 ? Math.min(100, Math.max(3, width)) : 0
  const toneClass = tone === 'danger' || warning
    ? styles.healthRateWarning
    : tone === 'warning'
      ? styles.healthRateCaution
      : tone === 'healthy'
        ? styles.healthRateHealthy
        : ''
  return (
    <div className={`${styles.healthRateRow} ${toneClass}`}>
      <div className={styles.healthRateHeading}>
        <strong className={styles.metricLabel}>
          {label}
          {hint && <MetricInfoHint {...hint} />}
        </strong>
        <span>{value}</span>
      </div>
      <div className={styles.healthRateTrack}>
        <i className={platform === 'shopee' ? styles.healthShopeeBar : styles.healthTiktokBar} style={{ width: `${barWidth}%` }} />
      </div>
      <div className={styles.healthRateMeta}>
        <small>{count}</small>
        <span>{target}</span>
      </div>
    </div>
  )
}
