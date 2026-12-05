import { LoadingState } from '@/shared/ui/loading-state'
import { WorkspaceState } from '@/shared/ui/workspace-state'
import { Button } from '@/shared/ui/button'
import { Link } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { isTiktokShopDisconnected } from './marketplaces'

function disconnectedMarketplace(resource, marketplace) {
  const code = resource.errorCode || ''
  if (code === 'SHOPEE_NOT_CONNECTED' || /shopee.*(?:not connected|chưa kết nối)/i.test(resource.error || '')) return 'shopee'
  if (code === 'TIKTOK_NOT_CONNECTED' || /tiktok.*(?:not connected|chưa kết nối)/i.test(resource.error || '')) return 'tiktok-shop'
  if (marketplace === 'tiktok-shop' && isTiktokShopDisconnected(resource)) return marketplace
  return null
}

export function ResourceState({ resource, marketplace }) {
  const { t } = useI18n()
  if (resource.loading) return <LoadingState title={t('channels.resourceState.loading')} />
  if (!resource.error) return null
  const provider = disconnectedMarketplace(resource, marketplace)
  if (provider) {
    const name = provider === 'shopee' ? 'Shopee' : 'TikTok Shop'
    return <WorkspaceState kind="connection" title={t('channels.resourceState.notConnectedTitle', { name })} description={t('channels.resourceState.connectPrompt', { name })}>
      <Button asChild variant="outline"><Link to={`/merchant/shops?marketplace=${provider}`}>{t('channels.resourceState.connectAction', { name })}</Link></Button>
    </WorkspaceState>
  }
  const description = resource.errorCode === 'SYNC_IN_PROGRESS' ? t('channels.resourceState.syncInProgress')
    : resource.errorStatus === 403 ? t('channels.resourceState.accessDenied')
      : resource.errorStatus >= 500 ? t('channels.resourceState.serverError') : resource.error
  return <WorkspaceState title={t('channels.resourceState.loadFailed')} description={description}>
    {resource.reload && <Button variant="outline" onClick={resource.reload}>{t('channels.resourceState.tryAgain')}</Button>}
  </WorkspaceState>
}

export function TiktokResourceState({ resource }) {
  return <ResourceState resource={resource} marketplace="tiktok-shop" />
}
