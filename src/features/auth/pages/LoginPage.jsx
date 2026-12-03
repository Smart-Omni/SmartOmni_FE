import { ArrowLeft } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { linkedShopSubdomain } from '@/services/api/storefront'
import { AuthForm } from '../components/AuthForm'
import { AuthLayout } from '../components/AuthLayout'
import styles from '../components/AuthLayout.module.css'
import pageStyles from './LoginPage.module.css'

export function LoginPage() {
  const { t } = useI18n()
  const [params] = useSearchParams()
  const shop = linkedShopSubdomain(params)
  return <AuthLayout showBackLink={false} alignBackBelowInfo formCardClassName={pageStyles.card}
    footerStart={<Link to="/" className={styles.back}><ArrowLeft size={15} aria-hidden="true" />{t('auth.common.backToSmartOmni')}</Link>}
    footer={<>{t('auth.common.newToSmartOmni')} <Link to={params.get('setup') === '1' ? '/auth/register/owner' : params.get('account') === 'customer' ? `/auth/register/customer${shop ? `?subdomain=${shop}` : ''}` : '/auth/register'}>{t('auth.common.createAccount')}</Link></>}>
    <AuthForm />
  </AuthLayout>
}
