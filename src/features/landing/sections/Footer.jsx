import { Link } from 'react-router-dom'
import { Brand } from '@/shared/components/Brand'
import { useI18n } from '@/shared/i18n'
import { navigation } from '../data/content'
import styles from './Footer.module.css'

export function Footer() {
  const { t } = useI18n()
  return <footer className={styles.footer}><div className={styles.inner}>
    <div className={styles.brand}><Brand /><p>{t('landing.footer.tagline')}</p></div>
    <nav className={styles.links} aria-label={t('landing.nav.footerAria')}>{navigation.map(({ labelKey, href }) => <a href={href} key={href}>{t(labelKey)}</a>)}</nav>
    <div className={styles.actions}><Link to="/auth/login">{t('landing.actions.signIn')}</Link><Link to="/auth/register">{t('landing.actions.tryFreeTrial')}</Link></div>
  </div><div className={styles.bottom}><span>© {new Date().getFullYear()} SmartOmni</span><span>{t('landing.footer.builtFor')}</span></div></footer>
}
