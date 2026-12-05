import { useI18n } from '@/shared/i18n'
import { cn } from '@/shared/lib/utils'
import styles from './status-badge.module.css'
import { statusTone } from './status-tone'

export function StatusBadge({ tone, status, className, children, ...props }) {
  const { t, lang } = useI18n()
  const key = `common.statuses.${String(status || '').toUpperCase()}`
  const label = ['ko', 'ja'].includes(lang) && typeof children === 'string' && children === status && t(key) !== key ? t(key) : children
  return <span className={cn(styles.status, className)} data-status-tone={tone || (status == null ? 'success' : statusTone(status))} {...props}><span className={styles.dot} aria-hidden="true" />{label}</span>
}
