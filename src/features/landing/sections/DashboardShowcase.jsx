import { useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useI18n } from '@/shared/i18n'
import { DashboardPreview } from '../components/DashboardPreview'
import { SectionHeading } from '../components/SectionHeading'
import { previewDescriptions } from '../data/content'
import styles from './DashboardShowcase.module.css'

const previewModes = ['products', 'orders', 'inventory']

export function DashboardShowcase() {
  const { t } = useI18n()
  const [activeIndex, setActiveIndex] = useState(0)

  return <section className={styles.section} id="showcase" aria-labelledby="showcase-title">
    <div className={styles.inner}>
      <SectionHeading
        id="showcase-title"
        eyebrow={t('landing.showcase.eyebrow')}
        title={t('landing.showcase.title')}
        description={t('landing.showcase.description')}
      />

      <p className={styles.description} data-reveal="up" style={{ '--reveal-delay': '60ms' }}>{t(previewDescriptions[previewModes[activeIndex]])}</p>
      <div className={styles.carousel} role="group" aria-label={t('landing.showcase.carouselAria')} data-reveal="up" style={{ '--reveal-delay': '120ms' }}>
        <div className={styles.viewport}>
          <div className={styles.track} style={{ transform: `translate3d(-${activeIndex * 100}%, 0, 0)` }}>
            {previewModes.map((mode, index) => <div
              key={mode}
              className={styles.slide}
              role="group"
              aria-roledescription="slide"
              aria-label={t('landing.showcase.slideAria', { mode: t(`landing.preview.tabs.${mode}`), current: index + 1, total: previewModes.length })}
              aria-hidden={index !== activeIndex}
              inert={index !== activeIndex}
            >
              <DashboardPreview mode={mode} />
            </div>)}
          </div>
        </div>
        <div className={styles.controls}>
          <button
            type="button"
            className={styles.arrow}
            aria-label={t('landing.showcase.previousPreview')}
            title={t('landing.showcase.previousPreview')}
            disabled={activeIndex === 0}
            onClick={() => setActiveIndex(index => index - 1)}
          >
            <ArrowLeft size={19} strokeWidth={1.7} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.arrow}
            aria-label={t('landing.showcase.nextPreview')}
            title={t('landing.showcase.nextPreview')}
            disabled={activeIndex === previewModes.length - 1}
            onClick={() => setActiveIndex(index => index + 1)}
          >
            <ArrowRight size={19} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </div>
        <span className={styles.counter} aria-live="polite" aria-atomic="true">
          {t('landing.showcase.counter', { current: String(activeIndex + 1).padStart(2, '0'), total: String(previewModes.length).padStart(2, '0') })}
        </span>
      </div>
    </div>
  </section>
}
