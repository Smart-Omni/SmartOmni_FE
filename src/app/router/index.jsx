import { LoadingState } from '@/shared/ui/loading-state'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { RootLayout } from '@/layouts/RootLayout'
import { LandingPage } from '@/features/landing/LandingPage'
import { LoginPage } from '@/features/auth/pages/LoginPage'
import { RegisterPage } from '@/features/auth/pages/RegisterPage'
import { ManagerRegisterPage } from '@/features/auth/pages/ManagerRegisterPage'
import { OwnerOnboardingLayout } from '@/features/auth/components/OwnerOnboardingLayout'
import { OwnerBasicInfo } from '@/features/auth/onboarding/OwnerBasicInfo'
import { SelectPlan } from '@/features/auth/onboarding/SelectPlan'
import { ConfigureChannels } from '@/features/auth/onboarding/ConfigureChannels'
import { ConfigureImport } from '@/features/auth/onboarding/ConfigureImport'
import { WelcomePage } from '@/features/auth/onboarding/WelcomePage'
import { NotFoundPage } from '@/app/NotFoundPage'
import { apiMode } from '@/services/api/config'
import { tenantSubdomainFromHost } from '@/services/api/storefront'
import ApiUnavailablePage from '@/features/auth/pages/ApiUnavailablePage'
import { LegacyStoreRedirect } from './SubdomainRedirects'

const hostTenant = apiMode ? tenantSubdomainFromHost(window.location.hostname) : null

// API mode calls the real forgot/reset-password endpoints; demo mode keeps the in-browser flow.
// /reset-password is the link the auth-service puts in reset emails (SMARTOMNI_AUTH_RESET_PASSWORD_URL).
const resetPasswordRoute = path => ({ path, lazy: async () => ({ Component: apiMode ? (await import('@/features/auth/pages/ApiResetPassword')).default : (await import('@/features/auth/pages/ManagerResetPasswordPage')).default }) })

const storefrontChildren = [
  { index: true, lazy: async () => ({ Component: apiMode ? (await import('@/features/storefront/pages/ApiCatalogPage')).default : (await import('@/features/storefront/pages/CatalogPage')).CatalogPage }) },
  { path: 'flash-sale', lazy: async () => ({ Component: (await import('@/features/storefront/pages/FlashSalePage')).FlashSalePage }) },
  { path: 'assistant', lazy: async () => ({ Component: (await import('@/features/storefront/pages/ProductAssistant')).ProductAssistant }) },
  { path: 'products/:productId', lazy: async () => ({ Component: apiMode ? (await import('@/features/storefront/pages/ApiProductDetailPage')).default : (await import('@/features/storefront/pages/ProductDetailPage')).ProductDetailPage }) },
]

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    hydrateFallbackElement: <LoadingState fullPage />,
    children: [
      hostTenant
        ? {
          path: '/',
          lazy: async () => ({ Component: (await import('@/features/storefront/components/StorefrontLayout')).StorefrontLayout }),
          children: storefrontChildren,
        }
        : { path: '/', element: <LandingPage /> },
      { path: '/stores', element: <Navigate to="/" replace /> },
      { path: '/auth/login', element: <LoginPage /> },
      { path: '/merchant/channels/shopee/callback', lazy: async () => ({ Component: (await import('@/features/integration/ShopeeCallback')).default }) },
      ...['tiktok', 'tiktok-shop'].map(provider => ({ path: `/merchant/channels/${provider}/callback`, lazy: async () => ({ Component: (await import('@/features/integration/TiktokCallback')).default }) })),
      resetPasswordRoute('/auth/reset-password'),
      resetPasswordRoute('/reset-password'),
      { path: '/auth/register', element: <RegisterPage /> },
      { path: '/auth/register/manager', element: <ManagerRegisterPage /> },
      { path: '/auth/register/customer', lazy: async () => ({ Component: apiMode ? (await import('@/features/auth/pages/ApiRegisterCustomer')).default : (await import('@/features/customer/CustomerRegisterPage')).CustomerRegisterPage }) },
      { path: '/customer/login', element: <Navigate to="/auth/login?account=customer" replace /> },
      { path: '/customer/verify-email', lazy: async () => ({ Component: apiMode ? ApiUnavailablePage : (await import('@/features/customer/CustomerAuth')).CustomerAuth }) },
      { path: '/customer/reset-password', lazy: async () => ({ Component: apiMode ? (await import('@/features/auth/pages/ApiResetPassword')).default : (await import('@/features/customer/CustomerAuth')).CustomerAuth }) },
      ...['', '/profile', '/loyalty', '/claim', '/history', '/vouchers'].map(page => ({
        path: '/customer' + page,
        lazy: async () => ({ Component: apiMode ? (await import('@/features/integration/ApiPortal')).default : (await import('@/features/customer/CustomerWorkspace')).CustomerWorkspace }),
      })),
      { path: '/merchant/*', lazy: async () => ({ Component: (await import('@/features/portal/PortalPage')).PortalPage }) },
      { path: '/merchant/store-preview/:storeSlug', lazy: async () => ({ Component: (await import('@/features/storefront/components/TenantStorePreview')).default }), children: storefrontChildren },
      { path: '/admin/*', lazy: async () => ({ Component: (await import('@/features/portal/PortalPage')).PortalPage }) },
      apiMode
        ? { path: '/store/:storeSlug/*', element: <LegacyStoreRedirect /> }
        : { path: '/store/:storeSlug', lazy: async () => ({ Component: (await import('@/features/storefront/components/StorefrontLayout')).StorefrontLayout }), children: storefrontChildren },
      { path: '/auth/register/owner', lazy: async () => ({ Component: apiMode ? (await import('@/features/auth/pages/ApiRegisterOwner')).default : OwnerBasicInfo }) },
      ...['plan', 'channels', 'import', 'welcome'].map(step => ({ path: `/auth/register/owner/${step}`, element: <Navigate to={`/merchant/setup/${step}`} replace /> })),
      { path: '/merchant/setup', element: <OwnerOnboardingLayout />, children: [
        { index: true, element: <Navigate to="plan" replace /> },
        { path: 'plan', element: <SelectPlan /> },
        { path: 'channels', element: <ConfigureChannels /> },
        { path: 'import', element: <ConfigureImport /> },
        { path: 'welcome', element: <WelcomePage /> },
      ] },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
