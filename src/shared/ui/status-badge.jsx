import { useI18n } from '@/shared/i18n'
import { cn } from '@/shared/lib/utils'
import styles from './status-badge.module.css'
import { statusTone } from './status-tone'

export function StatusBadge({ tone, status, className, children, ...props }) {
  const { t } = useI18n()
  const key = `common.statuses.${String(status || '').toUpperCase()}`
  const rawStatus = children == null || (typeof children === 'string' && children.trim().toUpperCase() === String(status || '').trim().toUpperCase())
  const label = rawStatus && t(key) !== key ? t(key) : children ?? status ?? '—'
  return <span className={cn(styles.status, className)} data-status-tone={tone || (status == null ? 'success' : statusTone(status))} {...props}><span className={styles.dot} aria-hidden="true" />{label}</span>
}
