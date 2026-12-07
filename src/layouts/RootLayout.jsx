import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { apiMode } from '@/services/api/config'
import { currentShopSubdomain } from '@/services/api/storefront'
import styles from './RootLayout.module.css'

const titleKeys = {
  '/': 'common.titles.home',
  '/stores': 'common.titles.stores',
  '/auth/login': 'common.titles.login',
  '/auth/reset-password': 'common.titles.resetPassword',
  '/reset-password': 'common.titles.resetPassword',
  '/auth/register': 'common.titles.register',
  '/auth/register/manager': 'common.titles.registerManager',
  '/auth/register/customer': 'common.titles.registerCustomer',
  '/customer': 'common.titles.customerMembership',
  '/customer/loyalty': 'common.titles.customerLoyalty',
  '/customer/claim': 'common.titles.customerClaim',
  '/customer/history': 'common.titles.customerHistory',
  '/customer/vouchers': 'common.titles.customerVouchers',
  '/customer/login': 'common.titles.customerLogin',
  '/customer/verify-email': 'common.titles.customerVerifyEmail',
  '/customer/reset-password': 'common.titles.customerResetPassword',
  '/auth/register/owner': 'common.titles.registerOwner',
  '/merchant/setup/plan': 'common.titles.setupPlan',
  '/merchant/setup/channels': 'common.titles.setupChannels',
  '/merchant/setup/import': 'common.titles.setupImport',
  '/merchant/setup/welcome': 'common.titles.setupWelcome',
  '/admin/tenants': 'Tenants — SmartOmni',
  '/admin/security': 'Security Audit — SmartOmni',
  '/admin/tickets': 'Support Tickets — SmartOmni',
  '/admin/plans': 'Subscription Plans — SmartOmni',
  '/admin/ai-models': 'AI Models — SmartOmni',
  '/admin/profile': 'Your profile — SmartOmni',
}

export function RootLayout() {
  const { pathname } = useLocation()
  const { t, lang } = useI18n()

  useEffect(() => {
    const onTenantSubdomain = apiMode && Boolean(currentShopSubdomain())
    const storefrontSubdomainRoute = onTenantSubdomain && (pathname === '/' || pathname.startsWith('/products/') || pathname === '/flash-sale' || pathname === '/assistant')
    const key = storefrontSubdomainRoute
      ? 'common.titles.storefront'
      : titleKeys[pathname] || (pathname.startsWith('/merchant/') ? 'common.titles.merchantWorkspace' : pathname.startsWith('/admin') ? 'common.titles.adminPlatform' : pathname.startsWith('/store/') ? 'common.titles.storefront' : 'common.titles.notFound')
    document.title = t(key)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname, lang, t])

  return <><a className={styles.skipLink} href="#main-content">{t('common.skipToContent')}</a><Outlet /></>
}
