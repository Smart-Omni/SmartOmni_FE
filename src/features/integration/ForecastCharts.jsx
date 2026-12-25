import styles from './InsightsDemo.module.css'

const FEATURE_LABELS = {
  rolling_mean_7: { vi: 'TB bán 7 ngày gần nhất', en: '7-day rolling avg' },
  rolling_mean_14: { vi: 'TB bán 14 ngày gần nhất', en: '14-day rolling avg' },
  rolling_mean_28: { vi: 'TB bán 28 ngày gần nhất', en: '28-day rolling avg' },
  rolling_std_7: { vi: 'Độ biến động 7 ngày', en: '7-day demand volatility' },
  lag_1: { vi: 'Doanh số ngày hôm qua', en: 'Yesterday sales (lag 1)' },
  lag_7: { vi: 'Cùng thứ tuần trước', en: 'Same weekday last week' },
  lag_14: { vi: 'Cùng thứ 2 tuần trước', en: 'Same weekday 2 weeks ago' },
  lag_365: { vi: 'Cùng kỳ năm ngoái', en: 'Same day last year' },
  day_of_week: { vi: 'Thứ trong tuần', en: 'Day of week' },
  is_weekend: { vi: 'Cuối tuần', en: 'Weekend' },
  day_of_month: { vi: 'Ngày trong tháng', en: 'Day of month' },
  is_payday: { vi: 'Kỳ nhận lương (25–5)', en: 'Payday window (25th–5th)' },
  is_double_day: { vi: 'Ngày sale đôi (9.9–12.12)', en: 'Double-day sale' },
  is_campaign_day: { vi: 'Ngày chiến dịch sale', en: 'Campaign day' },
  days_to_next_campaign: { vi: 'Khoảng cách tới đợt sale', en: 'Days to next campaign' },
  days_since_last_sale: { vi: 'Số ngày từ đơn gần nhất', en: 'Days since last sale' },
  sku_idx: { vi: 'Đặc thù từng mã SKU', en: 'SKU identity' },
  base_price: { vi: 'Phân khúc giá bán', en: 'Base price tier' },
  month: { vi: 'Mùa vụ theo tháng', en: 'Month seasonality' },
  week_of_year: { vi: 'Tuần trong năm', en: 'Week of year' },
  sin_doy: { vi: 'Chu kỳ mùa vụ năm', en: 'Annual cycle (sin)' },
  cos_doy: { vi: 'Chu kỳ mùa vụ năm', en: 'Annual cycle (cos)' },
}

function formatShortDate(iso) {
  if (!iso) return ''
  const parts = String(iso).split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : String(iso)
}

function formatFeatureLabel(featureKey, locale = 'vi') {
  const entry = FEATURE_LABELS[featureKey]
  if (!entry) return featureKey
  return String(locale).startsWith('en') ? entry.en : entry.vi
}

export function BacktestLineChart({ series = [], legendActual, legendPredicted, legendBaseline, ariaLabel }) {
  if (!series.length) return null

  const width = 560
  const height = 176
  const pad = { top: 14, right: 16, bottom: 26, left: 38 }
  const innerW = width - pad.left - pad.right
  const innerH = height - pad.top - pad.bottom

  const allVals = series.flatMap(pt => [Number(pt.actual || 0), Number(pt.predicted || 0), Number(pt.baseline || 0)])
  const maxVal = Math.max(1, ...allVals) * 1.12

  const xAt = idx => (series.length === 1 ? pad.left + innerW / 2 : pad.left + (idx / (series.length - 1)) * innerW)
  const yAt = val => pad.top + innerH - (Math.max(0, Number(val || 0)) / maxVal) * innerH

  const pathFor = key => series.map((pt, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(pt[key]).toFixed(1)}`).join(' ')

  const ticks = [0, 0.5, 1]
  const labelIndices = series.length <= 3
    ? series.map((_, i) => i)
    : [0, Math.floor((series.length - 1) / 2), series.length - 1]

  return (
    <div className={styles.fcChartWrap}>
      <div className={styles.fcLegend}>
        <span><i style={{ background: '#0f172a' }} />{legendActual}</span>
        <span><i style={{ background: '#2563eb' }} />{legendPredicted}</span>
        <span><i className={styles.fcLegendDashed} />{legendBaseline}</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className={styles.fcSvg} role="img" aria-label={ariaLabel}>
        {ticks.map(t => {
          const y = pad.top + innerH * (1 - t)
          const v = Math.round(maxVal * t)
          return (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="var(--color-border)" strokeWidth="1" />
              <text x={pad.left - 6} y={y + 4} textAnchor="end" fontSize="10.5" fill="var(--color-muted-foreground)">{v}</text>
            </g>
          )
        })}

        <path d={pathFor('baseline')} fill="none" stroke="#94a3b8" strokeWidth="1.6" strokeDasharray="5 4" />
        <path d={pathFor('actual')} fill="none" stroke="#0f172a" strokeWidth="2.2" strokeLinejoin="round" />
        <path d={pathFor('predicted')} fill="none" stroke="#2563eb" strokeWidth="2.2" strokeLinejoin="round" />

        {series.map((pt, i) => (
          <circle key={pt.date || i} cx={xAt(i)} cy={yAt(pt.predicted)} r="2.7" fill="#2563eb">
            <title>{`${formatShortDate(pt.date)}: ${legendActual} ${pt.actual} · ${legendPredicted} ${pt.predicted} · ${legendBaseline} ${pt.baseline}`}</title>
          </circle>
        ))}

        {labelIndices.map(idx => (
          <text
            key={idx}
            x={xAt(idx)}
            y={height - 6}
            textAnchor={idx === 0 ? 'start' : idx === series.length - 1 ? 'end' : 'middle'}
            fontSize="10.5"
            fill="var(--color-muted-foreground)"
          >
            {formatShortDate(series[idx]?.date)}
          </text>
        ))}
      </svg>
    </div>
  )
}

export function FeatureImportanceBars({ items = [], locale = 'vi' }) {
  if (!items.length) return null
  const top = items.slice(0, 6)
  const maxImp = Math.max(0.01, ...top.map(i => Number(i.importance || 0)))

  return (
    <div className={styles.fcFeatureList}>
      {top.map(item => {
        const pct = Math.round(Number(item.importance || 0) * 1000) / 10
        const widthPct = Math.max(6, Math.round((Number(item.importance || 0) / maxImp) * 100))
        return (
          <div key={item.feature} className={styles.fcFeatureRow}>
            <div className={styles.fcFeatureHead}>
              <span>{formatFeatureLabel(item.feature, locale)}</span>
              <strong>{pct.toFixed(1)}%</strong>
            </div>
            <div className={styles.fcFeatureTrack}>
              <div className={styles.fcFeatureFill} style={{ width: `${widthPct}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function SkuDailyForecastChart({ points = [], leadTimeDays = 7, ariaLabel }) {
  if (!points.length) return null

  const width = 460
  const height = 152
  const pad = { top: 12, right: 10, bottom: 24, left: 32 }
  const innerW = width - pad.left - pad.right
  const innerH = height - pad.top - pad.bottom

  const rawMax = Math.max(0, ...points.map(p => Number(p.predictedQuantity || 0)))
  const maxQty = Math.max(rawMax > 0 && rawMax < 1 ? rawMax : 1, rawMax) * 1.15
  const barStep = innerW / points.length
  const barW = Math.max(2, Math.min(18, barStep * 0.68))

  const formatTick = value => {
    if (value === 0) return '0'
    if (maxQty < 2) return value.toFixed(2).replace(/\.?0+$/, '')
    if (maxQty < 10) return value.toFixed(1).replace(/\.0$/, '')
    return String(Math.round(value))
  }

  const formatQty = value => (value > 0 && value < 10 ? Number(value.toFixed(2)) : Math.round(value))

  const labelIndices = points.length <= 3
    ? points.map((_, i) => i)
    : [0, Math.floor((points.length - 1) / 2), points.length - 1]

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={styles.fcSvg} role="img" aria-label={ariaLabel}>
      {[0, 0.5, 1].map(t => {
        const y = pad.top + innerH * (1 - t)
        return (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="var(--color-border)" strokeWidth="1" />
            <text x={pad.left - 6} y={y + 4} textAnchor="end" fontSize="10" fill="var(--color-muted-foreground)">
              {formatTick(maxQty * t)}
            </text>
          </g>
        )
      })}

      {points.map((pt, i) => {
        const qty = Math.max(0, Number(pt.predictedQuantity || 0))
        const h = (qty / maxQty) * innerH
        const x = pad.left + i * barStep + (barStep - barW) / 2
        const y = pad.top + innerH - h
        const insideLead = i < leadTimeDays
        return (
          <rect
            key={pt.forecastDate || i}
            x={x}
            y={y}
            width={barW}
            height={Math.max(1, h)}
            rx="2"
            fill={insideLead ? '#2563eb' : '#93c5fd'}
          >
            <title>{`${formatShortDate(pt.forecastDate)}: ${formatQty(qty)}`}</title>
          </rect>
        )
      })}

      {labelIndices.map(idx => {
        const cx = pad.left + idx * barStep + barStep / 2
        return (
          <text
            key={idx}
            x={cx}
            y={height - 6}
            textAnchor={idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle'}
            fontSize="10"
            fill="var(--color-muted-foreground)"
          >
            {formatShortDate(points[idx]?.forecastDate)}
          </text>
        )
      })}
    </svg>
  )
}
