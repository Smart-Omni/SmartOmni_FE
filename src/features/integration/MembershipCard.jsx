import { Award, Crown, Gem, Shield, Sparkles } from 'lucide-react'
import { CARD_COLORS, CARD_ICON_COMPONENTS } from './membershipDesigns'
import css from './MembershipCard.module.css'

const membershipDesigns = [
  { name: 'Silver', icon: Shield, aliases: ['silver', 'bac'] },
  { name: 'Gold', icon: Award, aliases: ['gold', 'vang'] },
  { name: 'Platinum', icon: Sparkles, aliases: ['platinum', 'bach kim'] },
  { name: 'Diamond', icon: Gem, aliases: ['diamond', 'kim cuong'] },
  { name: 'Elite', icon: Crown, aliases: ['elite'] },
]

export function MembershipCard({ name, appearance, miniature = false, decorative = false }) {
  const normalized = String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  const design = membershipDesigns.find(item => item.aliases.includes(normalized))
  const Icon = CARD_ICON_COMPONENTS[appearance?.icon] || design?.icon || Shield
  const label = appearance?.label || design?.name || name || 'Member'
  const color = CARD_COLORS.find(item => item.id === appearance?.color)
  const style = color ? { '--card-start': color.start, '--card-end': color.end, '--card-ink': color.ink, '--card-line': 'rgb(255 255 255 / .4)' } : undefined
  return <div className={`${css.card} ${css[design?.name.toLowerCase() || 'silver']} ${miniature ? css.miniature : ''}`}
    style={style} role={decorative ? undefined : 'img'} aria-label={decorative ? undefined : `${label} membership card`} aria-hidden={decorative || undefined}>
    <svg className={css.artwork} viewBox="0 0 240 150" fill="none" aria-hidden="true">
      <path d="M100-30c85 0 145 48 145 116s-60 116-145 116M125-32c65 22 108 60 108 118s-43 96-108 118M154-35c42 44 65 76 65 121s-23 77-65 121" />
      <path d="m155 27 28-13 28 13v35l-28 16-28-16Z" opacity=".4" />
    </svg>
    <span className={css.brand}>SMARTOMNI</span>
    <Icon className={css.emblem} strokeWidth={1.15} aria-hidden="true" />
    <div className={css.identity}><span>MEMBERSHIP</span><strong>{label}</strong></div>
    <span className={css.mark} aria-hidden="true"><i /><i /><i /></span>
  </div>
}
