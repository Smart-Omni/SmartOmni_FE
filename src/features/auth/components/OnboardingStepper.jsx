import { Check } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { ownerSteps } from '../data/onboardingContent'
import styles from './OnboardingStepper.module.css'

export function OnboardingStepper({ current, allowed }) {
  const { t } = useI18n()
  const currentLabel = t(ownerSteps[current].labelKey)
  return <nav className={styles.stepper} aria-label={t('auth.onboarding.stepperAria')}>
    <div className={styles.compact}><span>{t('auth.onboarding.stepCounter', { current: current + 1, total: ownerSteps.length })}</span><strong>{currentLabel}</strong></div>
    <div className={styles.rail} role="progressbar" aria-label={t('auth.onboarding.progressAria')} aria-valuemin={1} aria-valuemax={ownerSteps.length} aria-valuenow={current + 1} aria-valuetext={t('auth.onboarding.stepValueText', { current: current + 1, label: currentLabel })}>
      <span style={{ width: `${(current + 1) * 100 / ownerSteps.length}%` }} />
    </div>
    <ol>{ownerSteps.map((step, index) => <li key={step.path} className={`${index === current ? styles.current : ''} ${index < current ? styles.done : ''}`}>
      {index <= allowed ? <Link to={step.path} aria-current={index === current ? 'step' : undefined}>
        <span className={styles.number}>{index < current ? <Check size={16} aria-hidden="true" /> : index + 1}</span><span>{t(step.labelKey)}</span>
      </Link> : <span className={styles.locked}><span className={styles.number}>{index + 1}</span><span>{t(step.labelKey)}</span></span>}
    </li>)}</ol>
  </nav>
}
