import { useI18n } from '@/shared/i18n'
import { AuthActions } from '../components/TrialButton'
import styles from './FinalCTA.module.css'

export function FinalCTA() {
  const { t } = useI18n()
  return <section className={styles.section} id="get-started" aria-labelledby="final-cta-title">
    <div className={styles.inner} data-reveal="up"><p className={styles.eyebrow}>{t('landing.finalCta.eyebrow')}</p><h2 id="final-cta-title">{t('landing.finalCta.title')}</h2><p>{t('landing.finalCta.description')}</p><AuthActions /></div>
  </section>
}
