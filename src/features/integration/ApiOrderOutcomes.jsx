import { useEffect, useState } from 'react'
import { AlertTriangle, CalendarDays, ChevronDown, PackageX, RotateCcw, ShoppingBag, TrendingDown } from 'lucide-react'
import { insightsApi } from '@/services/api/insights'
import { useI18n } from '@/shared/i18n'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import MetricInfoHint from './MetricInfoHint'
import { LoadingState } from '@/shared/ui/loading-state'
import styles from './InsightsWorkspace.module.css'

const PERIOD_OPTIONS = [
  { days: 7, key: 'insights.common.days7' },
  { days: 30, key: 'insights.common.days30' },
]

export default function ApiOrderOutcomes({ embedded = false }) {
  const { t, locale, lang } = useI18n()
  const [periodDays, setPeriodDays] = useState(7)
  const [state, setState] = useState({ loading: true, error: '', data: null })

  const number = value => new Intl.NumberFormat(locale).format(Number(value || 0))
  const money = value => new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value || 0))
  const formatPct = value => {
    const fixed = Number(value || 0).toFixed(1)
    return `${lang === 'vi' ? fixed.replace('.', ',') : fixed}%`
  }

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    insightsApi.outcomes(periodDays, controller.signal)
      .then(data => {
        if (active) setState({ loading: false, error: '', data })
      })
      .catch(err => {
        if (active && err?.name !== 'CanceledError' && err?.code !== 'ERR_CANCELED') {
          setState(prev => ({ ...prev, loading: false, error: err?.message || t('insights.outcomes.loadError') }))
        }
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [periodDays, t])

  const data = state.data
  const periodLabel = t(periodDays === 30 ? 'insights.common.days30' : 'insights.common.days7')

  return (
    <div className={`${styles.page} ${embedded ? styles.embeddedOutcomes : ''}`}>
      {!embedded && (
        <div className={styles.pageHeading}>
          <div>
            <span className={styles.eyebrow}><ShoppingBag size={14} /> {t('insights.outcomes.eyebrow')}</span>
            <h2>{t('insights.outcomes.title')}</h2>
            <p>{t('insights.outcomes.subtitle')}</p>
          </div>
        </div>
      )}

      <div className={`${styles.toolbar} ${embedded ? styles.embeddedToolbar : ''}`}>
        <div className={styles.periodSwitch} role="group" aria-label={t('insights.outcomes.periodGroupAria')}>
          {PERIOD_OPTIONS.map(({ days, key }) => (
            <button key={days} type="button" aria-pressed={periodDays === days} onClick={() => setPeriodDays(days)}>
              {t(key)}
            </button>
          ))}
        </div>
        <span className={styles.dateLabel}>
          <CalendarDays size={15} />
          {data?.periodLabel || t('insights.common.loadingDots')}
          <span>· GMT+7</span>
        </span>
      </div>

      {state.error && <div className={styles.historyRangeNotice}>{state.error}</div>}

      {state.loading && !data ? (
        <LoadingState title={t('insights.outcomes.loadingSummary')} />
      ) : data && (
        <>
          {!embedded && (
            <div className={styles.metricGrid}>
              <OutcomeMetric icon={PackageX} label={t('insights.outcomes.cancelledOrders')} value={number(data.cancelled.total)} detail={t('insights.outcomes.cancelledDetail', { pct: formatPct(data.cancelled.ratePct) })} />
              <OutcomeMetric icon={RotateCcw} label={t('insights.outcomes.returnRequests')} value={number(data.aftersales.total)} detail={t('insights.outcomes.returnDetail', { pct: formatPct(data.aftersales.ratePct) })} />
              <OutcomeMetric icon={TrendingDown} label={t('insights.outcomes.recordedRefunds')} value={money(data.aftersales.refunds)} detail={t('insights.outcomes.recordedRefundsDetail')} />
              <OutcomeMetric icon={AlertTriangle} label={t('insights.outcomes.topCancelReason')} value={data.cancelled.topReason} detail={t('insights.outcomes.topCancelReasonDetail')} compact />
            </div>
          )}

          <div className={styles.outcomeReasonGrid}>
            <ReasonPanel
              title={t('insights.outcomes.whyCancelledTitle')}
              subtitle={t('insights.outcomes.whyCancelledSubtitle', { count: number(data.cancelled.total), pct: formatPct(data.cancelled.ratePct) })}
              icon={PackageX}
              rows={data.cancelReasons || []}
              hint={{
                title: t('insights.outcomes.cancelHintTitle'),
                definition: t('insights.outcomes.cancelHintDef'),
                formula: t('insights.outcomes.cancelHintFormula'),
                period: `${data.periodLabel} (${periodLabel})`,
              }}
            />
            <ReasonPanel
              title={t('insights.outcomes.whyReturnedTitle')}
              subtitle={t('insights.outcomes.whyReturnedSubtitle', { count: number(data.aftersales.total), pct: formatPct(data.aftersales.ratePct) })}
              icon={RotateCcw}
              rows={data.returnReasons || []}
              hint={{
                title: t('insights.outcomes.returnHintTitle'),
                definition: t('insights.outcomes.returnHintDef'),
                formula: t('insights.outcomes.returnHintFormula'),
                period: `${data.periodLabel} (${periodLabel})`,
              }}
            />
          </div>
        </>
      )}
    </div>
  )
}

function OutcomeMetric({ icon: Icon, label, value, detail, compact = false }) {
  return (
    <article className={`${styles.metricCard} ${compact ? styles.outcomeMetricCompact : ''}`}>
      <span className={styles.metricLabel}>{label}</span>
      <strong>{value}</strong>
      <span className={styles.metricFoot}>{detail}</span>
      <span className={styles.metricIcon}><Icon size={18} /></span>
    </article>
  )
}

function ReasonPanel({ title, subtitle, icon: Icon, rows, hint }) {
  const { pick, locale } = useI18n()
  const [showAll, setShowAll] = useState(false)
  const activeRows = rows.filter(row => row.shopee == null || row.tiktok == null || Number(row.shopee) > 0 || Number(row.tiktok) > 0)
  const visible = showAll ? rows : activeRows
  const count = value => value == null ? '—' : Number(value).toLocaleString(locale)
  return <section className={styles.card}>
    <div className={styles.outcomeSectionHeading}>
      <div><h3 className={styles.reasonHeading}><Icon size={16} aria-hidden="true" />{title}{hint && <MetricInfoHint {...hint} />}</h3><p>{subtitle}</p></div>
    </div>
    {visible.length ? <table className={styles.reasonTable} aria-label={title}>
      <thead><tr><th scope="col">{pick('Lý do', 'Reason')}</th><th scope="col"><span><MarketplaceLogo marketplace="shopee" size={14} decorative />Shopee</span></th><th scope="col"><span><MarketplaceLogo marketplace="tiktok" size={14} decorative />TikTok</span></th></tr></thead>
      <tbody>{visible.map(row => <tr key={row.label}><th scope="row">{row.label}</th><td data-zero={row.shopee === 0}>{count(row.shopee)}</td><td data-zero={row.tiktok === 0}>{count(row.tiktok)}</td></tr>)}</tbody>
    </table> : <p className={styles.reasonEmpty}>{pick('Không phát sinh trong kỳ.', 'No cases in this period.')}</p>}
    {activeRows.length < rows.length && <button className={styles.reasonToggle} type="button" aria-expanded={showAll} onClick={() => setShowAll(value => !value)}>{showAll ? pick('Thu gọn', 'Show fewer reasons') : pick(`Xem tất cả lý do (${rows.length})`, `Show all reasons (${rows.length})`)}<ChevronDown size={13} aria-hidden="true" /></button>}
  </section>
}
