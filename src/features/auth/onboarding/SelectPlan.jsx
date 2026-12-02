import { Check, Sparkles } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { OwnerStep } from '../components/OwnerStep'
import { useOwnerOnboarding } from '../hooks/useOwnerOnboarding'
import stepStyles from '../components/OwnerStep.module.css'
import styles from './SelectPlan.module.css'

export function SelectPlan() {
  const { t } = useI18n()
  const { state, dispatch } = useOwnerOnboarding()
  const navigate = useNavigate()
  return <OwnerStep title={t('auth.onboarding.selectPlan.title')} description={t('auth.onboarding.selectPlan.description')} eyebrow={t('auth.onboarding.selectPlan.eyebrow')}>
    <fieldset className={styles.plans}><legend className="sr-only">{t('auth.onboarding.selectPlan.legend')}</legend>
      {['Free', 'Pro'].map(plan => <label key={plan} className={`${styles.plan} ${state.selectedPlan === plan ? styles.selected : ''}`}>
        <input type="radio" name="plan" aria-label={t('auth.onboarding.selectPlan.planAria', { plan })} value={plan} checked={state.selectedPlan === plan} onChange={() => dispatch({ type: 'SELECT_PLAN', plan })} />
        <span className={styles.planTop}><span className={styles.symbol}>{plan === 'Free' ? <Check size={20} aria-hidden="true" /> : <Sparkles size={20} aria-hidden="true" />}</span><span>{state.selectedPlan === plan ? t('auth.onboarding.selectPlan.selected') : t('auth.onboarding.selectPlan.selectPlan')}</span></span>
        <strong className={styles.title}>{plan}</strong>
        <span className={styles.subtitle}>{plan === 'Free' ? t('auth.onboarding.selectPlan.freeSubtitle') : t('auth.onboarding.selectPlan.proSubtitle')}</span>
        <span className={styles.detail}>{plan === 'Free' ? t('auth.onboarding.selectPlan.freeDetail') : t('auth.onboarding.selectPlan.proDetail')}</span>
        <span className={styles.description}>{plan === 'Free' ? t('auth.onboarding.selectPlan.freeDescription') : t('auth.onboarding.selectPlan.proDescription')}</span>
        <span className={styles.foot}>{plan === 'Free' ? t('auth.onboarding.selectPlan.freeFoot') : t('auth.onboarding.selectPlan.proFoot')}</span>
      </label>)}
    </fieldset>
    <p className={stepStyles.note}>{t('auth.onboarding.selectPlan.note')}</p>
    <div className={stepStyles.actions}><Button asChild variant="outline"><Link to="/merchant/dashboard">{t('auth.common.backToWorkspace')}</Link></Button><Button disabled={!state.selectedPlan} onClick={() => navigate('/merchant/setup/channels')}>{t('auth.common.continue')}</Button></div>
  </OwnerStep>
}
