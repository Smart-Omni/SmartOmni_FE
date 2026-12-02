import { Check, Minus } from 'lucide-react'
import { useI18n } from '@/shared/i18n'
import { SectionHeading } from '../components/SectionHeading'
import styles from './PricingTeaser.module.css'

const plans = [
  {
    key: 'free',
    features: [
      { key: 'f1' },
      { key: 'f2' },
      { key: 'f3' },
      { key: 'f4', unavailable: true },
    ],
  },
  {
    key: 'pro',
    featured: true,
    features: [
      { key: 'f1' },
      { key: 'f2' },
      { key: 'f3' },
      { key: 'f4' },
    ],
  },
]

export function PricingTeaser() {
  const { t } = useI18n()
  return <section className={styles.section} id="pricing" aria-labelledby="pricing-title">
    <div className={styles.inner}>
      <SectionHeading
        className={styles.heading}
        id="pricing-title"
        eyebrow={t('landing.pricing.eyebrow')}
        title={t('landing.pricing.title')}
        description={t('landing.pricing.description')}
      />
      <div className={styles.grid}>
        {plans.map(({ key, features, featured }) => {
          const name = t(`landing.pricing.plans.${key}.name`)
          return <article key={key} data-gradient-rim={featured ? '' : undefined} className={`${styles.card} ${featured ? styles.premiumCard : ''}`}>
            <div className={styles.cardTop}>
              <div className={styles.planLabel}><span className={styles.plan}>{name.toUpperCase()}</span>{featured && <span className={styles.bestChoice}>{t('landing.pricing.bestChoice')}</span>}</div>
              <span className={styles.planNumber}>0{featured ? 2 : 1}</span>
            </div>
            <h3>{name}</h3>
            <p className={styles.audience}>{t(`landing.pricing.plans.${key}.audience`)}</p>
            <div className={styles.divider} />
            <ul className={styles.featureList}>
              {features.map(({ key: featureKey, unavailable }) => <li key={featureKey} className={unavailable ? styles.unavailable : undefined}>
                {unavailable ? <Minus size={17} aria-hidden="true" /> : <Check size={17} aria-hidden="true" />}
                <span>{t(`landing.pricing.plans.${key}.${featureKey}`)}</span>
              </li>)}
            </ul>
          </article>
        })}
      </div>
    </div>
  </section>
}
