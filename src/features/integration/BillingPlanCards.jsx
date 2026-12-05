import { useState } from 'react'
import { ArrowLeftRight, BadgeCheck, Check, Cpu, Wifi } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { useI18n } from '@/shared/i18n'
import styles from './ApiBilling.module.css'
import ProMoon from './ProMoon'
import FreeSun from './FreeSun'

export default function BillingPlanCards({ isPro, loading, canRenewEarly, isCheckingOut, onCheckout }) {
  const { t, locale, pick } = useI18n()
  const [showPro, setShowPro] = useState(isPro)
  const plan = showPro ? 'pro' : 'free'
  const formatPrice = value => new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value)
  return <section className={styles.planShowcase} aria-label={t('billing.plans.title')}>
    <div className={styles.planIntro}>
      <p className={styles.eyebrow}>{t('billing.cards.yourPlans')}</p>
      <h2>{t(`billing.plans.${plan}.name`)}{!loading && showPro === isPro && <BadgeCheck className={styles.activeSeal} size={25} fill="currentColor" stroke="white" strokeWidth={2} role="img" aria-label={t('billing.cards.currentPlan')} />}</h2>
      <p className={styles.showcaseDescription}>{t(`billing.plans.${plan}.note`)}</p>
      <p className={styles.flipHint}><ArrowLeftRight size={15} aria-hidden="true" />{t('billing.cards.flipHint')}</p>
    </div>
    <div className={styles.cardColumn}>
      <button type="button" className={styles.deck} disabled={loading} onClick={() => setShowPro(value => !value)}
        aria-label={t('billing.cards.showPlan', { plan: t(`billing.plans.${showPro ? 'free' : 'pro'}.name`) })}>
        <span className={`${styles.underCard} ${showPro ? styles.underFree : styles.underPro}`} aria-hidden="true">{showPro ? 'FREE' : 'PRO'}</span>
        <span className={styles.cardRotator} data-show-pro={showPro}>
          {[true, false].map(pro => <span key={String(pro)} className={`${styles.bankCard} ${pro ? styles.bankPro : styles.bankFree}`}
            data-plan={pro ? 'pro' : 'free'} data-gradient-rim={pro ? '' : undefined} aria-hidden={pro !== showPro}>
            {pro ? <ProMoon className={styles.proMoon} /> : <FreeSun className={styles.freeSun} />}
            <span className={styles.bankHeader}><span className={styles.bankBrand}>SMARTOMNI</span><span className={styles.bankTier}>{!loading && pro === isPro && <BadgeCheck className={styles.activeSeal} size={22} fill="currentColor" stroke="white" strokeWidth={2} role="img" aria-label={t('billing.cards.currentPlan')} />}{pro ? 'PRO' : 'FREE'}</span></span>
            <span className={styles.bankChip}><Cpu size={30} strokeWidth={1} aria-hidden="true" /><Wifi size={19} strokeWidth={1.5} aria-hidden="true" /></span>
            <span className={styles.bankPrice}>{formatPrice(pro ? 499000 : 0)} <span>{t('billing.plans.perMonth')}</span></span>
            <span className={styles.bankFooter}><span>{!loading && pro === isPro ? t('billing.cards.currentPlan') : t('billing.cards.availablePlan')}</span><span>{t(`billing.plans.${pro ? 'pro' : 'free'}.name`)}</span></span>
          </span>)}
        </span>
      </button>
      <div className={styles.cardSwitch} role="group" aria-label={t('billing.cards.choosePreview')}>
        {['free', 'pro'].map(key => <button key={key} type="button" data-liquid-glass-tab="" data-gradient-rim={plan === key ? '' : undefined} aria-pressed={plan === key} disabled={loading} onClick={() => setShowPro(key === 'pro')}>{t(`billing.plans.${key}.name`)}</button>)}
      </div>
    </div>
    <div className={styles.planBenefits} aria-live="polite">
      <h3>{t('billing.cards.benefits')}</h3>
      <ul className={styles.showcaseFeatures}>{Array.from({ length: showPro ? 5 : 3 }, (_, i) => <li key={`${plan}-${i}`}><Check size={15} aria-hidden="true" /><span>{t(`billing.plans.${plan}.feature${i + 1}`)}</span></li>)}</ul>
      {showPro ? isPro && !canRenewEarly && !isCheckingOut
        ? <Button disabled>{pick('Gói Pro đang hoạt động', 'Pro plan active')}</Button>
        : <Button disabled={loading || isCheckingOut} onClick={onCheckout}>
          {isCheckingOut ? t('billing.earlyRenewal.creatingQr') : isPro ? pick('Gia hạn Pro', 'Renew Pro') : t('billing.plans.pro.upgradeButton')}
        </Button>
        : <Button variant="outline" disabled>{t(isPro ? 'billing.plans.free.inactiveButton' : 'billing.plans.free.activeButton')}</Button>}
    </div>
  </section>
}
