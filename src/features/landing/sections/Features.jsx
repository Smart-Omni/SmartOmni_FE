import { useI18n } from '@/shared/i18n'
import { SectionHeading } from '../components/SectionHeading'
import styles from './Features.module.css'

const features = [
  { key: 'catalog', image: '/images/features/catalog.jpg' },
  { key: 'orders', image: '/images/features/orders.jpg' },
  { key: 'inventory', image: '/images/features/inventory.jpg' },
  { key: 'team', image: '/images/features/team.jpg' },
]

export function Features() {
  const { t } = useI18n()
  return <section className={styles.section} id="features" aria-labelledby="features-title">
    <div className={styles.inner}>
      <SectionHeading
        className={styles.heading}
        id="features-title"
        eyebrow={t('landing.features.eyebrow')}
        title={t('landing.features.title')}
        description={t('landing.features.description')}
      />
      <div className={styles.list}>
        {features.map(({ key, image }, index) => {
          const even = index % 2 === 1
          return <article className={styles.feature} key={key}>
            <div className={styles.content} data-reveal={even ? 'right' : 'left'}>
              <h3>{t(`landing.features.items.${key}.title`)}</h3>
              <p>{t(`landing.features.items.${key}.copy`)}</p>
            </div>
            <span
              className={styles.number}
              data-reveal={even ? 'left' : 'right'}
              style={{ backgroundImage: `url(${image})`, '--reveal-delay': '80ms' }}
              aria-hidden="true"
            >
              {String(index + 1).padStart(2, '0')}
            </span>
          </article>
        })}
      </div>
    </div>
  </section>
}
