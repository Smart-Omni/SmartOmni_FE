// Layout pieces shared by the marketplace return hubs, so Shopee and TikTok stay visually identical.
import { useI18n } from '@/shared/i18n'
import demo from './ReturnHubDemo.module.css'

export function KpiGrid({ cards }) {
  return (
    <div className={demo.kpiGrid}>
      {cards.map(({ label, value, hint, icon: Icon, color, tone, active, onClick }) => (
        <button
          key={label}
          type="button"
          className={`${demo.kpiCard} ${demo[tone]} ${active ? demo.kpiCardActive : ''}`}
          onClick={onClick}
        >
          <span className={demo.kpiLabel}>{label} <Icon size={14} color={color} /></span>
          <span className={demo.kpiValue}>{value}</span>
          <span className={demo.kpiHint}>{hint}</span>
        </button>
      ))}
    </div>
  )
}

export function StageTabs({ tabs, stage, counts, onSelect }) {
  const { t } = useI18n()
  return (
    <select className={demo.stageSelect} aria-label={t('returns.parts.returnStagesAria')} value={stage} onChange={event => onSelect(event.target.value)}>
      {tabs.map(tab => <option key={tab.id} value={tab.id}>{tab.label} ({counts[tab.id] ?? 0})</option>)}
    </select>
  )
}
