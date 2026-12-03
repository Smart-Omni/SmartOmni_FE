import { StatusBadge } from '@/shared/ui/status-badge'
import { Button } from '@/shared/ui/button'
import { DataTable, Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { channelLabel } from '@/services/api/storefront'
import { useI18n } from '@/shared/i18n'
import { dateTime } from './apiHelpers'

export function LoyaltyResource({ resource, children }) {
  const { t } = useI18n()
  if (resource.loading) return <p role="status">{t('loyalty.resource.loading')}</p>
  if (resource.error) return <>
    <Feedback value={{ error: true, message: resource.error }} />
    <Button variant="outline" onClick={resource.reload}>{t('loyalty.resource.retry')}</Button>
  </>
  return children(resource.data)
}

export function LoyaltyResults({ resource, merchant = false }) {
  const { t } = useI18n()
  const headings = [
    t('loyalty.results.headings.campaign'),
    ...(merchant ? [t('loyalty.results.headings.customerId')] : []),
    t('loyalty.results.headings.requested'),
    t('loyalty.results.headings.status'),
    ...(merchant
      ? [t('loyalty.results.headings.details')]
      : [t('loyalty.results.headings.voucherCode'), t('loyalty.results.headings.details')]),
  ]
  return <LoyaltyResource resource={resource}>{items => items.length ? <>
    <DataTable headings={headings} label={t('loyalty.results.tableLabel')}>
      {items.map(item => <tr key={item.id}>
        <th scope="row">
          {item.campaignName}
          {merchant && (item.platform || item.shopName) && (
            <p>{[item.platform ? channelLabel(item.platform) : '', item.shopName].filter(Boolean).join(' · ')}</p>
          )}
        </th>
        {merchant && <td>{item.customerId}</td>}
        <td>{dateTime(item.requestedAt)}</td>
        <td><StatusBadge status={item.status}>{item.status}</StatusBadge></td>
        {!merchant && <td>{item.code || '—'}</td>}
        <td>{item.failureReason || '—'}</td>
      </tr>)}
    </DataTable>
    <Button variant="outline" onClick={resource.reload}>{t('loyalty.results.refresh')}</Button>
  </> : <p>{t('loyalty.results.empty')}</p>}</LoyaltyResource>
}
