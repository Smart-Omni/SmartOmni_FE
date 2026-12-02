import { ArrowUpRight, Store } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import styles from './StorefrontLauncher.module.css'

export function StorefrontLauncher() {
  const { t } = useI18n()
  return <Link to="/stores" className={styles.launcher} aria-label={t('landing.actions.visitStorefront')}>
    <span className={styles.label}>{t('landing.actions.visitStorefront')} <ArrowUpRight size={16} aria-hidden="true" /></span>
    <span className={styles.bubble}>
      <span className={styles.aura} aria-hidden="true" />
      <Store size={26} strokeWidth={1.8} aria-hidden="true" />
    </span>
  </Link>
}
