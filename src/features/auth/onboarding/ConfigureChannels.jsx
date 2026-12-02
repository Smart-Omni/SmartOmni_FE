import { useState } from 'react'
import { CheckCircle2, Circle } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { OwnerStep } from '../components/OwnerStep'
import { useOwnerOnboarding } from '../hooks/useOwnerOnboarding'
import { marketplaces } from '../data/onboardingContent'
import stepStyles from '../components/OwnerStep.module.css'
import styles from './ConfigureChannels.module.css'
import { FormField } from '../components/FormField'
import { useValidatedForm } from '../hooks/useValidatedForm'
import { demoDomainIssue } from '../lib/demoDomain'
import profileStyles from './OwnerBasicInfo.module.css'

export function ConfigureChannels() {
  const { t } = useI18n()
  const { state, dispatch, confirmedShops } = useOwnerOnboarding()
  const navigate = useNavigate()
  const form = useValidatedForm({ storeName: state.ownerInfo.storeName, targetDomain: state.ownerInfo.targetDomain })
  const [domainPreview, setDomainPreview] = useState(null)
  const detailsSaved = state.basicComplete && form.values.storeName.trim() === state.ownerInfo.storeName && form.values.targetDomain.trim() === state.ownerInfo.targetDomain
  function saveDetails(event) {
    if (!form.check(event)) return
    dispatch({ type: 'SAVE_INFO', info: { ...state.ownerInfo, ...form.values } })
  }
  const freeOccupied = state.selectedPlan === 'Free' && state.connections.length >= 1
  return <OwnerStep title={t('auth.onboarding.channels.title')} description={t('auth.onboarding.channels.description')} eyebrow={t('auth.onboarding.channels.eyebrow')}>
    <form className={stepStyles.card} noValidate onSubmit={saveDetails} aria-label={t('auth.onboarding.channels.formAria')}>
      <h2>{t('auth.onboarding.channels.storeInfoTitle')}</h2><div className={stepStyles.twoColumns}>
        <FormField name="storeName" label={t('auth.common.storeName')} autoComplete="organization" placeholder={t('auth.common.storeNamePlaceholder')} value={form.values.storeName} error={form.errors.storeName} onChange={form.change} onBlur={form.blur} />
        <FormField name="targetDomain" label={t('auth.onboarding.channels.targetDomainLabel')} autoComplete="off" placeholder={t('auth.onboarding.channels.targetDomainPlaceholder')} hint={t('auth.onboarding.channels.targetDomainHint')} value={form.values.targetDomain} error={form.errors.targetDomain} onChange={form.change} onBlur={form.blur} />
      </div>
      <section className={profileStyles.domainPreview} aria-label={t('auth.onboarding.channels.addressSetupAria')}><h2>{t('auth.onboarding.channels.addressSetupTitle')}</h2><p>{form.values.targetDomain.trim() || t('auth.onboarding.channels.targetDomainPlaceholder')}.smartomni.example</p><Button type="button" variant="outline" onClick={() => setDomainPreview({ value: form.values.targetDomain, error: demoDomainIssue(form.values.targetDomain) })}>{t('auth.onboarding.channels.checkAvailability')}</Button>{domainPreview?.value === form.values.targetDomain && <p role={domainPreview.error ? 'alert' : 'status'}>{domainPreview.error || t('auth.onboarding.channels.addressAvailable')}</p>}</section>
      <div className={stepStyles.actions}><p className={stepStyles.note}>{detailsSaved ? t('auth.onboarding.channels.detailsSavedNote') : t('auth.onboarding.channels.saveBeforeConnectingNote')}</p><Button type="submit" variant="outline" disabled={detailsSaved}>{detailsSaved ? t('auth.onboarding.channels.detailsSavedButton') : t('auth.onboarding.channels.saveDetailsButton')}</Button></div>
    </form>
    <div className={styles.context}><span className={stepStyles.badge}>{t('auth.onboarding.channels.planBadge', { plan: state.selectedPlan })}</span><p>{state.selectedPlan === 'Free' ? t('auth.onboarding.channels.freeLimitNote') : t('auth.onboarding.channels.proLimitNote')}</p></div>
    <div className={stepStyles.twoColumns}>
      {marketplaces.map(marketplace => {
        const shop = state.connections.find(connection => connection.marketplace === marketplace.key)
        const confirmed = shop?.status === 'CONFIRMED'
        return <section className={stepStyles.card} key={marketplace.key} aria-labelledby={`channel-${marketplace.key}`}>
          <div className={styles.channelHeader}><MarketplaceLogo marketplace={marketplace.key} size={48} decorative /><div><h2 id={`channel-${marketplace.key}`}>{marketplace.name}</h2><p>{t('auth.onboarding.channels.connectionPreview')}</p></div></div>
          <p className={styles.description}>{t(marketplace.descriptionKey)}</p>
          <div className={`${styles.status} ${confirmed ? styles.confirmed : ''}`} role="status" aria-live="polite">
            {confirmed ? <CheckCircle2 size={16} aria-hidden="true" /> : <Circle size={16} aria-hidden="true" />}
            <span>{confirmed ? t('auth.onboarding.channels.statusConfirmed') : shop ? t('auth.onboarding.channels.statusAwaiting') : t('auth.onboarding.channels.statusNotConnected')}</span>
          </div>
          {shop ? <>
            <div className={styles.shop}><strong>{shop.name}</strong><p>{t('auth.onboarding.channels.sampleFixtureNote')}</p></div>
            {!confirmed && <Button variant="outline" className={styles.action} aria-label={t('auth.onboarding.channels.confirmShopAria', { marketplace: marketplace.name })} onClick={() => dispatch({ type: 'CONFIRM_SHOP', marketplace: marketplace.key })}>{t('auth.onboarding.channels.confirmShop')}</Button>}
            <Button variant="ghost" className={styles.action} onClick={() => dispatch({ type: 'REMOVE_SHOP', marketplace: marketplace.key })}>{t('auth.onboarding.channels.removeShop', { marketplace: marketplace.name })}</Button>
          </> : <>
            <Button variant="outline" className={styles.action} disabled={freeOccupied || !detailsSaved} onClick={() => dispatch({ type: 'BEGIN_SHOP', marketplace: marketplace.key })}>{t('auth.onboarding.channels.connectShop', { marketplace: marketplace.name })}</Button>
            {freeOccupied && <p className={stepStyles.note}>{t('auth.onboarding.channels.freeAllowanceUsed')}</p>}
          </>}
        </section>
      })}
    </div>
    <p className={stepStyles.note}>{t('auth.onboarding.channels.footerNote')}</p>
    <div className={stepStyles.actions}><Button asChild variant="outline"><Link to="/merchant/setup/plan">{t('auth.common.back')}</Link></Button><Button disabled={!detailsSaved || !confirmedShops.length} onClick={() => navigate('/merchant/setup/import')}>{t('auth.onboarding.channels.continueToImport')}</Button></div>
  </OwnerStep>
}
