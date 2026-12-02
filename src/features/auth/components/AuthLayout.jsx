import { useId } from 'react'
import { ArrowLeft, Boxes, Package, ShoppingBag } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Brand } from '@/shared/components/Brand'
import { useI18n } from '@/shared/i18n'
import styles from './AuthLayout.module.css'

const benefits = [
  { key: 'products', icon: Package },
  { key: 'orders', icon: ShoppingBag },
  { key: 'inventory', icon: Boxes },
]

export function AuthLayout({ children, footer, footerStart, formCardClassName = '', showBackLink = true, showInfoCard = true, compact = false, wide = false, alignBackBelowInfo = false }) {
  const { t } = useI18n()
  const titleId = useId()
  return <main id="main-content" className={`${styles.page} ${compact ? styles.compact : ''}`} tabIndex={-1}>
    <header className={styles.header}><Brand /></header>
    <div className={`${styles.stack} ${showInfoCard ? '' : styles.standalone} ${wide ? styles.wide : ''} ${alignBackBelowInfo ? styles.balancedFooter : ''}`}>
      {showInfoCard && <aside className={styles.infoCard} aria-labelledby={titleId}>
        <p className={styles.eyebrow}>{t('auth.layout.eyebrow')}</p>
        <h2 id={titleId}>{t('auth.layout.titleLine1')}<br />{t('auth.layout.titleLine2')}</h2>
        <p className={styles.description}>{t('auth.layout.description')}</p>
        <ul className={styles.benefits}>
          {benefits.map(({ key, icon: Icon }) => <li key={key}>
            <Icon size={20} strokeWidth={1.5} aria-hidden="true" />
            <div><strong>{t(`auth.layout.benefits.${key}.title`)}</strong><p>{t(`auth.layout.benefits.${key}.copy`)}</p></div>
          </li>)}
        </ul>
      </aside>}
      <section className={`${styles.formCard} ${formCardClassName}`} aria-label={t('auth.layout.accountAccessAria')}>
        <div className={styles.formBody}>
          {children}
          {showBackLink && <Link to="/" className={styles.back}><ArrowLeft size={15} aria-hidden="true" />{t('auth.common.backToSmartOmni')}</Link>}
        </div>
        {footer && (footerStart ? <div className={styles.footerRow}>
          {footerStart}
          <p className={styles.register}>{footer}</p>
        </div> : <p className={styles.register}>{footer}</p>)}
      </section>
      {alignBackBelowInfo && footerStart && <div className={styles.lowerBack}>{footerStart}</div>}
    </div>
  </main>
}
