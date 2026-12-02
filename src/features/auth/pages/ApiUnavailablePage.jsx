import { Link } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { AuthLayout } from '../components/AuthLayout'
import styles from '../components/AuthForm.module.css'

export default function ApiUnavailablePage() {
  const { t } = useI18n()
  return <AuthLayout showBackLink={false} footer={<Link to="/auth/login">{t('auth.common.backToSignIn')}</Link>}><div className={styles.container}><h1>{t('auth.apiUnavailable.title')}</h1><p>{t('auth.apiUnavailable.description')}</p><Link to="/auth/register/owner">{t('auth.apiUnavailable.createOwner')}</Link><p><Link to="/auth/register/customer">{t('auth.apiUnavailable.createCustomer')}</Link></p><p><Link to="/customer/profile">{t('auth.apiUnavailable.openProfile')}</Link></p></div></AuthLayout>
}
