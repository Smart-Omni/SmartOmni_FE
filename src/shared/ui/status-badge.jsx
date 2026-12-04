import { cn } from '@/shared/lib/utils'
import styles from './status-badge.module.css'
import { statusTone } from './status-tone'

export function StatusBadge({ tone, status, className, children, ...props }) {
  return <span className={cn(styles.status, className)} data-status-tone={tone || (status == null ? 'success' : statusTone(status))} {...props}><span className={styles.dot} aria-hidden="true" />{children}</span>
}
