import { Boxes, ClipboardList, Layers3 } from 'lucide-react'
import { useI18n } from '@/shared/i18n'
import { SectionHeading } from '../components/SectionHeading'
import styles from './ProblemSolution.module.css'

const pairs = [
  { key: 'catalog', icon: Layers3 },
  { key: 'orders', icon: ClipboardList },
  { key: 'inventory', icon: Boxes },
]

export function ProblemSolution() {
  const { t } = useI18n()
  return <section className={styles.section} id="solution" aria-labelledby="problem-title">
    <div className={styles.inner}>
      <SectionHeading
        id="problem-title"
        eyebrow={t('landing.problemSolution.eyebrow')}
        title={t('landing.problemSolution.title')}
        description={t('landing.problemSolution.description')}
      />
      <div className={styles.grid}>
        {pairs.map(({ key, icon: Icon }, index) => <article
          className={styles.card}
          key={key}
          data-reveal="left"
          style={{ '--reveal-delay': `${index * 90}ms` }}
        >
          <span className={styles.icon}><Icon size={23} strokeWidth={1.55} aria-hidden="true" /></span>
          <p className={styles.problem}>{t(`landing.problemSolution.pairs.${key}.problem`)}</p>
          <p className={styles.solution}>{t(`landing.problemSolution.pairs.${key}.solution`)}</p>
        </article>)}
      </div>
    </div>
  </section>
}
