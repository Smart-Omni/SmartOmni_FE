import { useEffect, useState } from 'react'
import { Clock3 } from 'lucide-react'
import { useI18n } from '@/shared/i18n'
import { subscriptionExpiry } from './subscriptionExpiry'
import css from './ApiBilling.module.css'

export default function ProExpiryCountdown({ periodEnd }) {
  const { pick } = useI18n()
  const [now, setNow] = useState(Date.now)
  const remaining = subscriptionExpiry(periodEnd, now)
  useEffect(() => {
    const initial = subscriptionExpiry(periodEnd, Date.now())
    if (!initial || initial.expired) return
    const timer = setInterval(() => {
      const time = Date.now()
      setNow(time)
      if (subscriptionExpiry(periodEnd, time)?.expired) clearInterval(timer)
    }, initial.kind === 'date' ? 60000 : 1000)
    return () => clearInterval(timer)
  }, [periodEnd])
  if (!remaining) return null
  const units = [[remaining.days, pick('ngày', remaining.days === 1 ? 'day' : 'days')], [remaining.hours, pick('giờ', 'hrs')], [remaining.minutes, pick('phút', 'min')], [remaining.seconds, pick('giây', 'sec')]]
  return <div className={css.proCountdown} role="timer" aria-live="off" aria-label={pick('Thời gian còn lại của gói Pro', 'Pro time remaining')} data-expiry-kind={remaining.kind} data-expired={remaining.expired}>
    <Clock3 size={14} aria-hidden="true" />
    {remaining.expired ? <span>{pick('Đã hết hạn', 'Expired')}</span> : remaining.today ? <span>{pick('Hết hạn hôm nay', 'Expires today')}</span> : (remaining.kind === 'date' ? units.slice(0, 1) : units).map(([value, label]) => <span className={css.countdownUnit} key={label}><strong>{String(value).padStart(2, '0')}</strong><small>{label}</small></span>)}
  </div>
}
