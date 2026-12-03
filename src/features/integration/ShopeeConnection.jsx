import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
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
  return <><div className={pageStyles.body}><ResourceState resource={resource} />{!resource.loading && !resource.error && <>
    {shop ? <DataTable label={t('channels.connection.tableLabel')} headings={[t('channels.connection.headings.shop'), t('channels.connection.headings.status'), t('channels.connection.headings.connected'), t('channels.connection.headings.tokenExpiry')]}><tr><td>{shop.shopName || shop.shopId}<p>{shop.shopId} · {shop.shopRegion}</p></td><td><strong>{shop.status}</strong>{provider === 'tiktok-shop' && (shop.grantedScopes?.length ? <p title={shop.grantedScopes.join(', ')}>{t('channels.connection.scopesGranted', { count: shop.grantedScopes.length })}</p> : <p className={styles.error}>{t('channels.connection.unknownScopesWarning')}</p>)}{shop.needsReconnect && <p>{t('channels.connection.needsReconnect')}</p>}{shop.lastErrorCode && <p className={styles.error}>{shop.lastErrorCode} · {dateTime(shop.lastErrorAt)}</p>}</td><td>{dateTime(shop.connectedAt)}</td><td>{shop.refreshTokenExpiresAt ? <>{dateTime(shop.refreshTokenExpiresAt)}<p>{t('channels.connection.refreshTokenHint', { date: dateTime(shop.accessTokenExpiresAt) })}</p></> : dateTime(shop.accessTokenExpiresAt)}</td></tr></DataTable> : <p className={styles.empty}>{t('channels.connection.empty', { name })}</p>}
    <div className={styles.actions}>{owner && <Button variant={shop && shop.status === 'CONNECTED' && !shop.needsReconnect ? 'outline' : undefined} disabled={action.busy} onClick={connect}>{shop ? t('channels.connection.reconnect', { name }) : t('channels.connection.connect', { name })}</Button>}<Button variant="outline" disabled={action.busy} onClick={resource.reload}>{t('channels.connection.refreshConnection')}</Button>{owner && shop && shop.status !== 'DISCONNECTED' && <Button variant="destructive" disabled={action.busy} onClick={() => setConfirm(true)}>{t('channels.connection.disconnect', { name })}</Button>}</div>
    {confirm && <div className={styles.message}><p>{t('channels.connection.disconnectConfirmText', { name })}</p><div className={styles.actions}><Button variant="secondary" onClick={() => setConfirm(false)}>{t('channels.connection.keepConnection')}</Button><Button variant="outline" disabled={action.busy} onClick={() => action.run(() => api.disconnect({ wipeCatalog: false }), t('channels.connection.disconnectedFeedback', { name }), () => { setConfirm(false); resource.reload() })}>{t('channels.connection.disconnectKeepCatalog')}</Button><Button variant="destructive" disabled={action.busy} onClick={() => action.run(() => api.disconnect({ wipeCatalog: true }), t('channels.connection.disconnectedWipedFeedback', { name }), () => { setConfirm(false); resource.reload() })}>{t('channels.connection.disconnectWipeData')}</Button></div></div>}
    {shop?.status === 'CONNECTED' && <div className={`${styles.actions} ${styles.relatedLinks}`}>
      <Button asChild variant="outline"><Link to={`/merchant/manager/imports?marketplace=${provider}`}>{t('channels.connection.importProducts')}</Link></Button>
      <Button asChild variant="outline"><Link to={`/merchant/manager/orders?source=${provider === 'shopee' ? 'shopee' : 'tiktok'}`}>{t('channels.connection.viewOrders')}</Link></Button>
      {provider === 'shopee' && <Button variant="outline" onClick={() => setShowChannels(true)}>{t('channels.connection.viewShippingChannels')}</Button>}
    </div>}
    {provider === 'shopee' && shop?.status === 'CONNECTED' && typeof shop.autoImportProducts === 'boolean' &&
      <label className={styles.field}>
        <input type="checkbox" checked={shop.autoImportProducts} disabled={!owner || action.busy}
          onChange={event => {
            const enabled = event.target.checked
            action.run(() => shopeeApi.updateSettings(enabled),
              enabled ? t('channels.connection.autoImportEnabled') : t('channels.connection.autoImportDisabled'), resource.reload)
          }} />
        {t('channels.connection.autoImportLabel')}
      </label>}
  </>}<Feedback value={action.feedback} /></div>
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
            <td>{channel.enabled == null ? t('channels.shippingChannels.statusUnknown') : channel.enabled ? t('channels.shippingChannels.enabled') : t('channels.shippingChannels.disabled')}
              <p>{channel.codEnabled == null ? t('channels.shippingChannels.codUnknown') : channel.codEnabled ? t('channels.shippingChannels.codAvailable') : t('channels.shippingChannels.codUnavailable')}</p>
            </td>
          </tr>)}
        </DataTable>
        : <p>{t('channels.shippingChannels.empty')}</p>)}
    </DialogContent>
  </Dialog>
}
