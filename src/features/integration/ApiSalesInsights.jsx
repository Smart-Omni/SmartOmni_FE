import { useEffect, useState } from 'react'
import { ArrowDownRight, CalendarDays, CircleHelp, RefreshCw, ShoppingBag, TrendingUp } from 'lucide-react'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { insightsApi } from '@/services/api/insights'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { LoadingState } from '@/shared/ui/loading-state'
import { StatusBadge } from '@/shared/ui/status-badge'
import WorkspaceFilter from './WorkspaceFilter'
import SalesSectionCarousel from './SalesSectionCarousel'
import styles from './InsightsWorkspace.module.css'

const PRESET_PERIODS = [
  [7, 'insights.common.days7'],
  [30, 'insights.common.days30'],
  [60, 'insights.common.days60'],
  [90, 'insights.common.days90'],
  [180, 'insights.common.days180'],
  [365, 'insights.common.days365'],
  [730, 'insights.common.years2'],
  [1095, 'insights.common.years3'],
]

function toVnInputValue(ms) {
  const vn = new Date(ms + 7 * 3600_000)
  return vn.toISOString().slice(0, 16)
}

function vnInputToIso(value) {
  if (!value) return null
  const d = new Date(`${value}:00+07:00`)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

function formatVnDateTime(iso, locale) {
  if (!iso) return ''
  return new Date(iso).toLocaleString(locale, {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function toVnDateKey(iso) {
  if (!iso) return ''
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return ''
  return new Date(ms + 7 * 3600_000).toISOString().slice(0, 10)
}

const chargeKeys = [
  'insights.sales.charges.platformFees',
  'insights.sales.charges.sellerShipping',
  'insights.sales.charges.buyerRefunds',
  'insights.sales.charges.reverseShipping',
  'insights.sales.charges.tax',
  'insights.sales.charges.other',
]
const chargeColors = ['#568eb9', '#5a9b83', '#e1a05c', '#d48278', '#8b7ec8', '#99aaa4']

export default function ApiSalesInsights() {
  const { t, locale, lang, pick } = useI18n()
  const [showGuide, setShowGuide] = useState(false)
  const [periodDays, setPeriodDays] = useState(7)
  const [isCustom, setIsCustom] = useState(false)
  const [fromInput, setFromInput] = useState(() => toVnInputValue(Date.now() - 7 * 86400_000))
  const [toInput, setToInput] = useState(() => toVnInputValue(Date.now()))
  const [appliedRange, setAppliedRange] = useState(null)
  const [reloadTick, setReloadTick] = useState(0)
  const [state, setState] = useState({ loading: true, error: '', data: null })

  const money = value => new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value || 0))
  const number = value => new Intl.NumberFormat(locale).format(Number(value || 0))
  const formatPct = value => {
    if (value == null) return '—'
    const fixed = Number(value).toFixed(1)
    return `${lang === 'vi' ? fixed.replace('.', ',') : fixed}%`
  }

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    const query = isCustom && appliedRange
      ? { from: appliedRange.from, to: appliedRange.to }
      : { periodDays }
    insightsApi.sales(query, controller.signal)
      .then(data => {
        if (active) setState({ loading: false, error: '', data })
      })
      .catch(err => {
        if (active && err?.name !== 'CanceledError' && err?.code !== 'ERR_CANCELED') {
          setState(prev => ({ ...prev, loading: false, error: err?.message || t('insights.sales.loadError') }))
        }
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [isCustom, periodDays, appliedRange, reloadTick, t])

  function selectPresetDays(nextDays) {
    setPeriodDays(Number(nextDays))
    setIsCustom(false)
    setState(prev => ({ ...prev, loading: true, error: '' }))
  }

  function enableCustomRange() {
    setIsCustom(true)
    const fromIso = vnInputToIso(fromInput)
    const toIso = vnInputToIso(toInput)
    if (fromIso && toIso && fromIso < toIso) {
      setState(prev => ({ ...prev, loading: true, error: '' }))
      setAppliedRange({ from: fromIso, to: toIso })
    } else {
      setState(prev => ({ ...prev, loading: false, error: t('insights.sales.invalidRange') }))
    }
  }

  function applyCustomRange(event) {
    event.preventDefault()
    const fromIso = vnInputToIso(fromInput)
    const toIso = vnInputToIso(toInput)
    if (!fromIso || !toIso || fromIso >= toIso) {
      setState(prev => ({ ...prev, loading: false, error: t('insights.sales.invalidRange') }))
      return
    }
    setState(prev => ({ ...prev, loading: true, error: '' }))
    setAppliedRange({ from: fromIso, to: toIso })
  }

  const data = state.data
  const shopee = data?.shopee
  const tiktok = data?.tiktok
  const totalSales = Number(data?.totalSales || 0)
  const totalOrders = Number(data?.totalOrders || 0)
  const totalRefunds = Number(data?.totalRefunds || 0)
  const maxChannelSales = Math.max(1, Number(shopee?.sales || 0), Number(tiktok?.sales || 0))

  return <div className={styles.page}>
    <header className={styles.pageHeading}>
      <h1>{t('portal.nav.items.salesRevenue')}</h1>
      <div className={styles.headerActions}>
        <button type="button" className={styles.guideButton} aria-expanded={showGuide} aria-controls="sales-guide" onClick={() => setShowGuide(value => !value)}><CircleHelp size={15} aria-hidden="true" />{pick('Hướng dẫn', 'Guide')}</button>
        <Button className={styles.refreshButton} variant="outline" size="icon-sm" aria-label={t('insights.common.refresh')} title={t('insights.common.refresh')} disabled={state.loading} onClick={() => { setState(prev => ({ ...prev, loading: true, error: '' })); setReloadTick(tick => tick + 1) }}><RefreshCw size={16} aria-hidden="true" /></Button>
      </div>
    </header>
    {showGuide && <div id="sales-guide" className={styles.guide}><p>{t('insights.sales.subtitle')}</p><p>{t('insights.sales.totalGmvFoot')} · {t('insights.sales.successfulOrdersFoot')} · {t('insights.sales.confirmedRefundsFoot')}</p></div>}

    <div className={styles.toolbar}>
      <div className={styles.periodSwitch} role="group" aria-label={t('insights.sales.periodGroupAria')}>
        <WorkspaceFilter label={t('insights.sales.periodSelectAria')} value={String(periodDays)} onChange={selectPresetDays} options={PRESET_PERIODS.map(([days, labelKey]) => ({ value: String(days), label: t(labelKey) }))} />
        <button type="button" aria-pressed={isCustom} onClick={enableCustomRange}>{t('insights.sales.customRange')}</button>
      </div>
      {isCustom && (
        <form className={styles.customRangeForm} onSubmit={applyCustomRange}>
          <label className={styles.customRangeField}>
            <span>{t('insights.sales.from')}</span>
            <input type="datetime-local" value={fromInput} onChange={e => setFromInput(e.target.value)} required />
          </label>
          <label className={styles.customRangeField}>
            <span>{t('insights.sales.to')}</span>
            <input type="datetime-local" value={toInput} onChange={e => setToInput(e.target.value)} required />
          </label>
          <button type="submit" className={styles.customRangeApply} disabled={state.loading}>{t('insights.sales.apply')}</button>
        </form>
      )}
      <span className={styles.dateLabel}><CalendarDays size={15} />{data?.periodLabel || t('insights.common.loading')}<span>· GMT+7</span></span>

    </div>

    {state.error && (
      <div className={styles.advisorHistoryError} role="alert">
        <div><strong>{t('insights.sales.errorTitle')}</strong><p>{state.error}</p></div>
      </div>
    )}

    {!state.error && isCustom && appliedRange && data && (() => {
      if (!data.earliestOrderAt || !data.latestOrderAt) {
        return (
          <div className={styles.historyRangeNotice} role="status">
            {t('insights.sales.noOrderHistory')}
          </div>
        )
      }
      const fromDate = toVnDateKey(appliedRange.from)
      const toDate = toVnDateKey(appliedRange.to)
      const minDate = toVnDateKey(data.earliestOrderAt)
      const maxDate = toVnDateKey(data.latestOrderAt)
      if (fromDate < minDate || toDate > maxDate) {
        return (
          <div className={styles.historyRangeNotice} role="status">
            {t('insights.sales.partialHistoryNotice', {
              from: formatVnDateTime(data.earliestOrderAt, locale),
              to: formatVnDateTime(data.latestOrderAt, locale),
            })}
          </div>
        )
      }
      return null
    })()}

    {state.loading && !data ? (
      <LoadingState title={t('insights.sales.loadingSummary')} />
    ) : data && (
      <>
        <div className={styles.metricGrid}>
          <article className={styles.metricCard}><span className={styles.metricLabel}>{t('insights.sales.totalGmv')}</span><strong>{money(totalSales)}</strong><span className={styles.metricIcon}><TrendingUp size={18} /></span></article>
          <article className={styles.metricCard}><span className={styles.metricLabel}>{t('insights.sales.successfulOrders')}</span><strong>{number(totalOrders)}</strong><span className={styles.metricIcon}><ShoppingBag size={18} /></span></article>
          <article className={styles.metricCard}><span className={styles.metricLabel}>{t('insights.sales.confirmedRefunds')}</span><strong>{money(totalRefunds)}</strong><span className={styles.metricIcon}><ArrowDownRight size={18} /></span></article>
        </div>

        <div className={styles.channelGrid}>
          <ChannelCard marketplace="shopee" label="Shopee" data={shopee} max={maxChannelSales} isDailySeries={!isCustom && periodDays === 7} money={money} number={number} formatPct={formatPct} />
          <ChannelCard marketplace="tiktok" label="TikTok Shop" data={tiktok} max={maxChannelSales} isDailySeries={!isCustom && periodDays === 7} money={money} number={number} formatPct={formatPct} />
        </div>
      </>
    )}
  </div>
}

function ChannelCard({ marketplace, label, data, max, isDailySeries, money, number, formatPct }) {
  const { t, pick } = useI18n()
  const shopee = marketplace === 'shopee'
  const ded = data?.deductions
  const rawDeductions = [
    ded?.platformFees ?? null,
    ded?.sellerShippingCost ?? null,
    ded?.buyerRefunds ?? null,
    ded?.reverseShippingFee ?? null,
    ded?.taxAmount ?? null,
    ded?.otherAdjustments ?? null,
  ]
  const deductionRows = rawDeductions.map((value, index) => ({
    label: t(chargeKeys[index]),
    value: value == null ? null : Number(value),
    color: chargeColors[index],
  }))
  const validDeductions = deductionRows.filter(item => item.value != null && item.value > 0)
  const totalDeductions = deductionRows.reduce((sum, item) => sum + (item.value ?? 0), 0)
  const pie = totalDeductions > 0 && validDeductions.length > 0 ? validDeductions.map((item, index) => {
    const start = validDeductions.slice(0, index).reduce((sum, previous) => sum + previous.value / totalDeductions * 100, 0)
    const end = start + item.value / totalDeductions * 100
    return `${item.color} ${start}% ${end}%`
  }).join(', ') : '#edf2f0 0% 100%'
  const receivedEstimate = ded?.receivedEstimate != null ? Number(ded.receivedEstimate) : Math.max(0, Number(data?.sales || 0) - totalDeductions)
  const orderSeries = data?.orderSeries || []
  const rawMaxOrders = Math.max(0, ...orderSeries.map(item => Number(item.count || 0)))
  const yMaxOrders = rawMaxOrders <= 2 ? 2 : Math.ceil(rawMaxOrders / 2) * 2
  const yTicks = [yMaxOrders, Math.round(yMaxOrders / 2), 0]
  const salesVal = Number(data?.sales || 0)

  return <section aria-label={`${label} ${pick('doanh thu', 'sales')}`} className={`${styles.channelCard} ${shopee ? styles.channelShopee : styles.channelTiktok}`}>
    <div className={styles.channelHeader}>
      <div><MarketplaceLogo marketplace={marketplace} size={30} decorative /><div><span>{data?.connected ? (data.shopName || t('insights.sales.connected')) : t('insights.sales.notConnected')}</span><h3>{label}</h3></div></div>
    </div>
    <SalesSectionCarousel label={label}>
    <div>
    <div className={styles.channelSales}><span>{t('insights.sales.gmvLabel')}</span><strong>{money(salesVal)}</strong><div className={styles.progress}><span style={{ width: `${Math.min(100, salesVal / max * 100)}%` }} /></div></div>
    <div className={styles.channelStats}><div><span>{t('insights.sales.successfulOrders')}</span><strong>{number(data?.orders)}</strong></div><div><span>{t('insights.sales.aovLabel')}</span><strong>{money(data?.aov)}</strong></div><div><span>{t('insights.sales.refundsLabel')}</span><strong>{money(data?.refunds)}</strong></div><div><span>{t('insights.sales.cancelRateLabel')}</span><strong>{formatPct(data?.cancelRate)}</strong></div></div>
    </div>
    <div className={styles.orderTrend}>
      <div className={styles.orderTrendHeader}><div><strong>{t('insights.sales.ordersPlaced')}</strong><span>{isDailySeries ? t('insights.sales.ordersByDay') : t('insights.sales.ordersByPeriod')}</span></div><b>{number(data?.orders)} <small>{t('insights.sales.ordersUnit')}</small></b></div>
      <div className={styles.orderLineLegend}><span><i />{shopee ? t('insights.sales.shopeeOrdersLegend') : t('insights.sales.tiktokOrdersLegend')}</span></div>
      <div className={styles.orderLineChart} role="img" aria-label={t('insights.sales.ordersChartAria', { label })}>
        <div className={styles.orderYAxis}>{yTicks.map((tick, idx) => <span key={idx}>{number(tick)}</span>)}</div>
        <div className={styles.orderPlotArea}>
          {(() => {
            const count = orderSeries.length
            const getX = idx => (count <= 1 ? 210 : 14 + idx * (392 / (count - 1)))
            const getY = val => 108 - (yMaxOrders > 0 ? (Number(val || 0) / yMaxOrders) * 96 : 0)
            const pts = orderSeries.map((item, idx) => `${getX(idx)},${getY(item.count)}`).join(' ')
            const area = count > 1
              ? `M ${getX(0)},108 L ${orderSeries.map((item, idx) => `${getX(idx)},${getY(item.count)}`).join(' L ')} L ${getX(count - 1)},108 Z`
              : ''
            return (
              <div className={styles.orderPlotBox}>
                <svg viewBox="0 0 420 120" preserveAspectRatio="none" aria-hidden="true">
                  {[12, 60, 108].map(y => <line key={y} x1="0" y1={y} x2="420" y2={y} className={styles.orderGridLine} />)}
                  {area && <path d={area} className={styles.orderLineArea} />}
                  {count > 1 && <polyline points={pts} className={styles.orderLineStroke} vectorEffect="non-scaling-stroke" />}
                </svg>
                {orderSeries.map((item, idx) => (
                  <span
                    key={item.label}
                    className={styles.orderLineDot}
                    style={{ left: `${(getX(idx) / 420) * 100}%`, top: `${(getY(item.count) / 120) * 100}%` }}
                    title={t('insights.sales.ordersTooltip', { label: item.label, count: number(item.count) })}
                  />
                ))}
              </div>
            )
          })()}
          <div className={styles.orderXAxis} style={{ gridTemplateColumns: `repeat(${Math.max(1, orderSeries.length)}, minmax(0, 1fr))` }}>
            {orderSeries.map(item => <span key={item.label} title={t('insights.sales.ordersTooltip', { label: item.label, count: number(item.count) })}>{item.label}</span>)}
          </div>
        </div>
      </div>
    </div>
    <div className={styles.receivedBlock}>
      <div className={styles.receivedHeader}><div><span>{t('insights.sales.receivedEstimate')}</span><strong>{money(receivedEstimate)}</strong></div><StatusBadge tone={ded?.estimated === false ? 'success' : 'warning'}>{ded?.estimated === false ? t('insights.sales.reconciledBadge') : t('insights.sales.estimatedBadge')}</StatusBadge></div>
      <p className={styles.pieCaption}>{t('insights.sales.totalDeductions')}: <strong>{money(totalDeductions)}</strong></p>
      <div className={styles.financeChartRow}>
        <div className={styles.pieChart} role="img" aria-label={t('insights.sales.totalDeductionsAria', { amount: money(totalDeductions), label })} style={{ background: `conic-gradient(${pie})` }}><span><small>{t('insights.sales.totalDeductions')}</small><strong>{money(totalDeductions)}</strong></span></div>
        <div className={styles.financeLegend}>
          <div className={styles.financeLegendHeader}><span>{t('insights.sales.deductionColumn')}</span><span>{t('insights.sales.deductionShareColumn')}</span></div>
          {deductionRows.map(item => (
            <div className={styles.financeLegendItem} key={item.label}>
              <i style={{ background: item.color, opacity: item.value == null ? 0.35 : 1 }} />
              <span>{item.label}</span>
              <strong>{item.value == null ? t('insights.sales.noData') : money(item.value)}</strong>
              <small>{item.value == null || totalDeductions <= 0 ? '—' : `${(item.value / totalDeductions * 100).toFixed(0)}%`}</small>
            </div>
          ))}
          <p>
            {ded?.snapshotCoverageCount > 0
              ? (Number(data?.orders || 0) > 0
                  ? t('insights.sales.reconciledOrdersRatio', { covered: number(ded.snapshotCoverageCount), total: number(data.orders) })
                  : t('insights.sales.reconciledOrdersCount', { covered: number(ded.snapshotCoverageCount) }))
              : t('insights.sales.noFinanceSnapshot')}
          </p>
        </div>
      </div>
    </div>
    <ProductList products={data?.products || []} money={money} number={number} />
    </SalesSectionCarousel>
  </section>
}

function ProductList({ products, money, number }) {
  const { t } = useI18n()
  return <div className={styles.channelProducts}>
    <div className={styles.channelProductsHeading}><h4>{t('insights.sales.topProducts')}</h4></div>
    <div className={styles.productDataHeader}><span /><span>{t('insights.sales.gmvLabel')}</span></div>
    {products.length === 0 ? (
      <p className={styles.channelProductsNote}>{t('insights.sales.noProductsInPeriod')}</p>
    ) : (
      products.map((product, index) => (
        <div className={styles.productRow} key={`${product.skuId ?? product.sku}-${index}`}>
          <span className={styles.rank}>{String(index + 1).padStart(2, '0')}</span>
          <div className={styles.productName}><strong>{product.name}</strong><span>{t('insights.sales.unitsSoldText', { sku: product.sku, units: number(product.units) })}</span></div>
          <strong className={styles.productSales}>{money(product.sales)}</strong>
        </div>
      ))
    )}
  </div>
}
