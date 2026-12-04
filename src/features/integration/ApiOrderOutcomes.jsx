import { useEffect, useId, useState } from 'react'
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
  const { t, locale, lang, pick } = useI18n()
  const [activeSection, setActiveSection] = useState('cancelled')
  const tabsId = useId()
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

      <header className={styles.outcomeToolbar}>
        {embedded && <h2>{t('insights.health.outcomesTitle')}</h2>}
        <div className={styles.outcomeFilters}>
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
      </header>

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

          <div className={styles.outcomeTabs} role="tablist" aria-label={pick('Chi tiết hủy và hoàn', 'Cancellation and return details')}>
            {[
              ['cancelled', pick('Đơn hủy', 'Cancelled orders'), data.cancelled.total],
              ['aftersales', pick('Trả & hoàn', 'Returns & refunds'), data.aftersales.total],
            ].map(([key, label, total]) => <button key={key} type="button" role="tab" id={`${tabsId}-${key}-tab`} aria-controls={`${tabsId}-${key}-panel`} aria-selected={activeSection === key} tabIndex={activeSection === key ? 0 : -1} onClick={() => setActiveSection(key)} onKeyDown={event => {
              if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
                event.preventDefault()
                const next = event.key === 'Home' ? 'cancelled' : event.key === 'End' ? 'aftersales' : activeSection === 'cancelled' ? 'aftersales' : 'cancelled'
                setActiveSection(next)
                document.getElementById(`${tabsId}-${next}-tab`)?.focus()
              }
            }}>{label}<span>{number(total)}</span></button>)}
          </div>
          <div className={styles.outcomeDetail} role="tabpanel" id={`${tabsId}-${activeSection}-panel`} aria-labelledby={`${tabsId}-${activeSection}-tab`}>
            <ReasonPanel key={activeSection}
              title={t(activeSection === 'cancelled' ? 'insights.outcomes.whyCancelledTitle' : 'insights.outcomes.whyReturnedTitle')}
              subtitle={t(activeSection === 'cancelled' ? 'insights.outcomes.whyCancelledSubtitle' : 'insights.outcomes.whyReturnedSubtitle', { count: number(data[activeSection].total), pct: formatPct(data[activeSection].ratePct) })}
              icon={activeSection === 'cancelled' ? PackageX : RotateCcw}
              rows={(activeSection === 'cancelled' ? data.cancelReasons : data.returnReasons) || []}
              hint={{
                title: t(activeSection === 'cancelled' ? 'insights.outcomes.cancelHintTitle' : 'insights.outcomes.returnHintTitle'),
                definition: t(activeSection === 'cancelled' ? 'insights.outcomes.cancelHintDef' : 'insights.outcomes.returnHintDef'),
                formula: t(activeSection === 'cancelled' ? 'insights.outcomes.cancelHintFormula' : 'insights.outcomes.returnHintFormula'),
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
      <h3 className={styles.reasonHeading}><Icon size={16} aria-hidden="true" />{title}{hint && <MetricInfoHint {...hint} />}</h3><p>{subtitle}</p>
    </div>
    <table className={styles.reasonTable} aria-label={title}>
      <thead><tr><th scope="col">{pick('Lý do', 'Reason')}</th><th scope="col"><span><MarketplaceLogo marketplace="shopee" size={14} decorative />Shopee</span></th><th scope="col"><span><MarketplaceLogo marketplace="tiktok" size={14} decorative />TikTok</span></th></tr></thead>
      <tbody>{!visible.length && <tr><td colSpan={3} className={styles.reasonEmpty}>{pick('Không phát sinh trong kỳ.', 'No cases in this period.')}</td></tr>}{visible.map(row => <tr key={row.label}><th scope="row">{row.label}</th><td data-zero={row.shopee === 0}>{count(row.shopee)}</td><td data-zero={row.tiktok === 0}>{count(row.tiktok)}</td></tr>)}</tbody>
    </table>
    {activeRows.length < rows.length && <button className={styles.reasonToggle} type="button" aria-expanded={showAll} onClick={() => setShowAll(value => !value)}>{showAll ? pick('Thu gọn', 'Show fewer reasons') : pick(`Xem tất cả lý do (${rows.length})`, `Show all reasons (${rows.length})`)}<ChevronDown size={13} aria-hidden="true" /></button>}
  </section>
}
