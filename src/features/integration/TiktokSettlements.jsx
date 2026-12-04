import { StatusBadge } from '@/shared/ui/status-badge'
import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/shared/ui/button'
import { tiktokApi } from '@/services/api/tiktok'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useI18n } from '@/shared/i18n'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { isTiktokShopDisconnected } from './marketplaces'
import { dateTime, money } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

const isoDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const seconds = (date, time) => Math.floor(new Date(`${date}T${time}`).getTime() / 1000)
function defaultRange() {
  const today = new Date()
  const from = new Date(today); from.setDate(today.getDate() - 29)
  return { from: isoDate(from), to: isoDate(today) }
}

export default function TiktokSettlements() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [draft, setDraft] = useState(defaultRange)
  const [range, setRange] = useState(draft)
  const [rangeError, setRangeError] = useState(null)
  const [tokens, setTokens] = useState([null])
  const pageToken = tokens[tokens.length - 1]
  const loader = useCallback(signal => tiktokApi.settlements({ fromDate: seconds(range.from, '00:00:00'), toDate: seconds(range.to, '23:59:59'), pageSize: 20, pageToken: pageToken || undefined }, signal), [range, pageToken])
  const resource = useApiResource(loader)
  const rows = resource.data?.settlements || []
  function apply(event) {
    event.preventDefault()
    if (!draft.from || !draft.to || draft.from > draft.to) return setRangeError({ error: true, message: t('billing.tiktokSettlements.invalidRange') })
    setRangeError(null); setRange({ ...draft }); setTokens([null])
  }
  return <OwnerPanel title={t('billing.tiktokSettlements.title')}>{resource.data?.estimated && <strong>{t('billing.tiktokSettlements.estimated')}</strong>}<form className={styles.filters} onSubmit={apply}>
    <label className={styles.field}>{t('billing.tiktokSettlements.fromDate')}<input type="date" required value={draft.from} onChange={event => setDraft({ ...draft, from: event.target.value })} /></label>
    <label className={styles.field}>{t('billing.tiktokSettlements.toDate')}<input type="date" required value={draft.to} onChange={event => setDraft({ ...draft, to: event.target.value })} /></label>
    <div className={styles.actions}><Button type="submit" variant="outline">{t('billing.tiktokSettlements.apply')}</Button><Button type="button" variant="outline" onClick={resource.reload}>{t('billing.tiktokSettlements.refresh')}</Button></div>
  </form>{resource.data?.source === 'ESTIMATED_FROM_ORDERS' && <p>{t('billing.tiktokSettlements.estimatedNote')}</p>}<Feedback value={rangeError} />
  {isTiktokShopDisconnected(resource) ? <><Feedback value={{ error: true, message: t('billing.tiktokSettlements.disconnected') }} /><Button variant="outline" onClick={() => navigate('/merchant/shops?marketplace=tiktok-shop')}>{t('billing.tiktokSettlements.connectButton')}</Button></> : <ResourceState resource={resource} />}
  {!resource.loading && !resource.error && <><DataTable label={t('billing.tiktokSettlements.tableLabel')} headings={[
    t('billing.tiktokSettlements.headings.orderId'),
    t('billing.tiktokSettlements.headings.statementTime'),
    t('billing.tiktokSettlements.headings.amount'),
    t('billing.tiktokSettlements.headings.status'),
    t('billing.tiktokSettlements.headings.paidTime'),
  ]}>{rows.map(item => <tr key={item.statementId}><td>{item.statementId}</td><td>{dateTime(item.statementTime)}</td><td>{money(item.settlementAmount)}<p>{item.currency}</p></td><td><StatusBadge status={item.status}>{item.status}</StatusBadge></td><td>{dateTime(item.paidTime)}</td></tr>)}</DataTable>{!rows.length && <p>{t('billing.tiktokSettlements.empty')}</p>}
    <div className={styles.actions}><Button variant="secondary" disabled={tokens.length === 1} onClick={() => setTokens(tokens.slice(0, -1))}>{t('billing.tiktokSettlements.previousPage')}</Button><span>{resource.data?.total != null ? t('billing.tiktokSettlements.pageWithTotal', { page: tokens.length, total: resource.data.total }) : t('billing.tiktokSettlements.page', { page: tokens.length })}</span><Button variant="secondary" disabled={!resource.data?.nextPageToken} onClick={() => setTokens([...tokens, resource.data.nextPageToken])}>{t('billing.tiktokSettlements.nextPage')}</Button></div></>}
  </OwnerPanel>
}
