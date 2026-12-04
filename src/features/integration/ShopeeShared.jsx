import { LoadingState } from '@/shared/ui/loading-state'
import { Button } from '@/shared/ui/button'
import { Link } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { isTiktokShopDisconnected } from './marketplaces'

export function ResourceState({ resource }) {
  const { t } = useI18n()
  return resource.loading ? <LoadingState title={t('channels.resourceState.loading')} /> : resource.error ? <><Feedback value={{ error: true, message: resource.error }} /><Button variant="outline" onClick={resource.reload}>{t('channels.resourceState.tryAgain')}</Button></> : null
}

export function TiktokResourceState({ resource }) {
  const { t } = useI18n()
  if (isTiktokShopDisconnected(resource)) return <>
    <p>{t('channels.resourceState.connectTiktokPrompt')}</p>
    <Button asChild variant="outline"><Link to="/merchant/shops?marketplace=tiktok-shop">{t('channels.resourceState.connectTiktokAction')}</Link></Button>
  </>
  return <ResourceState resource={resource} />
}
