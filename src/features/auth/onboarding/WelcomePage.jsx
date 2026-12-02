import { CheckCircle2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { OwnerStep } from '../components/OwnerStep'
import { useOwnerOnboarding } from '../hooks/useOwnerOnboarding'
import stepStyles from '../components/OwnerStep.module.css'
import styles from './WelcomePage.module.css'

export function WelcomePage() {
  const { t } = useI18n()
  const { state, confirmedShops } = useOwnerOnboarding()
  return <OwnerStep title={t('auth.onboarding.welcome.title')} description={t('auth.onboarding.welcome.description')} eyebrow={t('auth.onboarding.welcome.eyebrow')}>
    <div className={`${stepStyles.card} ${styles.welcome}`}>
      <div className={styles.completion}><CheckCircle2 size={36} aria-hidden="true" /></div>
      <p className={styles.label}>{t('auth.onboarding.welcome.badge')}</p><h2>{state.ownerInfo.storeName}</h2>
      <p className={styles.address}>{state.ownerInfo.targetDomain}.smartomni.example <span>{t('auth.onboarding.welcome.addressStatus')}</span></p>
      <dl className={styles.summary}>
        <div><dt>{t('auth.onboarding.welcome.selectedPlan')}</dt><dd>{state.selectedPlan} <small>{t('auth.onboarding.welcome.demoSelection')}</small></dd></div>
        <div><dt>{t('auth.onboarding.welcome.confirmedDemoShops')}</dt><dd>{confirmedShops.map(shop => <span key={shop.demoKey}>{shop.name}</span>)}</dd></div>
        <div><dt>{t('auth.onboarding.welcome.initialSync')}</dt><dd>{t('auth.onboarding.welcome.completedStatus')} <small>{t('auth.onboarding.welcome.simulatedOnly')}</small></dd></div>
      </dl>
      <p className={styles.disclosure}>{t('auth.onboarding.welcome.disclosure')}</p>
      <Button asChild aria-describedby="dashboard-dependency" className={styles.dashboard}><Link to="/merchant/dashboard">{t('auth.onboarding.welcome.openDashboard')}</Link></Button>
      <p id="dashboard-dependency" className={stepStyles.note}>{t('auth.onboarding.welcome.dashboardNote')}</p>
    </div>
    <div className={stepStyles.actions}><Button asChild variant="outline"><Link to="/merchant/setup/import">{t('auth.common.back')}</Link></Button></div>
  </OwnerStep>
}
