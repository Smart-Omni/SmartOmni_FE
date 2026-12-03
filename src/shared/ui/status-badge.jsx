import { cn } from '@/shared/lib/utils'
import styles from './status-badge.module.css'

export function StatusBadge({ tone = 'success', className, children, ...props }) {
  return <span className={cn(styles.status, className)} data-status-tone={tone} {...props}><span className={styles.dot} aria-hidden="true" />{children}</span>
}
