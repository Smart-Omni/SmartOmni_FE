import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeftRight, ArrowUpRight, Check, Cpu, Minus, Wifi } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { useI18n } from '@/shared/i18n'
import FreeSun from '@/features/integration/FreeSun'
import ProMoon from '@/features/integration/ProMoon'
import { SectionHeading } from '../components/SectionHeading'
import styles from './PricingTeaser.module.css'

const AUTO_FLIP_MS = 5000

const planFeatures = {
  free: [
    { key: 'f1' },
    { key: 'f2' },
    { key: 'f3' },
    { key: 'f4', unavailable: true },
  ],
  pro: [
    { key: 'f1' },
    { key: 'f2' },
    { key: 'f3' },
    { key: 'f4' },
  ],
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = event => setReduced(event.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  return reduced
}

export function PricingTeaser() {
  const { t, locale } = useI18n()
  const [showPro, setShowPro] = useState(true)
  const [interactionId, setInteractionId] = useState(0)
  const reducedMotion = useReducedMotion()
  const plan = showPro ? 'pro' : 'free'
  const formatPrice = value => new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value)
  const displayName = pro => pro ? t('landing.pricing.plans.pro.fullName') : t('landing.pricing.plans.free.name')

  useEffect(() => {
    if (reducedMotion) return undefined
    const timer = window.setTimeout(() => {
      setShowPro(value => !value)
    }, AUTO_FLIP_MS)
    return () => window.clearTimeout(timer)
  }, [showPro, interactionId, reducedMotion])

  function togglePlan() {
    setShowPro(value => !value)
    setInteractionId(id => id + 1)
  }

  function selectPlan(nextPro) {
    setShowPro(nextPro)
    setInteractionId(id => id + 1)
  }

  return <section className={styles.section} id="pricing" aria-labelledby="pricing-title">
    <div className={styles.inner}>
      <SectionHeading
        className={styles.heading}
        id="pricing-title"
        eyebrow={t('landing.pricing.eyebrow')}
        title={t('landing.pricing.title')}
        description={t('landing.pricing.description')}
      />
      <div className={styles.planShowcase}>
        <div className={styles.planIntro} data-reveal="left">
          <p className={styles.planEyebrow}>
            <span>0{showPro ? 2 : 1}</span>
            <span>{t('landing.pricing.planPreview')}</span>
          </p>
          <div className={styles.planHeading}>
            <h3>{displayName(showPro)}</h3>
            {showPro && <span className={styles.bestChoice}>{t('landing.pricing.bestChoice')}</span>}
          </div>
          <p className={styles.showcaseDescription}>{t(`landing.pricing.plans.${plan}.audience`)}</p>
          <p className={styles.flipHint}>
            <ArrowLeftRight size={16} aria-hidden="true" />
            <span>{t('landing.pricing.flipHint')}</span>
          </p>
        </div>

        <div className={styles.cardColumn} data-reveal="up" style={{ '--reveal-delay': '80ms' }}>
          <button
            type="button"
            className={styles.deck}
            onClick={togglePlan}
            aria-label={t('landing.pricing.showPlan', { plan: displayName(!showPro) })}
          >
            <span className={`${styles.underCard} ${showPro ? styles.underFree : styles.underPro}`} aria-hidden="true">
              {showPro ? 'FREE' : 'PRO'}
            </span>
            <span className={styles.cardRotator} data-show-pro={showPro}>
              {[true, false].map(pro => <span
                key={String(pro)}
                className={`${styles.bankCard} ${pro ? styles.bankPro : styles.bankFree}`}
                data-plan={pro ? 'pro' : 'free'}
                data-gradient-rim={pro ? '' : undefined}
                aria-hidden={pro !== showPro}
              >
                {pro ? <ProMoon className={styles.proMoon} /> : <FreeSun className={styles.freeSun} />}
                <span className={styles.bankHeader}>
                  <span className={styles.bankBrand}>SMARTOMNI</span>
                  <span className={styles.bankTier}>{pro ? 'PRO' : 'FREE'}</span>
                </span>
                <span className={styles.bankChip}>
                  <Cpu size={38} strokeWidth={1} aria-hidden="true" />
                  <Wifi size={23} strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span className={styles.bankPrice}>
                  {formatPrice(pro ? 499000 : 0)} <span>{t('landing.pricing.perMonth')}</span>
                </span>
                <span className={styles.bankFooter}>
                  <span>{pro ? t('landing.pricing.bestChoice') : t('landing.pricing.planPreview')}</span>
                  <span>{displayName(pro)}</span>
                </span>
              </span>)}
            </span>
          </button>
          <div className={styles.cardSwitch} role="group" aria-label={t('landing.pricing.choosePreview')}>
            {['free', 'pro'].map(key => <button
              key={key}
              type="button"
              data-liquid-glass-tab=""
              data-gradient-rim={plan === key ? '' : undefined}
              aria-pressed={plan === key}
              onClick={() => selectPlan(key === 'pro')}
            >
              {t(`landing.pricing.plans.${key}.name`)}
            </button>)}
          </div>
        </div>

        <div className={styles.planBenefits} data-reveal="right" style={{ '--reveal-delay': '160ms' }}>
          <h4>{t('landing.pricing.benefits')}</h4>
          <ul className={styles.showcaseFeatures}>
            {planFeatures[plan].map(({ key: featureKey, unavailable }) => <li
              key={`${plan}-${featureKey}`}
              className={unavailable ? styles.unavailable : undefined}
            >
              {unavailable ? <Minus size={18} aria-hidden="true" /> : <Check size={18} aria-hidden="true" />}
              <span>{t(`landing.pricing.plans.${plan}.${featureKey}`)}</span>
            </li>)}
          </ul>
          <Button asChild variant={showPro ? 'default' : 'outline'} className={styles.ctaButton}>
            <Link to="/auth/register">
              {t(`landing.pricing.plans.${plan}.cta`)}
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </div>
  </section>
}
