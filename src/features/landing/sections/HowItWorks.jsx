import { useI18n } from '@/shared/i18n'
import { SectionHeading } from '../components/SectionHeading'
import styles from './HowItWorks.module.css'

const steps = ['workspace', 'connect', 'sync', 'dashboard', 'team']

export function HowItWorks() {
  const { t } = useI18n()
  return <section className={styles.section} id="how-it-works" aria-labelledby="how-title">
    <div className={styles.inner}>
      <SectionHeading
        id="how-title"
        eyebrow={t('landing.howItWorks.eyebrow')}
        title={t('landing.howItWorks.title')}
        description={t('landing.howItWorks.description')}
      />
      <ol className={styles.steps}>
        {steps.map((key, index) => <li
          className={styles.step}
          key={key}
          data-reveal="left"
          style={{ '--reveal-delay': `${index * 75}ms` }}
        >
          <span className={styles.number}>{String(index + 1).padStart(2, '0')}</span>
          <div><h3>{t(`landing.howItWorks.steps.${key}.title`)}</h3><p>{t(`landing.howItWorks.steps.${key}.copy`)}</p></div>
        </li>)}
      </ol>
    </div>
  </section>
}
