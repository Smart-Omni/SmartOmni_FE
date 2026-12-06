import { StatusBadge } from '@/shared/ui/status-badge'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Link2, Package, RefreshCw, ShieldCheck, ShoppingBag, Store, Truck, Unplug } from 'lucide-react'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { shopeeApi } from '@/services/api/shopee'
import { isHostedDomain } from '@/services/api/storefront'
import { marketplaces } from './marketplaces'
import { DataTable, Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime, useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'
import pageStyles from './MarketplaceWorkspace.module.css'
import toggle from '@/shared/ui/setting-toggle.module.css'

// Return to the origin that holds this tab's session. TikTok matches redirect URIs exactly,
// so hosted TikTok keeps the BE default (TIKTOK_REDIRECT_URI) instead of a per-subdomain URI.
function callbackUrl(provider) {
  const { protocol, hostname, port, origin } = window.location
  const local = port && ['localhost', '127.0.0.1'].includes(hostname)
  const hosted = !port && protocol === 'https:' && isHostedDomain(hostname)
  if (local || (hosted && provider === 'shopee')) return `${origin}/merchant/channels/${provider}/callback`
}

export default function ShopeeConnection({ session, provider = 'shopee' }) {
  const { t } = useI18n()
  const { name, api } = marketplaces[provider]
  const resource = useApiResource(api.connection)
  const action = useApiAction()
  const [confirm, setConfirm] = useState(false)
  const [showChannels, setShowChannels] = useState(false)
  const shop = resource.data
  // Pick up revocation/reconnect status after returning from a provider tab.
  useEffect(() => {
    window.addEventListener('focus', resource.reload)
    const timer = setInterval(resource.reload, 60_000)
    return () => { window.removeEventListener('focus', resource.reload); clearInterval(timer) }
  }, [resource.reload])
  const owner = session.role === 'TENANT_OWNER'
  const connected = shop?.status === 'CONNECTED'
  const statusLabel = ['CONNECTED', 'DISCONNECTED', 'EXPIRED', 'ERROR'].includes(shop?.status)
    ? t(`channels.connection.statuses.${shop.status}`) : shop?.status || '—'
  async function connect() {
    await action.run(async () => {
      const result = await api.authorize(callbackUrl(provider))
      const target = new URL(result.authorizationUrl)
      if (!['https:', 'http:'].includes(target.protocol)) throw new Error(t('channels.connection.invalidAuthUrl'))
      // Stay on this origin: the callback must be able to read this tab's session.
      const redirect = target.searchParams.get('redirect_uri') || target.searchParams.get('redirect')
      if (redirect && new URL(redirect).origin !== window.location.origin) throw new Error(t('channels.connection.wrongOriginError', { origin: new URL(redirect).origin, name }))
      window.location.assign(target.href)
    }, t('channels.connection.redirecting', { name }))
  }
  return <><div className={pageStyles.body}>
    {(resource.loading || resource.error) && <div className={pageStyles.resourceState}>
      <ResourceState resource={resource} />
      {resource.loading && <div className={pageStyles.skeleton} aria-hidden="true"><span /><span /><span /></div>}
    </div>}
    {!resource.loading && !resource.error && (shop ? <>
      <div className={pageStyles.shopHeader}>
        <MarketplaceLogo marketplace={provider === 'shopee' ? 'shopee' : 'tiktok'} size={48} decorative />
        <div className={pageStyles.shopIdentity}><h2>{shop.shopName || shop.shopId || '—'}</h2><span>{name}</span></div>
        <StatusBadge status={shop.needsReconnect ? 'DISCONNECTED' : shop.status}>{shop.needsReconnect ? t('channels.connection.needsReconnect') : statusLabel}</StatusBadge>
      </div>
      <div className={pageStyles.connectionGrid}>
        <div className={pageStyles.information}>
          <dl className={pageStyles.details}>
            <div><dt>{t('channels.connection.shopIdLabel')}</dt><dd>{shop.shopId || '—'}</dd></div>
            <div><dt>{t('channels.connection.regionLabel')}</dt><dd>{shop.shopRegion || '—'}</dd></div>
            <div><dt>{t('channels.connection.headings.connected')}</dt><dd>{dateTime(shop.connectedAt)}</dd></div>
            <div><dt>{t('channels.connection.headings.tokenExpiry')}</dt><dd>{dateTime(shop.refreshTokenExpiresAt || shop.accessTokenExpiresAt)}
              {shop.refreshTokenExpiresAt && <small>{t('channels.connection.refreshTokenHint', { date: dateTime(shop.accessTokenExpiresAt) })}</small>}
            </dd></div>
          </dl>
          {provider === 'tiktok-shop' && !shop.grantedScopes?.length && <p className={styles.error}>{t('channels.connection.unknownScopesWarning')}</p>}
          {shop.lastErrorCode && <p className={styles.error}>{shop.lastErrorCode} · {dateTime(shop.lastErrorAt)}</p>}
        </div>
        <div className={pageStyles.operations}>
          <h2>{t('channels.connection.manageTitle')}</h2>
          <div className={pageStyles.manageActions}>
            {owner && <Button variant={connected && !shop.needsReconnect ? 'outline' : undefined} disabled={action.busy} onClick={connect}>
              <Link2 size={16} aria-hidden="true" />{t('channels.connection.reconnect', { name })}
            </Button>}
            <Button variant="outline" disabled={action.busy} onClick={resource.reload}><RefreshCw size={16} aria-hidden="true" />{t('channels.connection.refreshConnection')}</Button>
            {owner && shop.status !== 'DISCONNECTED' && <Button variant="destructive" disabled={action.busy} onClick={() => setConfirm(true)}>
              <Unplug size={16} aria-hidden="true" />{t('channels.connection.disconnect', { name })}
            </Button>}
          </div>
          {confirm && <div className={styles.message}><p>{t('channels.connection.disconnectConfirmText', { name })}</p><div className={styles.actions}>
            <Button variant="secondary" onClick={() => setConfirm(false)}>{t('channels.connection.keepConnection')}</Button>
            <Button variant="outline" disabled={action.busy} onClick={() => action.run(() => api.disconnect({ wipeCatalog: false }), t('channels.connection.disconnectedFeedback', { name }), () => { setConfirm(false); resource.reload() })}>{t('channels.connection.disconnectKeepCatalog')}</Button>
            <Button variant="destructive" disabled={action.busy} onClick={() => action.run(() => api.disconnect({ wipeCatalog: true }), t('channels.connection.disconnectedWipedFeedback', { name }), () => { setConfirm(false); resource.reload() })}>{t('channels.connection.disconnectWipeData')}</Button>
          </div></div>}
          {connected && <div className={pageStyles.quickActions}>
            <Button asChild className={pageStyles.shortcut}><Link to={`/merchant/manager/imports?marketplace=${provider}`}><span><Package size={20} aria-hidden="true" />{t('channels.connection.importProducts')}</span><ArrowUpRight size={18} aria-hidden="true" /></Link></Button>
            <Button asChild variant="outline" className={pageStyles.shortcut}><Link to={`/merchant/manager/orders?source=${provider === 'shopee' ? 'shopee' : 'tiktok'}`}><span><ShoppingBag size={20} aria-hidden="true" />{t('channels.connection.viewOrders')}</span><ArrowUpRight size={18} aria-hidden="true" /></Link></Button>
            {provider === 'shopee' && <Button variant="outline" className={pageStyles.shortcut} onClick={() => setShowChannels(true)}><span><Truck size={20} aria-hidden="true" />{t('channels.connection.viewShippingChannels')}</span><ArrowUpRight size={18} aria-hidden="true" /></Button>}
          </div>}
        </div>
      </div>
      {connected && <footer className={pageStyles.footer}>
        {provider === 'shopee' && typeof shop.autoImportProducts === 'boolean' && <label className={toggle.control}>
          <input type="checkbox" checked={shop.autoImportProducts} disabled={!owner || action.busy}
            onChange={event => {
              const enabled = event.target.checked
              action.run(() => shopeeApi.updateSettings(enabled),
                enabled ? t('channels.connection.autoImportEnabled') : t('channels.connection.autoImportDisabled'), resource.reload)
            }} />
          {t('channels.connection.autoImportLabel')}
        </label>}
        {provider === 'tiktok-shop' && shop.grantedScopes?.length > 0 && <span title={shop.grantedScopes.join(', ')}>{t('channels.connection.scopesGranted', { count: shop.grantedScopes.length })}</span>}
        {!shop.needsReconnect && <span className={pageStyles.authorized}><ShieldCheck size={18} aria-hidden="true" />{t('channels.connection.authorizationGranted')}</span>}
      </footer>}
    </> : <div className={pageStyles.resourceState}>
      <Store size={44} strokeWidth={1.5} aria-hidden="true" />
      <h2>{t('channels.connection.empty', { name })}</h2>
      <div className={styles.actions}>
        {owner && <Button disabled={action.busy} onClick={connect}><Link2 size={16} aria-hidden="true" />{t('channels.connection.connect', { name })}</Button>}
        <Button variant="outline" disabled={action.busy} onClick={resource.reload}><RefreshCw size={16} aria-hidden="true" />{t('channels.connection.refreshConnection')}</Button>
      </div>
    </div>)}
    {action.feedback && <div className={pageStyles.feedback}><Feedback value={action.feedback} /></div>}
  </div>
  {showChannels && <ShopeeChannels close={() => setShowChannels(false)} />}
  </>
}

function ShopeeChannels({ close }) {
  const { t } = useI18n()
  const resource = useApiResource(shopeeApi.logisticsChannels)
  return <Dialog open onOpenChange={open => { if (!open) close() }}>
    <DialogContent className={`${styles.dialog} ${styles.marketplaceDialog}`}>
      <DialogTitle>{t('channels.shippingChannels.title')}</DialogTitle>
      <DialogDescription>{t('channels.shippingChannels.description')}</DialogDescription>
      <ResourceState resource={resource} />
      {!resource.loading && !resource.error && (resource.data?.length
        ? <DataTable label={t('channels.shippingChannels.tableLabel')} headings={[t('channels.shippingChannels.headings.channel'), t('channels.shippingChannels.headings.availability')]}>
          {resource.data.map(channel => <tr key={channel.channelId}>
            <td>{channel.channelName || channel.channelId}</td>
            <td><StatusBadge tone={channel.enabled ? 'success' : 'warning'}>{channel.enabled == null ? t('channels.shippingChannels.statusUnknown') : channel.enabled ? t('channels.shippingChannels.enabled') : t('channels.shippingChannels.disabled')}</StatusBadge>
              <p>{channel.codEnabled == null ? t('channels.shippingChannels.codUnknown') : channel.codEnabled ? t('channels.shippingChannels.codAvailable') : t('channels.shippingChannels.codUnavailable')}</p>
            </td>
          </tr>)}
        </DataTable>
        : <p>{t('channels.shippingChannels.empty')}</p>)}
    </DialogContent>
  </Dialog>
}
