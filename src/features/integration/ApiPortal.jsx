import { useState, useEffect } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { ChartNoAxesCombined, HeartHandshake, Crown, History, Ticket, Award, BadgePercent, Boxes, ChevronDown, CircleUserRound, Clock, CreditCard, LogOut, Menu, Package, PanelLeftClose, PanelLeftOpen, Sparkles, Store, Zap } from 'lucide-react'
import { Brand } from '@/shared/components/Brand'
import { useI18n } from '@/shared/i18n'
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
import MerchantAccountSettings from './MerchantAccountSettings'
import ApiProducts from './ApiProducts'
import ApiInsights from './ApiInsights'
import ApiSalesInsights from './ApiSalesInsights'
import ApiShopHealth from './ApiShopHealth'
import ApiSalesCalendar from './ApiSalesCalendar'
import ApiTenants from './ApiTenants'
import ApiSecurityLogs from './ApiSecurityLogs'
import ApiSupportTickets from './ApiSupportTickets'
import ApiSubscriptionPlans from './ApiSubscriptionPlans'
import ApiAiModels from './ApiAiModels'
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
  ['portal.nav.groups.channels', Store, [
    ['/merchant/shops', 'portal.nav.items.shopConnections'],
  ]],
  ['portal.nav.groups.catalogStock', Boxes, [
    ['/merchant/manager/products', 'portal.nav.items.products'],
    ['/merchant/manager/imports', 'portal.nav.items.productImportsLog'],
  ]],
  ['portal.nav.groups.orders', Package, [
    ['/merchant/manager/orders', 'portal.nav.items.ordersShipping'],
    ['/merchant/manager/returns', 'portal.nav.items.returnsRefunds'],
  ]],
  ['portal.nav.groups.finance', CreditCard, [
    ['/merchant/billing', 'portal.nav.items.subscriptionBilling'],
    ['/merchant/manager/settlements', 'portal.nav.items.tiktokSettlements'],
  ]],
  ['portal.nav.groups.loyalty', HeartHandshake, [
    ['/merchant/manager/shopee-vouchers', 'portal.nav.items.shopeeVouchers'],
    ['/merchant/manager/tiktok-vouchers', 'portal.nav.items.tiktokVouchers'],
    ['/merchant/vouchers', 'portal.nav.items.voucherCampaigns'],
    ['/merchant/voucher-results', 'portal.nav.items.voucherRequests'],
  ]],
  ['portal.nav.groups.analytics', ChartNoAxesCombined, [
    ['/merchant/insights/sales', 'portal.nav.items.salesRevenue'],
    ['/merchant/insights/health', 'portal.nav.items.shopHealth'],
    ['/merchant/forecasts', 'portal.nav.items.aiInsights'],
    ['/merchant/insights/sales-calendar', 'portal.nav.items.salesCalendarEvents'],
  ]],
  ['portal.nav.groups.settings', CircleUserRound, [
    ['/merchant/profile', 'portal.nav.items.accountSettings'],
    ['/merchant/users', 'portal.nav.items.userAccounts'],
    ['/merchant/invitations', 'portal.nav.items.managerInvitations'],
  ]],
]
const adminNavigation = [
  ['/admin/tenants', 'portal.nav.items.tenants'],
  ['/admin/security', 'Security Audit'],
  ['/admin/tickets', 'Support Tickets'],
  ['/admin/plans', 'Subscription Plans'],
  ['/admin/ai-models', 'AI Models'],
  ['/admin/profile', 'portal.nav.items.yourProfile'],
]
const customerNavigation = [['/customer', 'portal.nav.items.memberRewards']]
const customerIcons = { '/customer': Award, '/customer/loyalty': BadgePercent, '/customer/history': History, '/customer/vouchers': Ticket, '/customer/profile': CircleUserRound }
const marketplacePages = new Set(['/merchant/shops', '/merchant/manager/orders', '/merchant/manager/returns'])

export default function ApiPortal() {
  const { t } = useI18n()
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
  if (!customer && pathname.startsWith('/customer')) return <Navigate to={admin ? '/admin/tenants' : '/merchant/profile'} replace />
  if (admin && !pathname.startsWith('/admin')) return <Navigate to="/admin/tenants" replace />
  if (!admin && pathname.startsWith('/admin')) return <Navigate to="/merchant/shops" replace />
  if (admin && pathname === '/admin') return <Navigate to="/admin/tenants" replace />
  if (merchant && ['/merchant/dashboard', '/merchant', '/merchant/channels'].includes(pathname)) return <Navigate to="/merchant/shops" replace />
  const groups = merchantNavigation.map(([labelKey, Icon, items]) => [
    labelKey, Icon, items.filter(([path]) => (
      (!['/merchant/settings/profile', '/merchant/manager/settlements', '/merchant/billing'].includes(path) || session.role === 'TENANT_OWNER')
      && (path !== '/merchant/users' || canManageUsers(session))
      && (path !== '/merchant/invitations' || canViewInvitations)
      && (session.role !== 'TENANT_MANAGER' || session.tenantId || ['/merchant/invitations', '/merchant/profile'].includes(path))
    )),
  ]).filter(([, , items]) => items.length)
  const links = customer ? [...(session.tenantId ? customerNavigation : []), ['/customer/profile', 'portal.nav.items.yourProfile']] : admin ? adminNavigation : groups.flatMap(([, , items]) => items)
  const activePath = pathname === '/merchant/settings/profile' ? '/merchant/profile' : pathname === '/merchant/manager/forecasts' ? '/merchant/forecasts' : pathname
  const current = links.find(([path]) => path === activePath)
  const currentLabel = current ? t(current[1]) : t('portal.shell.yourWorkspace')
  const settings = pathname === '/merchant/settings/profile'
  const billing = pathname === '/merchant/billing'
  const voucherCampaigns = ['/merchant/vouchers', '/merchant/manager/shopee-vouchers', '/merchant/manager/tiktok-vouchers', '/merchant/voucher-results'].includes(pathname)
  const salesCalendar = ['/merchant/insights/sales-calendar', '/merchant/insights/sales', '/merchant/insights/health'].includes(pathname)
  const aiInsights = ['/merchant/forecasts', '/merchant/manager/forecasts'].includes(pathname)
  const connections = pathname === '/merchant/shops'
  const catalog = ['/merchant/manager/products', '/merchant/manager/imports', '/merchant/manager/orders', '/merchant/manager/returns'].includes(pathname)
  const accountSettings = merchant && pathname === '/merchant/profile'
  const customerMembership = customer && pathname === '/customer'
  const fixedAccountWorkspace = accountSettings || customerMembership
  const fullHeightWorkspace = connections || catalog || fixedAccountWorkspace
  const profile = ['/merchant/profile', '/admin/profile', '/customer/profile'].includes(pathname)
  const marketplacePage = marketplacePages.has(pathname)
  let content
  if (merchant && settings) return <Navigate to="/merchant/profile?tab=store" replace />
  if (merchant && pathname === '/merchant/profile') {
    content = <MerchantAccountSettings key={session.id} session={session} />
  } else if (profile) {
    content = <ApiProfile key={session.id} session={session} />
  } else if (customer) {
    if (['/customer/claim', '/customer/loyalty', '/customer/vouchers', '/customer/history'].includes(pathname)) return <Navigate to={pathname === '/customer/history' ? '/customer?tab=history' : '/customer'} replace />
    if (!current) return <Navigate to="/customer/profile" replace />
    content = <ApiCustomerLoyalty key={`${session.tenantId}:${session.id}`} screen={pathname} />
  } else if (pathname === '/merchant/users') {
    content = <ApiUsers session={session} />
  } else if (pathname === '/merchant/invitations' && canViewInvitations) {
    content = <ApiInvitations key={managesInvitations ? 'sent' : 'received'} manage={managesInvitations} />
  } else if (admin && pathname === '/admin/tenants') {
    content = <ApiTenants session={session} />
  } else if (admin && pathname === '/admin/security') {
    content = <ApiSecurityLogs session={session} />
  } else if (admin && pathname === '/admin/tickets') {
    content = <ApiSupportTickets session={session} />
  } else if (admin && pathname === '/admin/plans') {
    content = <ApiSubscriptionPlans session={session} />
  } else if (admin && pathname === '/admin/ai-models') {
    content = <ApiAiModels session={session} />
  } else if (settings) {
    content = <OwnerPanel title={t('portal.access.ownerRequiredTitle')}><p>{t('portal.access.ownerStorefrontMessage')}</p></OwnerPanel>
  } else if (!admin && (!merchant || !session.tenantId)) {
    content = <OwnerPanel title={t('portal.access.workspaceUnavailableTitle')}><p>{t('portal.access.workspaceUnavailableMessage')}</p></OwnerPanel>
  } else {
    const pages = {
      '/merchant/shops': <MarketplaceWorkspace session={session} screen="shops" />,
      '/merchant/manager/imports': <MarketplaceWorkspace session={session} screen="imports" />,
      '/merchant/manager/products': <ApiProducts />,
      '/merchant/manager/shopee-vouchers': <ShopeeVouchers />,
      '/merchant/manager/tiktok-vouchers': <TiktokVouchers />,
      '/merchant/manager/orders': <OrderHubDemo />,
      '/merchant/manager/returns': <ReturnHubDemo />,
      '/merchant/billing': session.role === 'TENANT_OWNER' ? <ApiBilling /> : <OwnerPanel title={t('portal.access.ownerRequiredTitle')}><p>{t('portal.access.ownerBillingMessage')}</p></OwnerPanel>,
      '/merchant/manager/settlements': session.role === 'TENANT_OWNER' ? <TiktokSettlements /> : <OwnerPanel title={t('portal.access.ownerRequiredTitle')}><p>{t('portal.access.ownerSettlementsMessage')}</p></OwnerPanel>,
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
  return <div className={merchant || customer ? `${styles.shell} ${styles.merchantShell} ${menu.shell} ${fixedAccountWorkspace ? menu.accountShell : ''} ${customerMembership ? menu.customerShell : ''}` : styles.shell}
    data-sidebar-collapsed={(merchant || customer) && sidebarCollapsed}>
    {merchant || customer ? <WorkspaceSidebar key={`${session.id}:${session.tenantId}`} groups={customer ? [] : groups} links={customer ? links : null} activePath={activePath} session={session}
      collapsed={sidebarCollapsed} setCollapsed={setSidebarCollapsed} /> : <aside className={styles.sidebar} aria-label={t('portal.shell.workspaceNavigationAria')}>
      <div className={styles.brand}><Brand /></div>
      <div className={styles.workspace}><span className={styles.storeIcon}><Store size={19} /></span><div><strong>{session.tenantName || 'SmartOmni'}</strong><span>{session.roleLabel}</span></div></div>
      <p className={styles.navLabel}>{admin ? t('portal.shell.platformUpper') : t('portal.shell.workspaceUpper')}</p>
      <nav>{links.map(([path, labelKey]) => <Link key={path} to={path} aria-current={path === pathname ? 'page' : undefined}>{t(labelKey)}</Link>)}</nav>
      <div className={styles.sidebarBottom}><p>{t('portal.shell.connectedBackend')}<span>{admin ? t('portal.shell.platformAdministration') : t('portal.shell.tenantLabel', { id: session.tenantId || '—' })}</span></p><Button variant="ghost" onClick={() => { void signOutDemo().catch(() => { /* The local session is always cleared. */ }) }}><LogOut size={16} />{t('portal.shell.signOut')}</Button></div>
    </aside>}
    <div className={`${styles.main} ${fullHeightWorkspace ? menu.connectionsMain : ''} ${catalog ? menu.catalogMain : ''} ${fixedAccountWorkspace ? menu.accountMain : ''}`}>
      <header className={merchant || customer ? `${styles.topbar} ${menu.topbar}` : styles.topbar}><span>{admin ? t('portal.shell.platform') : t('portal.shell.workspace')}<span className={styles.slash}>/</span><strong>{currentLabel}</strong></span></header>
      <main id="main-content" tabIndex={-1} className={`${marketplacePage ? `${styles.content} ${styles.marketplaceContent}` : styles.content} ${fullHeightWorkspace ? menu.connectionsContent : ''}`}><div className={`${marketplacePage ? `${workspace.page} ${workspace.marketplacePage}` : workspace.page} ${fullHeightWorkspace ? menu.connectionsPage : ''}`}>
        {!settings && !billing && !aiInsights && !voucherCampaigns && !salesCalendar && !profile && !customer && !fullHeightWorkspace && <div className={workspace.heading}><h1>{currentLabel}</h1>{!merchant && <p>{session.name} · {session.tenantDomain || session.roleLabel}</p>}</div>}
        {content}
      </div></main>
    </div>
  </div>
}

function WorkspaceSidebar({ groups, links, activePath, session, collapsed, setCollapsed }) {
  const { t } = useI18n()
  const activeGroup = groups.find(([, , items]) => items.some(([path]) => path === activePath))?.[0]
  const [groupSelection, setGroupSelection] = useState(null)
  const openGroup = groupSelection?.path === activePath ? groupSelection.group : activeGroup
  const [mobileOpen, setMobileOpen] = useState(false)
  const [isPro, setIsPro] = useState(null)
  const [summary, setSummary] = useState(null)

  useEffect(() => {
    let active = true
    let requestId = 0
    const refresh = () => {
      if (!session.tenantId || session.role === 'CUSTOMER') return
      const id = ++requestId
      subscriptionApi.getSummary().then(res => {
        if (!active || id !== requestId) return
        setSummary(res)
        setIsPro(Boolean(res?.isPro ?? res?.pro ?? (res?.planName === 'PRO')))
      }).catch(() => { /* Keep the last confirmed plan; unknown is not Free. */ })
    }
    const activated = () => {
      ++requestId
      setIsPro(true)
    }
    refresh()
    window.addEventListener('focus', refresh)
    window.addEventListener('subscription-activated', activated)
    return () => {
      active = false
      window.removeEventListener('focus', refresh)
      window.removeEventListener('subscription-activated', activated)
    }
  }, [session.tenantId, session.role])

  const canRenewEarly = Boolean(
    summary?.canRenewEarly || (isPro && summary?.daysRemaining !== undefined && summary.daysRemaining <= 5)
  )
  const daysRemaining = summary?.daysRemaining ?? 0
  const expiryLabel = daysRemaining > 0 ? t('portal.shell.daysRemaining', { count: daysRemaining }) : t('portal.shell.expiresToday')

  return <aside className={menu.sidebar} aria-label={t('portal.shell.workspaceNavigationAria')} data-mobile-open={mobileOpen}>
    <div className={menu.header}>
      <Brand className={menu.wordmark} />
      <Button variant="ghost" size="icon" className={menu.desktopToggle}
        aria-label={collapsed ? t('portal.shell.expandSidebar') : t('portal.shell.collapseSidebar')}
        title={collapsed ? t('portal.shell.expandSidebar') : t('portal.shell.collapseSidebar')}
        aria-expanded={!collapsed} aria-controls="merchant-navigation" onClick={() => setCollapsed(!collapsed)}>
        {collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
      </Button>
      <Button variant="ghost" size="icon" className={menu.mobileToggle} aria-label={t('portal.shell.workspaceMenuAria')}
        aria-expanded={mobileOpen} aria-controls="merchant-navigation" onClick={() => setMobileOpen(open => !open)}>
        <Menu size={18} aria-hidden="true" />
      </Button>
    </div>
    <div className={menu.body} id="merchant-navigation">
      <nav aria-label={t('portal.shell.workspaceFeaturesAria')} className={menu.navigation}>
        {links?.map(([path, labelKey]) => {
          const Icon = customerIcons[path] || CircleUserRound
          return <Link key={path} to={path} className={menu.directLink}
            title={t(labelKey)} aria-current={path === activePath ? 'page' : undefined}
            onClick={() => setMobileOpen(false)}>
            <Icon size={18} aria-hidden="true" /><span className={menu.groupLabel}>{t(labelKey)}</span>
          </Link>
        })}
        {groups.map(([labelKey, Icon, items], index) => {
          const label = t(labelKey)
          const open = openGroup === labelKey && (!collapsed || mobileOpen)
          const groupId = `merchant-nav-group-${index}`
          return <div key={labelKey}>
            <button type="button" className={menu.group} aria-expanded={open} aria-controls={groupId}
              data-active={activeGroup === labelKey} title={label} onClick={() => {
                const iconOnly = collapsed && window.matchMedia('(min-width: 701px)').matches
                if (iconOnly) setCollapsed(false)
                setGroupSelection({ path: activePath, group: iconOnly || !open ? labelKey : null })
              }}>
              <Icon size={18} aria-hidden="true" />
              <span className={menu.groupLabel}>{label}</span>
              <ChevronDown size={15} aria-hidden="true" className={menu.chevron} />
            </button>
            <div id={groupId} className={menu.children} hidden={!open}>
              {items.map(([path, nameKey]) => <Link key={path} to={path} aria-current={path === activePath ? 'page' : undefined}
                onClick={() => setMobileOpen(false)}>
                {t(nameKey)}
                {path === '/merchant/forecasts' && (
                  <span className={`${menu.proBadge} ${menu.proFeatureBadge}`}>
                    {t('portal.shell.proBadge')}
                  </span>
                )}
              </Link>)}
            </div>
          </div>
        })}
      </nav>
      {session.role === 'TENANT_OWNER' && session.tenantId && isPro !== null && (
        <UpgradeCard isPro={isPro} onProActivated={() => setIsPro(true)} />
      )}
      <div className={menu.account}>
        <div className={menu.accountInfo}>
          <strong>{session.role === 'CUSTOMER' ? session.name : session.tenantName || 'SmartOmni'}</strong>
          {isPro && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'nowrap', marginTop: 2, marginBottom: 2 }}>
              <Link
                to="/merchant/billing"
                title={t('portal.shell.proPlanTitle')}
                className={menu.proBadge}
              >
                <Crown size={12} aria-hidden="true" />
                <span>{t('portal.shell.proPlan')}</span>
              </Link>
              {canRenewEarly && (
                <Link
                  to="/merchant/billing"
                  title={t('portal.shell.proExpiresTitle', { date: summary?.periodEnd || t('portal.shell.soon'), expiryLabel })}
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
        <Button variant="ghost" size="icon" aria-label={t('portal.shell.signOut')} title={t('portal.shell.signOut')}
          onClick={() => { void signOutDemo().catch(() => { /* The local session is always cleared. */ }) }}>
          <LogOut size={16} aria-hidden="true" />
        </Button>
      </div>
    </div>
  </aside>
}

function UpgradeCard({ isPro, onProActivated }) {
  const { t } = useI18n()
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
      setError(err.message || t('portal.upgrade.checkoutError'))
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
      <section className={menu.upgrade} aria-label={t('portal.upgrade.sectionAria')}>
        <div className={menu.upgradeIntro}>
          <Sparkles size={16} aria-hidden="true" />
          <div><strong>{t('portal.upgrade.title')}</strong><p>{t('portal.upgrade.subtitle')}</p></div>
        </div>
        <DialogTrigger asChild>
          <Button className={menu.upgradeButton} aria-label={t('portal.upgrade.button')} title={t('portal.upgrade.button')}>
            <Zap size={16} aria-hidden="true" /><span>{t('portal.upgrade.button')}</span>
          </Button>
        </DialogTrigger>
      </section>
      <DialogContent>
        <DialogTitle>{t('portal.upgrade.dialogTitle')}</DialogTitle>
        <DialogDescription>
          {t('portal.upgrade.dialogDescription')}
        </DialogDescription>
        <p style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: '4px 0' }}>
          499,000 ₫ <span style={{ fontSize: '13px', fontWeight: 400, color: '#64748b' }}>{t('portal.upgrade.perMonth')}</span>
        </p>
        <ul className={menu.proFeatures}>
          <li>{t('portal.upgrade.features.unlimitedChannels')}</li>
          <li>{t('portal.upgrade.features.aiAssistance')}</li>
          <li>{t('portal.upgrade.features.realtimeSync')}</li>
          <li>{t('portal.upgrade.features.vietQrActivation')}</li>
        </ul>
        {error && <p role="alert" style={{ color: '#dc2626', fontSize: '13px', margin: 0 }}>{error}</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
          <Button variant="outline" onClick={() => setOpen(false)}>{t('portal.upgrade.cancel')}</Button>
          <Button
            style={{ background: '#2563eb', color: '#ffffff' }}
            disabled={isCheckingOut}
            onClick={handleStartCheckout}
          >
            {isCheckingOut ? t('portal.upgrade.creatingVietQr') : t('portal.upgrade.upgradeNowVietQr')}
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
