import { useState, useEffect } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Boxes, ChevronDown, CircleUserRound, Clock, CreditCard, LogOut, Menu, Package, PanelLeftClose, PanelLeftOpen, Sparkles, Store, Zap } from 'lucide-react'
import { Brand } from '@/shared/components/Brand'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/ui/dialog'
import { useDemoSession } from '@/features/auth/hooks/useDemoSession'
import { signOutDemo } from '@/features/auth/lib/demoSession'
import { OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import MarketplaceWorkspace from './MarketplaceWorkspace'
import OrderHubDemo from './OrderHubDemo'
import ReturnHubDemo from './ReturnHubDemo'
import TiktokSettlements from './TiktokSettlements'
import TiktokVouchers from './TiktokVouchers'
import ShopeeVouchers from './ShopeeVouchers'
import ApiStoreSettings from '@/features/portal/ApiStoreSettings'
import ApiProducts from './ApiProducts'
import ApiInsights from './ApiInsights'
import ApiSalesInsights from './ApiSalesInsights'
import ApiShopHealth from './ApiShopHealth'
import ApiSalesCalendar from './ApiSalesCalendar'
import ApiTenants from './ApiTenants'
import ApiProfile from './ApiProfile'
import ApiUsers from './ApiUsers'
import ApiInvitations from './ApiInvitations'
import ApiBilling from './ApiBilling'
import { subscriptionApi } from '@/services/api/subscription'
import SepayVietQrModal from '@/features/portal/components/SepayVietQrModal'
import ApiCustomerLoyalty from './ApiCustomerLoyalty'
import ApiMerchantLoyalty from './ApiMerchantLoyalty'
import { canManageUsers } from '@/services/api/users'
import styles from '@/features/portal/PortalPage.module.css'
import workspace from '@/features/portal/OwnerWorkspace.module.css'
import menu from './ApiPortal.module.css'

const merchantNavigation = [
  ['Channels', Store, [
    ['/merchant/shops', 'Shop connections'],
    ['/merchant/manager/shopee-vouchers', 'Shopee vouchers'],
    ['/merchant/manager/tiktok-vouchers', 'TikTok vouchers'],
  ]],
  ['Catalog & stock', Boxes, [
    ['/merchant/manager/products', 'Products'],
    ['/merchant/manager/imports', 'Product imports log'],
  ]],
  ['Orders', Package, [
    ['/merchant/manager/orders', 'Orders & shipping'],
    ['/merchant/manager/returns', 'Returns & refunds'],
  ]],
  ['Finance', CreditCard, [
    ['/merchant/billing', 'Subscription & Billing'],
    ['/merchant/manager/settlements', 'TikTok settlements'],
  ]],
  ['Loyalty', Sparkles, [
    ['/merchant/vouchers', 'Voucher campaigns'],
    ['/merchant/voucher-results', 'Voucher requests'],
  ]],
  ['Analytics', Sparkles, [
    ['/merchant/insights/sales', 'Sales revenue'],
    ['/merchant/insights/health', 'Shop health'],
    ['/merchant/forecasts', 'AI insights'],
    ['/merchant/insights/sales-calendar', 'Sales calendar & events'],
  ]],
  ['Settings', CircleUserRound, [
    ['/merchant/settings/profile', 'Store settings'],
    ['/merchant/profile', 'Your profile'],
    ['/merchant/users', 'User accounts'],
    ['/merchant/invitations', 'Manager invitations'],
  ]],
]
const adminNavigation = [['/admin/tenants', 'Tenants'], ['/admin/profile', 'Your profile']]
const customerNavigation = [
  ['/customer', 'My membership'],
  ['/customer/loyalty', 'Loyalty points'],
  ['/customer/history', 'Claim history'],
  ['/customer/vouchers', 'Loyalty vouchers'],
]
const marketplacePages = new Set(['/merchant/shops', '/merchant/manager/orders', '/merchant/manager/returns'])

export default function ApiPortal() {
  const session = useDemoSession()
  const { pathname } = useLocation()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  if (!session) return <Navigate to={pathname.startsWith('/customer') ? '/auth/login?account=customer' : '/auth/login'} replace />
  const admin = session.role === 'SUPER_ADMIN'
  const merchant = ['TENANT_OWNER', 'TENANT_MANAGER'].includes(session.role)
  const managesInvitations = session.backendRole === 'TENANT_ADMIN' && Boolean(session.tenantId)
  const canViewInvitations = managesInvitations || session.role === 'TENANT_MANAGER'
  const customer = session.role === 'CUSTOMER'
  if (customer && !pathname.startsWith('/customer')) return <Navigate to="/customer/profile" replace />
  if (!customer && pathname.startsWith('/customer')) return <Navigate to={admin ? '/admin/profile' : '/merchant/profile'} replace />
  if (admin && !pathname.startsWith('/admin')) return <Navigate to="/admin/tenants" replace />
  if (!admin && pathname.startsWith('/admin')) return <Navigate to="/merchant/shops" replace />
  if (admin && pathname === '/admin') return <Navigate to="/admin/tenants" replace />
  if (merchant && ['/merchant/dashboard', '/merchant', '/merchant/channels'].includes(pathname)) return <Navigate to="/merchant/shops" replace />
  const groups = merchantNavigation.map(([label, Icon, items]) => [
    label, Icon, items.filter(([path]) => (
      (!['/merchant/settings/profile', '/merchant/manager/settlements', '/merchant/billing'].includes(path) || session.role === 'TENANT_OWNER')
      && (path !== '/merchant/users' || canManageUsers(session))
      && (path !== '/merchant/invitations' || canViewInvitations)
      && (session.role !== 'TENANT_MANAGER' || session.tenantId || ['/merchant/invitations', '/merchant/profile'].includes(path))
    )),
  ]).filter(([, , items]) => items.length)
  const links = customer ? [...(session.tenantId ? customerNavigation : []), ['/customer/profile', 'Your profile']] : admin ? adminNavigation : groups.flatMap(([, , items]) => items)
  const activePath = pathname === '/merchant/manager/forecasts' ? '/merchant/forecasts' : pathname
  const current = links.find(([path]) => path === activePath)
  const settings = pathname === '/merchant/settings/profile'
  const profile = ['/merchant/profile', '/admin/profile', '/customer/profile'].includes(pathname)
  const marketplacePage = marketplacePages.has(pathname)
  let content
  if (profile) {
    content = <ApiProfile key={session.id} session={session} />
  } else if (customer) {
    if (pathname === '/customer/claim') return <Navigate to="/customer/loyalty" replace />
    if (!current) return <Navigate to="/customer/profile" replace />
    content = <ApiCustomerLoyalty key={`${session.tenantId}:${session.id}`} screen={pathname} />
  } else if (pathname === '/merchant/users') {
    content = <ApiUsers session={session} />
  } else if (pathname === '/merchant/invitations' && canViewInvitations) {
    content = <ApiInvitations key={managesInvitations ? 'sent' : 'received'} manage={managesInvitations} />
  } else if (admin && pathname === '/admin/tenants') {
    content = <ApiTenants />
  } else if (settings) {
    content = session.role === 'TENANT_OWNER' && session.tenantId ? <ApiStoreSettings /> : <OwnerPanel title="Owner access required"><p>Only the tenant Owner can edit storefront settings.</p></OwnerPanel>
  } else if (!admin && (!merchant || !session.tenantId)) {
    content = <OwnerPanel title="Workspace unavailable"><p>This account has no tenant workspace assigned. Contact your administrator.</p></OwnerPanel>
  } else {
    const pages = {
      '/merchant/shops': <MarketplaceWorkspace session={session} screen="shops" />,
      '/merchant/manager/imports': <MarketplaceWorkspace session={session} screen="imports" />,
      '/merchant/manager/products': <ApiProducts />,
      '/merchant/manager/shopee-vouchers': <ShopeeVouchers />,
      '/merchant/manager/tiktok-vouchers': <TiktokVouchers />,
      '/merchant/manager/orders': <OrderHubDemo />,
      '/merchant/manager/returns': <ReturnHubDemo />,
      '/merchant/billing': session.role === 'TENANT_OWNER' ? <ApiBilling /> : <OwnerPanel title="Owner access required"><p>Only the tenant Owner can manage subscriptions and billing.</p></OwnerPanel>,
      '/merchant/manager/settlements': session.role === 'TENANT_OWNER' ? <TiktokSettlements /> : <OwnerPanel title="Owner access required"><p>Only the tenant Owner can view TikTok settlements.</p></OwnerPanel>,
      '/merchant/forecasts': <ApiInsights />,
      '/merchant/manager/forecasts': <ApiInsights />,
      '/merchant/insights/sales': <ApiSalesInsights />,
      '/merchant/insights/health': <ApiShopHealth />,
      '/merchant/insights/sales-calendar': <ApiSalesCalendar />,
      '/merchant/insights/orders': <Navigate to="/merchant/insights/health" replace />,
      '/merchant/vouchers': <ApiMerchantLoyalty key={session.tenantId} />,
      '/merchant/voucher-results': <ApiMerchantLoyalty key={session.tenantId} results />,
    }
    content = pages[pathname]
    if (!content) return <Navigate to={admin ? '/admin/tenants' : '/merchant/shops'} replace />
  }
  return <div className={merchant ? `${styles.shell} ${styles.merchantShell} ${menu.shell}` : styles.shell}
    data-sidebar-collapsed={merchant && sidebarCollapsed}>
    {merchant ? <MerchantSidebar key={pathname} groups={groups} activePath={activePath} session={session}
      collapsed={sidebarCollapsed} setCollapsed={setSidebarCollapsed} /> : <aside className={styles.sidebar} aria-label="Workspace navigation">
      <div className={styles.brand}><Brand /></div>
      <div className={styles.workspace}><span className={styles.storeIcon}><Store size={19} /></span><div><strong>{session.tenantName || 'SmartOmni'}</strong><span>{session.roleLabel}</span></div></div>
      <p className={styles.navLabel}>{admin ? 'PLATFORM' : 'WORKSPACE'}</p>
      <nav>{links.map(([path, label]) => <Link key={path} to={path} aria-current={path === pathname ? 'page' : undefined}>{label}</Link>)}</nav>
      <div className={styles.sidebarBottom}><p>Connected backend<span>{admin ? 'Platform administration' : `Tenant ${session.tenantId || '—'}`}</span></p><Button variant="ghost" onClick={() => { void signOutDemo().catch(() => { /* The local session is always cleared. */ }) }}><LogOut size={16} />Sign out</Button></div>
    </aside>}
    <div className={customer && pathname === '/customer' ? `${styles.main} ${menu.square}` : styles.main}>
      <header className={merchant ? `${styles.topbar} ${menu.topbar}` : styles.topbar}><span>{admin ? 'Platform' : 'Workspace'}<span className={styles.slash}>/</span><strong>{current?.[1] || 'Your workspace'}</strong></span><span className={styles.demoBadge}>API mode</span></header>
      <main id="main-content" tabIndex={-1} className={marketplacePage ? `${styles.content} ${styles.marketplaceContent}` : styles.content}><div className={marketplacePage ? `${workspace.page} ${workspace.marketplacePage}` : workspace.page}>
        {!settings && !profile && <div className={workspace.heading}><h1>{current?.[1] || 'Your workspace'}</h1><p>{session.name} · {session.tenantDomain || session.roleLabel}</p></div>}
        {content}
      </div></main>
    </div>
  </div>
}

function MerchantSidebar({ groups, activePath, session, collapsed, setCollapsed }) {
  const activeGroup = groups.find(([, , items]) => items.some(([path]) => path === activePath))?.[0]
  const [openGroup, setOpenGroup] = useState(activeGroup)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [isPro, setIsPro] = useState(false)
  const [summary, setSummary] = useState(null)

  const checkProStatus = () => {
    subscriptionApi.getSummary()
      .then(res => {
        setSummary(res)
        setIsPro(Boolean(res?.isPro || res?.pro || res?.planName === 'PRO'))
      })
      .catch(() => {
        subscriptionApi.getInvoices().then(list => {
          if (Array.isArray(list) && list.some(item => item.status?.toUpperCase() === 'PAID')) {
            setIsPro(true)
          }
        }).catch(() => {})
      })
  }

  useEffect(() => {
    checkProStatus()
  }, [])

  const canRenewEarly = Boolean(
    summary?.canRenewEarly || (isPro && summary?.daysRemaining !== undefined && summary.daysRemaining <= 5)
  )
  const daysRemaining = summary?.daysRemaining ?? 0
  const expiryLabel = daysRemaining > 0 ? `${daysRemaining} days remaining` : 'Expires today'

  return <aside className={menu.sidebar} aria-label="Workspace navigation" data-mobile-open={mobileOpen}>
    <div className={menu.header}>
      <Brand className={menu.wordmark} />
      <Button variant="ghost" size="icon" className={menu.desktopToggle}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!collapsed} aria-controls="merchant-navigation" onClick={() => setCollapsed(!collapsed)}>
        {collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
      </Button>
      <Button variant="ghost" size="icon" className={menu.mobileToggle} aria-label="Workspace menu"
        aria-expanded={mobileOpen} aria-controls="merchant-navigation" onClick={() => setMobileOpen(open => !open)}>
        <Menu size={18} aria-hidden="true" />
      </Button>
    </div>
    <div className={menu.body} id="merchant-navigation">
      <nav aria-label="Workspace features" className={menu.navigation}>
        {groups.map(([label, Icon, items], index) => {
          const open = openGroup === label && (!collapsed || mobileOpen)
          const groupId = `merchant-nav-group-${index}`
          return <div key={label}>
            <button type="button" className={menu.group} aria-expanded={open} aria-controls={groupId}
              data-active={activeGroup === label} title={label} onClick={() => {
                const iconOnly = collapsed && window.matchMedia('(min-width: 701px)').matches
                if (iconOnly) setCollapsed(false)
                setOpenGroup(iconOnly || !open ? label : null)
              }}>
              <Icon size={18} aria-hidden="true" />
              <span className={menu.groupLabel}>{label}</span>
              <ChevronDown size={15} aria-hidden="true" className={menu.chevron} />
            </button>
            <div id={groupId} className={menu.children} hidden={!open}>
              {items.map(([path, name]) => <Link key={path} to={path} aria-current={path === activePath ? 'page' : undefined}
                onClick={() => setMobileOpen(false)}>
                {name}
                {path === '/merchant/forecasts' && (
                  <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, background: '#dbeafe', color: '#1d4ed8', padding: '1px 5px', borderRadius: 4 }}>
                    PRO
                  </span>
                )}
              </Link>)}
            </div>
          </div>
        })}
      </nav>
      {session.role === 'TENANT_OWNER' && session.tenantId && (
        <UpgradeCard isPro={isPro} onProActivated={() => setIsPro(true)} />
      )}
      <div className={menu.account}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <strong>{session.tenantName || 'SmartOmni'}</strong>
          {isPro && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'nowrap', marginTop: 2, marginBottom: 2 }}>
              <Link
                to="/merchant/billing"
                title="SmartOmni Pro — Manage subscription"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3,
                  background: '#dcfce7',
                  color: '#15803d',
                  border: '1px solid #86efac',
                  fontSize: '9px',
                  fontWeight: 700,
                  padding: '1px 5px',
                  borderRadius: '3px',
                  textDecoration: 'none',
                  whiteSpace: 'nowrap',
                  lineHeight: '12px',
                  flexShrink: 0,
                }}
              >
                <Sparkles size={9} style={{ flexShrink: 0 }} />
                <span style={{ display: 'inline', fontSize: '9px', color: 'inherit', fontWeight: 700 }}>Pro plan</span>
              </Link>
              {canRenewEarly && (
                <Link
                  to="/merchant/billing"
                  title={`Your Pro plan expires ${summary?.periodEnd || 'soon'} (${expiryLabel}). Click to renew.`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                    background: '#fef3c7',
                    color: '#b45309',
                    border: '1px solid #fde68a',
                    fontSize: '9px',
                    fontWeight: 700,
                    padding: '1px 5px',
                    borderRadius: '3px',
                    textDecoration: 'none',
                    whiteSpace: 'nowrap',
                    lineHeight: '12px',
                    flexShrink: 0,
                  }}
                >
                  <Clock size={9} style={{ flexShrink: 0 }} />
                  <span style={{ display: 'inline', fontSize: '9px', color: 'inherit', fontWeight: 700 }}>{expiryLabel}</span>
                </Link>
              )}
            </div>
          )}
          <span>{session.roleLabel}</span>
        </div>
        <Button variant="ghost" size="icon" aria-label="Sign out" title="Sign out"
          onClick={() => { void signOutDemo().catch(() => { /* The local session is always cleared. */ }) }}>
          <LogOut size={16} aria-hidden="true" />
        </Button>
      </div>
    </div>
  </aside>
}

function UpgradeCard({ isPro, onProActivated }) {
  const [open, setOpen] = useState(false)
  const [checkoutData, setCheckoutData] = useState(null)
  const [isCheckingOut, setIsCheckingOut] = useState(false)
  const [error, setError] = useState(null)

  const handleStartCheckout = async () => {
    setIsCheckingOut(true)
    setError(null)
    try {
      const data = await subscriptionApi.checkout()
      setCheckoutData(data)
      setOpen(false)
    } catch (err) {
      setError(err.message || 'Unable to start SePay checkout. Please try again.')
    } finally {
      setIsCheckingOut(false)
    }
  }

  const handlePaymentSuccess = () => {
    onProActivated?.()
  }

  // When Pro is active, remove bulky banner to keep sidebar clean.
  // Still render SepayVietQrModal if a checkout modal is open so celebration screen displays.
  if (isPro) {
    if (checkoutData) {
      return (
        <SepayVietQrModal
          open={Boolean(checkoutData)}
          checkout={checkoutData}
          onClose={() => setCheckoutData(null)}
          onSuccess={handlePaymentSuccess}
        />
      )
    }
    return null
  }

  return <>
    <Dialog open={open} onOpenChange={setOpen}>
      <section className={menu.upgrade} aria-label="Workspace upgrade">
        <div className={menu.upgradeIntro}>
          <Sparkles size={16} aria-hidden="true" />
          <div><strong>SmartOmni Pro</strong><p>More sales channels and AI insights.</p></div>
        </div>
        <DialogTrigger asChild>
          <Button className={menu.upgradeButton} aria-label="Upgrade to Pro" title="Upgrade to Pro">
            <Zap size={16} aria-hidden="true" /><span>Upgrade to Pro</span>
          </Button>
        </DialogTrigger>
      </section>
      <DialogContent>
        <DialogTitle>Upgrade to SmartOmni Pro</DialogTitle>
        <DialogDescription>
          Expand your multichannel business and unlock AI assistance with a subscription paid through SePay.
        </DialogDescription>
        <p style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: '4px 0' }}>
          499,000 ₫ <span style={{ fontSize: '13px', fontWeight: 400, color: '#64748b' }}>/ month</span>
        </p>
        <ul className={menu.proFeatures}>
          <li>Unlimited connections to Shopee and TikTok Shop</li>
          <li>AI assistance for demand forecasting and product recommendations</li>
          <li>Automatic real-time inventory and price synchronization</li>
          <li>Automatic VietQR payments with activation within 3 seconds</li>
        </ul>
        {error && <p role="alert" style={{ color: '#dc2626', fontSize: '13px', margin: 0 }}>{error}</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button
            style={{ background: '#2563eb', color: '#ffffff' }}
            disabled={isCheckingOut}
            onClick={handleStartCheckout}
          >
            {isCheckingOut ? 'Creating VietQR...' : 'Upgrade now (VietQR)'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>

    <SepayVietQrModal
      open={Boolean(checkoutData)}
      checkout={checkoutData}
      onClose={() => setCheckoutData(null)}
      onSuccess={handlePaymentSuccess}
    />
  </>
}
