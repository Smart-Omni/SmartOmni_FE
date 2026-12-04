import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { cn } from '@/shared/lib/utils'
import styles from './TrialButton.module.css'

export function TrialButton({ compact = false, className, onClick }) {
  const { t } = useI18n()
  return <Link to="/auth/register" onClick={onClick} data-slot="button" data-gradient-rim="" className={cn(styles.button, compact && styles.compact, className)}>
    <span className={styles.inner}>{t('landing.actions.tryFreeTrial')}<ArrowUpRight size={16} aria-hidden="true" /></span>
  </Link>
}

export function AuthActions({ className }) {
  const { t } = useI18n()
  return <div className={cn(styles.actions, className)}>
    <TrialButton />
    <Link className={styles.signIn} to="/auth/login">{t('landing.actions.signIn')}<ArrowUpRight size={15} aria-hidden="true" /></Link>
  </div>
}
