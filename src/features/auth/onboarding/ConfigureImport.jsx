import { StatusBadge } from '@/shared/ui/status-badge'
import { useEffect, useRef } from 'react'
import { CheckCircle2, Circle, CircleAlert, PauseCircle, Package, TriangleAlert } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { OwnerStep } from '../components/OwnerStep'
import { useOwnerOnboarding } from '../hooks/useOwnerOnboarding'
import { importStates, marketplaces } from '../data/onboardingContent'
import stepStyles from '../components/OwnerStep.module.css'
import styles from './ConfigureImport.module.css'

const icons = { NOT_STARTED: Circle, IN_PROGRESS: PauseCircle, COMPLETED: CheckCircle2, PARTIAL: TriangleAlert, FAILED: CircleAlert }

export function ConfigureImport() {
  const { t } = useI18n()
  const { state, dispatch, confirmedShops } = useOwnerOnboarding()
  const navigate = useNavigate()
  const status = state.initialImportStatus
  const statusHeading = useRef(null)
  const previousStatus = useRef(status)
  useEffect(() => {
    if (previousStatus.current !== status) statusHeading.current?.focus()
    previousStatus.current = status
  }, [status])
  const current = importStates[status]
  const Icon = icons[status]
  return <OwnerStep title={t('auth.onboarding.import.title')} description={t('auth.onboarding.import.description')} eyebrow={t('auth.onboarding.import.eyebrow')}>
    <div className={styles.grid}>
      <section className={stepStyles.card} aria-labelledby="import-shops"><h2 id="import-shops">{t('auth.onboarding.import.confirmedShopsTitle')}</h2>
        <ul className={styles.shops}>{confirmedShops.map(shop => <li key={shop.demoKey}><span className={styles.shopIcon}><Package size={18} aria-hidden="true" /></span><div><strong>{shop.name}</strong><p>{t('auth.onboarding.import.confirmedInPreview', { marketplace: marketplaces.find(item => item.key === shop.marketplace).name })}</p></div></li>)}</ul>
        <p className={stepStyles.note}>{t('auth.onboarding.import.confirmedShopsNote')}</p>
      </section>
      <section className={`${stepStyles.card} ${styles[status] || ''}`} aria-labelledby="sync-preview-title">
        <div className={styles.statusIcon}><Icon size={28} aria-hidden="true" /></div>
        <h2 id="sync-preview-title" ref={statusHeading} tabIndex={-1}>{t('auth.onboarding.import.syncPreviewTitle')}</h2>
        <div className={styles.statusText} role="status" aria-live="polite" aria-atomic="true"><StatusBadge status={status}>{t(current.labelKey)}</StatusBadge><p>{t(current.descriptionKey)}</p></div>
        {state.importResult && <dl className={styles.results}><div><dt>{t('auth.onboarding.import.succeededLabel')}</dt><dd>{state.importResult.succeeded}</dd></div><div><dt>{t('auth.onboarding.import.needsAttentionLabel')}</dt><dd>{state.importResult.needsAttention}</dd></div></dl>}
        {status !== 'IN_PROGRESS' && <Button variant="outline" className={styles.start} onClick={() => dispatch({ type: 'START_IMPORT' })}>{status === 'NOT_STARTED' ? t('auth.onboarding.import.startSync') : t('auth.onboarding.import.restartSync')}</Button>}
      </section>
    </div>
    {status === 'IN_PROGRESS' && <section className={styles.scenarios} aria-labelledby="demo-outcomes">
      <div><h2 id="demo-outcomes">{t('auth.onboarding.import.chooseOutcomeTitle')}</h2><p>{t('auth.onboarding.import.chooseOutcomeCopy')}</p></div>
      <div className={styles.scenarioActions}>{['COMPLETED', 'PARTIAL', 'FAILED'].map(outcome => <Button variant="outline" key={outcome} onClick={() => dispatch({ type: 'RESOLVE_IMPORT', outcome })}>{t('auth.onboarding.import.simulateOutcome', { outcome: t(`auth.onboarding.import.outcomes.${outcome}`) })}</Button>)}</div>
    </section>}
    <p className={stepStyles.note}>{t('auth.onboarding.import.footerNote')}</p>
    <div className={stepStyles.actions}><Button asChild variant="outline"><Link to="/merchant/setup/channels">{t('auth.common.back')}</Link></Button><Button disabled={status !== 'COMPLETED'} onClick={() => navigate('/merchant/setup/welcome')}>{t('auth.common.continue')}</Button></div>
  </OwnerStep>
}
