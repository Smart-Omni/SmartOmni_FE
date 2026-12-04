import { useI18n } from '@/shared/i18n'
import styles from './loading-state.module.css'

export function LoadingState({ title, description, fullPage = false }) {
  const { t } = useI18n()
  return <div className={`${styles.state} ${fullPage ? styles.fullPage : ''}`} role="status" aria-live="polite" aria-atomic="true">
    <div className={styles.content}>
      <span className={styles.spinner} aria-hidden="true" />
      <p className={styles.title}>{title || t('common.loadingPage')}</p>
      <p className={styles.description}>{description ?? t('common.loadingDescription')}</p>
    </div>
  </div>
}
