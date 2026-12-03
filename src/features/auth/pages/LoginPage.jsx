import { Link, useSearchParams } from 'react-router-dom'
import { linkedShopSubdomain } from '@/services/api/storefront'
import { useI18n } from '@/shared/i18n'
import { AuthForm } from '../components/AuthForm'
import { AuthLayout } from '../components/AuthLayout'
import pageStyles from './LoginPage.module.css'

export function LoginPage() {
  const { t } = useI18n()
  const [params] = useSearchParams()
  const shop = linkedShopSubdomain(params)
  return <AuthLayout formCardClassName={pageStyles.card}
    footer={<>{t('auth.common.newToSmartOmni')} <Link to={params.get('setup') === '1' ? '/auth/register/owner' : params.get('account') === 'customer' ? `/auth/register/customer${shop ? `?subdomain=${shop}` : ''}` : '/auth/register'}>{t('auth.common.createAccount')}</Link></>}>
    <AuthForm />
  </AuthLayout>
}
