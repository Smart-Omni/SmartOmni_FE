import { StatusBadge } from '@/shared/ui/status-badge'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, PackageCheck, PackageOpen, RefreshCw, Scale, ShieldAlert, Truck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/shared/ui/button'
import { tiktokApi } from '@/services/api/tiktok'
import { useI18n } from '@/shared/i18n'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { isTiktokShopDisconnected } from './marketplaces'
import { dateTime, money } from './apiHelpers'
import { KpiGrid, StageTabs } from './ReturnHubParts'
import TiktokReturnDetail from './TiktokReturnDetail'
import { ConfirmationDialog } from './ConfirmationDialog'
import { InspectionDialog } from './ShopeeWarehouseReturns'
import { inspectionLabel, loadTiktokWarehouseReturns, pendingInspection } from './warehouseReturns'
import { FALLBACK_RETURN_STATUSES, normalizeTiktokReturn } from './tiktokReturnHub'
import styles from '@/features/portal/OwnerWorkspace.module.css'
import demo from './ReturnHubDemo.module.css'

const MAX_VISIBLE_ITEMS = 2
const PAGE_SIZE = 50
const STAGE_TAB_DEFS = [
  { id: 'need_action', labelKey: 'returns.stages.needAction' },
  { id: 'in_return_transit', labelKey: 'returns.stages.inReturnTransit' },
  { id: 'dispute', labelKey: 'returns.stages.inArbitration' },
  { id: 'completed', labelKey: 'returns.stages.completed' },
  { id: 'all', labelKey: 'returns.stages.all' },
]
const statusCode = item => typeof item === 'string' ? item : item?.code ?? item?.name

export default function TiktokReturns({ sourceSelect }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const stageTabs = useMemo(() => STAGE_TAB_DEFS.map(tab => ({ id: tab.id, label: t(tab.labelKey) })), [t])
  const [status, setStatus] = useState('')
  const [orderId, setOrderId] = useState('')
  const [tokens, setTokens] = useState([null])
  const [stage, setStage] = useState('need_action')
  const [focus, setFocus] = useState('')
  const [sortBy, setSortBy] = useState('NEWEST')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(null)
  const [approveTarget, setApproveTarget] = useState(null)
  const [inspectId, setInspectId] = useState(null)
  const [notice, setNotice] = useState(null)
  const pageToken = tokens[tokens.length - 1]

  const loader = useCallback(signal => tiktokApi.returns({ pageSize: PAGE_SIZE, status: status || undefined, orderId: orderId || undefined, pageToken: pageToken || undefined }, signal), [status, orderId, pageToken])
  const resource = useApiResource(loader)
  const warehouse = useApiResource(loadTiktokWarehouseReturns)
  const reasons = useApiResource(tiktokApi.aftersaleReasons)
  const returnStatuses = reasons.data?.returnStatuses?.map(statusCode).filter(Boolean)
  const statusOptions = returnStatuses?.length ? returnStatuses : FALLBACK_RETURN_STATUSES

  const { reload: reloadReturns } = resource
  const { reload: reloadWarehouse } = warehouse
  const reloadAll = useCallback(() => { reloadReturns(); reloadWarehouse() }, [reloadReturns, reloadWarehouse])

  useEffect(() => {
    window.addEventListener('focus', reloadAll)
    return () => window.removeEventListener('focus', reloadAll)
  }, [reloadAll])

  const rows = useMemo(() => (resource.data?.returns || []).map(raw => normalizeTiktokReturn(raw, t)), [resource.data, t])

  // The newest record wins when several share a return number (records arrive newest first).
  const warehouseByReturn = useMemo(() => {
    const map = new Map()
    for (const record of warehouse.data ?? []) {
      const key = record.external_return_id
      if (key && (!map.has(key) || (pendingInspection(record) && !pendingInspection(map.get(key))))) map.set(key, record)
    }
    return map
  }, [warehouse.data])

  // Pending inspections with no request on this page would otherwise be unreachable.
  const unmatched = useMemo(() => {
    const shown = new Set(rows.map(r => warehouseByReturn.get(r.id)?.id))
    return (warehouse.data ?? []).filter(record => pendingInspection(record) && !shown.has(record.id))
  }, [rows, warehouse.data, warehouseByReturn])

  const counts = useMemo(() => {
    const result = { need_action: 0, in_return_transit: 0, dispute: 0, completed: 0, all: rows.length }
    for (const r of rows) result[r.meta.stage] += 1
    return result
  }, [rows])
  const awaitingShipment = rows.filter(r => r.meta.awaitingShipment).length
  const shipped = rows.filter(r => r.meta.shipped && r.meta.stage !== 'dispute').length
  const awaitingInspection = rows.filter(r => pendingInspection(warehouseByReturn.get(r.id))).length
  const openRefundTotal = rows.filter(r => r.meta.stage !== 'completed').reduce((sum, r) => sum + r.refundAmount, 0)

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = rows.filter(r => {
      if (stage !== 'all' && r.meta.stage !== stage) return false
      if (focus === 'awaitingShipment' && !r.meta.awaitingShipment) return false
      if (focus === 'shipped' && !r.meta.shipped) return false
      if (focus === 'inspection' && !pendingInspection(warehouseByReturn.get(r.id))) return false
      if (!q) return true
      const itemsText = r.items.map(i => `${i.sku} ${i.name}`).join(' ')
      return `${r.id} ${r.orderId} ${r.trackingNumber} ${itemsText}`.toLowerCase().includes(q)
    })
    return list.sort((a, b) => sortBy === 'AMOUNT_DESC' ? b.refundAmount - a.refundAmount : (b.createdAt ?? 0) - (a.createdAt ?? 0))
  }, [rows, stage, focus, warehouseByReturn, sortBy, query])

  function showStage(nextStage, nextFocus = '') {
    setStage(nextStage)
    setFocus(nextFocus)
  }

  function changeStatus(value) {
    setStatus(value)
    setTokens([null])
    // A status filter would otherwise be filtered again by the stage tab.
    showStage(value ? 'all' : 'need_action')
  }

  // Quick search filters this page; the order ID lookup asks TikTok, which covers every page.
  function searchOrder(value) {
    setOrderId(value)
    setQuery('')
    setTokens([null])
    showStage(value ? 'all' : 'need_action')
  }

  async function approveReturn() {
    const result = await tiktokApi.approveReturn(approveTarget.id)
    if (result?.approved === false) throw new Error(t('returns.tiktok.requestNotAccepted'))
    return result
  }

  function openDetail(id, intent = '') {
    setNotice(null)
    setSelected({ id, intent })
  }

  const disconnected = isTiktokShopDisconnected(resource)
  const toggle = (nextStage, nextFocus) => () => focus === nextFocus ? showStage('all') : showStage(nextStage, nextFocus)

  return (
    <div className={demo.hub}>
      <OwnerPanel title={t('returns.common.overviewTitle')}>
        <KpiGrid cards={[
          { label: t('returns.kpi.needAction'), value: counts.need_action, hint: t('returns.kpi.needActionHintTiktok'), icon: AlertTriangle, color: '#dc2626', tone: 'kpiAction', active: stage === 'need_action', onClick: () => showStage('need_action') },
          { label: t('returns.kpi.awaitingBuyerShipment'), value: awaitingShipment, hint: t('returns.kpi.awaitingBuyerShipmentHint'), icon: PackageOpen, color: '#d97706', tone: 'kpiUrgent', active: focus === 'awaitingShipment', onClick: toggle('in_return_transit', 'awaitingShipment') },
          { label: t('returns.kpi.returningToShop'), value: shipped, hint: t('returns.kpi.returningToShopHintTiktok'), icon: Truck, color: '#2563eb', tone: 'kpiWarehouse', active: focus === 'shipped', onClick: toggle('in_return_transit', 'shipped') },
          { label: t('returns.kpi.awaitingInspection'), value: warehouse.data ? awaitingInspection : '—', hint: t('returns.kpi.awaitingInspectionHint'), icon: PackageCheck, color: '#2563eb', tone: 'kpiWarehouse', active: focus === 'inspection', onClick: toggle('all', 'inspection') },
          { label: t('returns.kpi.inArbitration'), value: counts.dispute, hint: t('returns.kpi.inArbitrationHint'), icon: Scale, color: '#7c3aed', tone: 'kpiDispute', active: stage === 'dispute', onClick: () => showStage('dispute') },
          { label: t('returns.kpi.openRefundValue'), value: money(openRefundTotal), hint: t('returns.kpi.openRefundValueHint'), icon: ShieldAlert, tone: 'kpiTotal', active: stage === 'all' && !focus, onClick: () => showStage('all') },
        ]} />
      </OwnerPanel>

      <OwnerPanel title={t('returns.common.requestsTitle')}>
        <StageTabs tabs={stageTabs} stage={stage} counts={counts} onSelect={id => showStage(id)} />

        <form className={styles.filters} onSubmit={event => event.preventDefault()}>
          {sourceSelect}

          <label className={styles.field}>
            {t('returns.common.returnStatus')}
            <select value={status} onChange={e => changeStatus(e.target.value)}>
              <option value="">{t('returns.common.allStatuses')}</option>
              {statusOptions.map(value => <option key={value}>{value}</option>)}
            </select>
          </label>

          <label className={styles.field}>
            {t('returns.common.sortBy')}
            <select value={sortBy} onChange={e => setSortBy(e.target.value)}>
              <option value="NEWEST">{t('returns.common.sortNewest')}</option>
              <option value="AMOUNT_DESC">{t('returns.common.sortAmountDesc')}</option>
            </select>
          </label>

          <label className={styles.field}>
            {t('returns.common.quickSearch')}
            <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t('returns.tiktok.searchPlaceholder')} />
          </label>

          <div className={styles.actions}>
            <Button type="button" size="sm" variant="outline" disabled={resource.loading} onClick={reloadAll}>
              <RefreshCw size={14} /> {resource.loading ? t('returns.common.loading') : t('returns.common.refreshReturns')}
            </Button>
          </div>
        </form>

        {orderId && (
          <div className={styles.actions}>
            <span className={styles.note}>{t('returns.tiktok.showingForOrder', { orderId })}</span>
            <Button size="sm" variant="outline" onClick={() => searchOrder('')}>{t('returns.tiktok.clearOrderSearch')}</Button>
          </div>
        )}
        <Feedback value={notice} />
        {warehouse.error && (
          <>
            <Feedback value={{ error: true, message: t('returns.common.warehouseLoadError', { error: warehouse.error }) }} />
            <Button size="sm" variant="outline" onClick={warehouse.reload}>{t('returns.common.retryInspections')}</Button>
          </>
        )}
        {disconnected ? (
          <>
            <Feedback value={{ error: true, message: t('returns.tiktok.disconnected') }} />
            <Button variant="outline" onClick={() => navigate('/merchant/shops?marketplace=tiktok-shop')}>{t('returns.tiktok.connectShop')}</Button>
          </>
        ) : <ResourceState resource={resource} />}

        {!resource.loading && !resource.error && (visible.length ? (
          <DataTable
            label={t('returns.tiktok.tableLabel')}
            headings={[
              t('returns.tiktok.headings.returnChannel'),
              t('returns.tiktok.headings.returnedItems'),
              t('returns.tiktok.headings.refund'),
              t('returns.tiktok.headings.status'),
              t('returns.tiktok.headings.reason'),
              t('returns.tiktok.headings.warehouseInspection'),
              t('returns.tiktok.headings.actions'),
            ]}
          >
            {visible.map(ret => {
              const shownItems = ret.items.slice(0, MAX_VISIBLE_ITEMS)
              const extraCount = ret.items.length - shownItems.length
              const record = warehouseByReturn.get(ret.id)
              return (
                <tr key={ret.id} className={ret.meta.stage === 'dispute' ? demo.rowDispute : ''}>
                  <td>
                    <strong>{ret.id}</strong>
                    <p className={styles.note}>{t('returns.common.orderLabel', { orderId: ret.orderId })}</p>
                    <p>
                      <span className={`${demo.channelBadge} ${demo.channelTiktok}`}>TikTok Shop</span>
                      <span className={demo.typeBadge}>{ret.refundOnly ? t('returns.common.refundOnly') : t('returns.common.returnAndRefund')}</span>
                    </p>
                  </td>
                  <td>
                    <div className={demo.itemPreview}>
                      {shownItems.length ? shownItems.map(item => (
                        <div key={item.sku + item.name}>
                          <strong>{item.qty}×</strong>{' '}
                          <span className={demo.itemName} title={item.name}>{item.name}</span>
                          <div className={demo.skuCode}>{[item.sku, item.variant].filter(Boolean).join(' · ')}</div>
                        </div>
                      )) : <span className={styles.note}>—</span>}
                      {extraCount > 0 && (
                        <button type="button" className={demo.moreItemsBtn} onClick={() => openDetail(ret.id)}>
                          {t('returns.common.moreItems', { count: extraCount })}
                        </button>
                      )}
                    </div>
                  </td>
                  <td>
                    <strong style={{ whiteSpace: 'nowrap' }}>{money(ret.refundAmount)}</strong>
                    {ret.shippingRefund > 0 && <p className={styles.note}>{t('returns.tiktok.includesShipping', { amount: money(ret.shippingRefund) })}</p>}
                  </td>
                  <td>
                    <StatusBadge status={ret.meta.cls === 'statusDispute' ? 'IN_ARBITRATION' : ret.rawStatus}>{ret.meta.label}</StatusBadge>
                    {ret.createdAt && <p className={styles.note}>{t('returns.tiktok.createdAt', { date: dateTime(ret.createdAt) })}</p>}
                    {ret.trackingNumber && <p className={styles.note}>{t('returns.common.returnTrackingPrefix')} <strong>{ret.trackingNumber}</strong></p>}
                  </td>
                  <td>{ret.reasonText}</td>
                  <td>
                    {warehouse.loading ? t('returns.common.loading') : warehouse.error ? t('returns.common.unavailable') : record ? inspectionLabel(record) : '—'}
                  </td>
                  <td>
                    <div className={demo.compactActions}>
                      {ret.meta.canDecide && (
                        <>
                          <Button onClick={() => { setNotice(null); setApproveTarget(ret) }}>
                            {ret.meta.shipped ? t('returns.tiktok.confirmReceiptRefund') : ret.refundOnly ? t('returns.common.acceptRefund') : t('returns.tiktok.approveReturn')}
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => openDetail(ret.id, 'reject')}>{t('returns.tiktok.rejectReturn')}</Button>
                        </>
                      )}
                      {record && (
                        <Button size="sm" variant="outline" onClick={() => setInspectId(record.id)}>
                          {pendingInspection(record) ? t('returns.common.inspect') : t('returns.common.viewInspection')}
                        </Button>
                      )}
                      <Button variant="outline" onClick={() => openDetail(ret.id)}>{t('returns.common.reviewReturn')}</Button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </DataTable>
        ) : (
          <>
            <p className={styles.empty}>{t('returns.common.noMatchingReturns')}</p>
            {query.trim() && (
              <Button size="sm" variant="outline" onClick={() => searchOrder(query.trim())}>
                {t('returns.tiktok.searchAllPagesForOrder', { orderId: query.trim() })}
              </Button>
            )}
          </>
        ))}
        {!resource.loading && !resource.error && (tokens.length > 1 || resource.data?.nextPageToken) && (
          <div className={`${styles.actions} ${styles.pagination}`}>
            <Button variant="secondary" disabled={tokens.length === 1} onClick={() => setTokens(tokens.slice(0, -1))}>{t('returns.common.previousPage')}</Button>
            <span>{t('returns.common.pageNumber', { page: tokens.length })}{resource.data?.totalCount != null && t('returns.tiktok.returnsCountSuffix', { count: resource.data.totalCount })} · {t('returns.common.countsApplyToPage')}</span>
            <Button variant="secondary" disabled={!resource.data?.nextPageToken} onClick={() => setTokens([...tokens, resource.data.nextPageToken])}>{t('returns.common.nextPage')}</Button>
          </div>
        )}
      </OwnerPanel>

      {!resource.loading && unmatched.length > 0 && (
        <OwnerPanel title={t('returns.common.unmatchedTitle')}>
          <p className={styles.note}>{t('returns.common.unmatchedNote')}</p>
          <DataTable
            label={t('returns.common.unmatchedTitle')}
            headings={[
              t('returns.common.unmatchedHeadings.returnId'),
              t('returns.common.unmatchedHeadings.order'),
              t('returns.common.unmatchedHeadings.status'),
              t('returns.common.unmatchedHeadings.action'),
            ]}
          >
            {unmatched.map(item => (
              <tr key={item.id}>
                <td>{item.external_return_id || item.id}</td>
                <td>{item.platform_order_id || item.order_id}</td>
                <td><StatusBadge status={item.marketplace_status || item.status}>{item.marketplace_status || item.status}</StatusBadge></td>
                <td><Button variant="outline" onClick={() => setInspectId(item.id)}>{t('returns.common.inspect')}</Button></td>
              </tr>
            ))}
          </DataTable>
        </OwnerPanel>
      )}

      {inspectId !== null && <InspectionDialog key={inspectId} returnId={inspectId} close={() => setInspectId(null)} reload={reloadAll} />}

      {approveTarget && (
        <ConfirmationDialog
          title={approveTarget.meta.shipped ? t('returns.tiktok.confirmReceiptRefund') : approveTarget.refundOnly ? t('returns.common.acceptRefund') : t('returns.tiktok.approveReturn')}
          description={approveTarget.meta.shipped
            ? t('returns.tiktok.confirmShippedDesc', { id: approveTarget.id, amount: money(approveTarget.refundAmount) })
            : approveTarget.refundOnly
              ? t('returns.tiktok.confirmRefundOnlyDesc', { id: approveTarget.id, amount: money(approveTarget.refundAmount) })
              : t('returns.tiktok.confirmReturnDesc', { id: approveTarget.id, amount: money(approveTarget.refundAmount) })}
          submit={approveReturn}
          close={() => setApproveTarget(null)}
          done={() => {
            setNotice({ message: t('returns.tiktok.approvedNotice', { id: approveTarget.id }) })
            setApproveTarget(null)
            reloadAll()
          }}
        />
      )}

      {selected && (
        <TiktokReturnDetail
          key={selected.id}
          returnId={selected.id}
          initialIntent={selected.intent}
          close={() => setSelected(null)}
          done={message => { setNotice({ message }); setSelected(null); reloadAll() }}
        />
      )}
    </div>
  )
}
