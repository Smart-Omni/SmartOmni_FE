import { StatusBadge } from '@/shared/ui/status-badge'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Clock, PackageCheck, RefreshCw, Scale, ShieldAlert, Truck } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { shopeeApi } from '@/services/api/shopee'
import { useI18n } from '@/shared/i18n'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime, money, useApiAction } from './apiHelpers'
import TiktokReturns from './TiktokReturns'
import { KpiGrid, StageTabs } from './ReturnHubParts'
import { ConfirmationDialog } from './ConfirmationDialog'
import { InspectionDialog } from './ShopeeWarehouseReturns'
import { inspectionLabel, loadWarehouseReturns, pendingInspection } from './warehouseReturns'
import styles from '@/features/portal/OwnerWorkspace.module.css'
import demo from './ReturnHubDemo.module.css'

const HOUR_MS = 3_600_000
const MAX_VISIBLE_ITEMS = 2
const PAGE_SIZE = 50
const RETURN_STATUSES = ['REQUESTED', 'JUDGING', 'PROCESSING', 'ACCEPTED', 'SELLER_DISPUTE', 'CLOSED', 'CANCELLED']
const SOURCES = { shopee: 'Shopee', tiktok: 'TikTok Shop' }

const DEFAULT_SHOPEE_DISPUTE_REASON_DEFS = [
  { disputeReasonId: 47, disputeName: 'ITEM_DAMAGED_BY_BUYER' },
  { disputeReasonId: 48, disputeName: 'WEIGHT_MEASUREMENT_MISMATCH' },
  { disputeReasonId: 50, disputeName: 'INCORRECT_CLAIM' },
  { disputeReasonId: 51, disputeName: 'NON_RECEIPT_REJECT' },
  { disputeReasonId: 52, disputeName: 'NOT_RECEIVED_RETURN' },
  { disputeReasonId: 49, disputeName: 'OTHER' },
]

const STAGE_TAB_DEFS = [
  { id: 'need_action', labelKey: 'returns.stages.needAction' },
  { id: 'in_return_transit', labelKey: 'returns.stages.inReturnTransit' },
  { id: 'dispute', labelKey: 'returns.stages.inDisputeShopee' },
  { id: 'completed', labelKey: 'returns.stages.completed' },
  { id: 'all', labelKey: 'returns.stages.all' },
]

function toMs(epochSeconds) {
  return epochSeconds ? Number(epochSeconds) * 1000 : null
}

function buildReturnTimeline(raw, createdAt, updatedAt, reverseDeliveredAt, t) {
  const records = []
  if (createdAt) {
    records.push({
      at: createdAt,
      actor: 'BUYER',
      note: raw.needsLogistics === false
        ? t('returns.shopee.timeline.openedRefundOnly', { reason: raw.reason || 'RETURN' })
        : t('returns.shopee.timeline.openedReturnRefund', { reason: raw.reason || 'RETURN' }),
    })
  }
  if (raw.trackingNumber && raw.needsLogistics !== false) {
    records.push({
      at: updatedAt || createdAt,
      actor: 'CARRIER',
      note: t('returns.shopee.timeline.trackingNumber', { tracking: raw.trackingNumber }),
    })
  }
  if (reverseDeliveredAt) {
    records.push({
      at: reverseDeliveredAt,
      actor: 'CARRIER',
      note: t('returns.shopee.timeline.deliveredToShop'),
    })
  }
  if (raw.negotiationStatus === 'PENDING_BUYER_RESPOND' && raw.offerAmount != null) {
    records.push({
      at: updatedAt || createdAt,
      actor: 'SELLER',
      note: `${t('returns.shopee.timeline.proposedOffer', { amount: money(raw.offerAmount) })}${raw.offerReason ? ` (${raw.offerReason})` : ''}`,
    })
  }
  if (raw.status === 'SELLER_DISPUTE' || raw.compensationStatus === 'COMPENSATION_REQUESTED') {
    const reasonCode = raw.disputeReason?.[0] || 'DISPUTE'
    records.push({
      at: updatedAt || createdAt,
      actor: 'SELLER',
      note: t('returns.shopee.timeline.submittedDispute', { reason: reasonCode }),
    })
  }
  if (raw.rulingNotes) {
    records.push({
      at: updatedAt || createdAt,
      actor: 'SHOPEE',
      note: raw.rulingNotes,
    })
  }
  return records
}

function normalizeShopeeReturn(raw, t) {
  const createdAt = toMs(raw.createTime) ?? Date.now()
  const updatedAt = toMs(raw.updateTime) ?? createdAt
  const reverseDeliveredAt = toMs(raw.reverseDeliveredAt)
  const items = (raw.items || []).map(item => ({
    sku: item.variationSku || String(item.modelId || item.itemId || '—'),
    name: item.name || t('returns.shopee.defaultProductName'),
    variant: item.variationSku || (item.modelId ? t('returns.shopee.modelFallback', { id: item.modelId }) : t('returns.shopee.defaultVariant')),
    qty: item.quantity ?? 1,
    price: Number(item.itemPrice ?? 0),
    refundAmount: Number(item.refundAmount ?? 0),
  }))

  return {
    id: raw.returnSn,
    orderId: raw.orderSn,
    channel: 'SHOPEE',
    rawStatus: raw.status || 'REQUESTED',
    solution: raw.needsLogistics === false ? 'REFUND' : 'RETURN_REFUND',
    needsLogistics: raw.needsLogistics !== false,
    buyerUsername: raw.buyerUsername || t('returns.shopee.defaultBuyerName'),
    reason: raw.reason || '',
    reasonText: raw.textReason || raw.reason || '',
    refundAmount: Number(raw.refundAmount ?? 0),
    reverseShippingFee: Number(raw.reverseShippingFee ?? 0),
    trackingNumber: raw.trackingNumber || '',
    compensationStatus: raw.compensationStatus || null,
    arbitrationStatus: null,
    negotiationStatus: raw.negotiationStatus || 'TERMINATED',
    offerAmount: raw.offerAmount != null ? Number(raw.offerAmount) : null,
    offerReason: raw.offerReason || '',
    isNfrExempt: Boolean(raw.isNfrExempt) || raw.reason === 'CHANGE_OF_MIND',
    createdAt,
    updatedAt,
    dueDate: toMs(raw.dueDate),
    disputeDueDate: toMs(raw.disputeDueDate),
    buyerReturnDueDate: toMs(raw.buyerReturnDueDate),
    expectedReturnDate: toMs(raw.expectedReturnDate),
    reverseDeliveredAt,
    buyerProofImages: raw.buyerProofImages || [],
    sellerProofImages: raw.sellerProofImages || [],
    rulingNotes: raw.rulingNotes || '',
    records: buildReturnTimeline(raw, createdAt, updatedAt, reverseDeliveredAt, t),
    items,
  }
}

function getReturnMeta(ret, now, t) {
  const s = ret.rawStatus
  const disputeDeadline = ret.disputeDueDate ?? ret.dueDate
  const withinDisputeWindow = !disputeDeadline || now <= disputeDeadline
  const isChangeOfMind = ret.reason === 'CHANGE_OF_MIND' || ret.isNfrExempt

  if (s === 'REQUESTED') {
    return {
      label: t('returns.shopee.status.awaitingSeller'),
      cls: 'statusAction',
      stage: 'need_action',
      canConfirmReceipt: !isChangeOfMind,
      canDispute: true,
      canOffer: !isChangeOfMind && ret.negotiationStatus !== 'PENDING_BUYER_RESPOND',
    }
  }
  if (s === 'PROCESSING') {
    const deliveredOrPastExpected = Boolean(ret.reverseDeliveredAt)
      || (Boolean(ret.expectedReturnDate) && now >= ret.expectedReturnDate)
    const inTransit = ret.needsLogistics && !deliveredOrPastExpected
    return {
      label: inTransit ? t('returns.shopee.status.returningToShop') : t('returns.shopee.status.deliveredAwaitingConfirm'),
      cls: inTransit ? 'statusTransit' : 'statusAction',
      stage: inTransit ? 'in_return_transit' : 'need_action',
      inTransit,
      canConfirmReceipt: !inTransit,
      canDispute: deliveredOrPastExpected && (!ret.disputeDueDate || now <= ret.disputeDueDate),
      canOffer: !inTransit && !isChangeOfMind && ret.negotiationStatus !== 'PENDING_BUYER_RESPOND',
    }
  }
  if (s === 'ACCEPTED' && ret.solution === 'REFUND'
    && ret.compensationStatus !== 'COMPENSATION_REQUESTED'
    && ret.compensationStatus !== 'COMPENSATION_APPROVED') {
    return {
      label: t('returns.shopee.status.instantRefund'),
      cls: 'statusAction',
      stage: 'need_action',
      canDispute: withinDisputeWindow,
    }
  }
  if (s === 'JUDGING') {
    return { label: t('returns.shopee.status.underReview'), cls: 'statusDispute', stage: 'dispute' }
  }
  if (s === 'SELLER_DISPUTE' || ret.compensationStatus === 'COMPENSATION_REQUESTED') {
    return {
      label: t('returns.shopee.status.inDispute'),
      cls: 'statusDispute',
      stage: 'dispute',
    }
  }
  if (s === 'ACCEPTED') {
    return { label: t('returns.shopee.status.refundAccepted'), cls: 'statusSuccess', stage: 'completed' }
  }
  if (s === 'CLOSED' || s === 'CANCELLED') {
    return { label: s === 'CANCELLED' ? t('returns.shopee.status.requestCancelled') : t('returns.shopee.status.closed'), cls: 'statusClosed', stage: 'completed' }
  }
  return { label: s, cls: 'statusClosed', stage: 'all' }
}

function getDueBadge(ret, now, t) {
  const meta = getReturnMeta(ret, now, t)
  if (meta.stage === 'completed' || meta.stage === 'dispute' || meta.inTransit) return null
  const isDisputeDeadline = Boolean(ret.disputeDueDate)
  const deadline = ret.rawStatus === 'PROCESSING'
    ? ret.disputeDueDate
    : (ret.disputeDueDate ?? ret.dueDate)
  if (!deadline) return null
  const diff = deadline - now
  if (diff < 0) {
    return {
      urgent: true,
      cls: 'slaOverdue',
      label: isDisputeDeadline ? t('returns.shopee.sla.disputeOverdue') : t('returns.shopee.sla.responseOverdue'),
    }
  }
  const hrs = Math.max(1, Math.round(diff / HOUR_MS))
  if (hrs <= 48) {
    return {
      urgent: true,
      cls: 'slaUrgent',
      label: isDisputeDeadline
        ? t('returns.shopee.sla.hoursLeftDispute', { hours: hrs })
        : t('returns.shopee.sla.hoursLeftRespond', { hours: hrs }),
    }
  }
  return { urgent: false, cls: 'slaOk', label: t('returns.shopee.sla.hoursLeft', { hours: hrs }) }
}

export default function ReturnHubDemo() {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const requested = searchParams.get('source')
  const source = Object.hasOwn(SOURCES, requested ?? '') ? requested : 'shopee'
  const sourceSelect = (
    <label className={styles.field}>
      {t('returns.common.returnSource')}
      <select value={source} onChange={e => setSearchParams(e.target.value === 'shopee' ? {} : { source: e.target.value })}>
        {Object.entries(SOURCES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  )

  const Hub = source === 'tiktok' ? TiktokReturns : ShopeeReturnHub
  return <Hub sourceSelect={sourceSelect} />
}

function ShopeeReturnHub({ sourceSelect }) {
  const { t } = useI18n()
  const defaultDisputeReasons = useMemo(
    () => DEFAULT_SHOPEE_DISPUTE_REASON_DEFS.map(r => ({
      ...r,
      disputeRequirement: t(`returns.shopee.disputeReasons.${r.disputeReasonId}`),
    })),
    [t]
  )
  const stageTabs = useMemo(() => STAGE_TAB_DEFS.map(tab => ({ id: tab.id, label: t(tab.labelKey) })), [t])
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [awaitingOnly, setAwaitingOnly] = useState(false)
  const [inspectId, setInspectId] = useState(null)
  const [confirmTarget, setConfirmTarget] = useState(null)
  const [now, setNow] = useState(() => Date.now())
  const [stage, setStage] = useState('need_action')
  const [urgentOnly, setUrgentOnly] = useState(false)
  const [sortBy, setSortBy] = useState('DUE_ASC')
  const [query, setQuery] = useState('')
  const [localNotice, setLocalNotice] = useState(null)

  const [detailId, setDetailId] = useState(null)
  const [disputeTarget, setDisputeTarget] = useState(null)
  const [disputeReasons, setDisputeReasons] = useState(null)
  const [disputeReasonId, setDisputeReasonId] = useState('50')
  const [disputeEmail, setDisputeEmail] = useState('')
  const [disputeText, setDisputeText] = useState('')
  const [disputeProof, setDisputeProof] = useState('')

  const [offerTarget, setOfferTarget] = useState(null)
  const [offerAmount, setOfferAmount] = useState('')
  const [offerReason, setOfferReason] = useState('')

  const action = useApiAction()
  const loader = useCallback(
    signal => shopeeApi.enrichedReturns({ pageNo: page, pageSize: PAGE_SIZE, status: status || undefined }, signal),
    [page, status]
  )
  const resource = useApiResource(loader)
  const warehouse = useApiResource(loadWarehouseReturns)
  const { reload: reloadReturns } = resource
  const { reload: reloadWarehouse } = warehouse
  const reloadAll = useCallback(() => { reloadReturns(); reloadWarehouse() }, [reloadReturns, reloadWarehouse])

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    window.addEventListener('focus', reloadAll)
    return () => window.removeEventListener('focus', reloadAll)
  }, [reloadAll])

  const enriched = useMemo(() => {
    const rawList = resource.data?.returnList || []
    return rawList.map(raw => {
      const r = normalizeShopeeReturn(raw, t)
      const meta = getReturnMeta(r, now, t)
      const isDispute = meta.stage === 'dispute'
      return {
        ...r,
        meta,
        isDispute,
        due: getDueBadge(r, now, t),
      }
    })
  }, [resource.data, now, t])

  const activeDisputeReasons = disputeReasons ?? defaultDisputeReasons

  const kpis = useMemo(() => {
    const open = enriched.filter(r => r.meta.stage !== 'completed')
    return {
      needAction: enriched.filter(r => r.meta.stage === 'need_action').length,
      urgentDue: enriched.filter(r => r.due?.urgent).length,
      inTransit: enriched.filter(r => r.meta.inTransit).length,
      dispute: enriched.filter(r => r.isDispute).length,
      openRefundTotal: open.reduce((sum, r) => sum + Number(r.refundAmount || 0), 0),
    }
  }, [enriched])

  const stageCounts = useMemo(() => {
    const counts = { need_action: 0, in_return_transit: 0, dispute: 0, completed: 0, all: 0 }
    for (const r of enriched) {
      counts.all += 1
      if (r.isDispute) counts.dispute += 1
      else if (r.meta.inTransit) counts.in_return_transit += 1
      else if (counts[r.meta.stage] != null) counts[r.meta.stage] += 1
    }
    return counts
  }, [enriched])

  // The newest record wins when several share a return number (records arrive newest first).
  const warehouseByReturn = useMemo(() => {
    const map = new Map()
    for (const record of warehouse.data ?? []) {
      const key = record.external_return_id
      if (key && (!map.has(key) || (pendingInspection(record) && !pendingInspection(map.get(key))))) map.set(key, record)
    }
    return map
  }, [warehouse.data])

  const awaitingCount = enriched.filter(r => pendingInspection(warehouseByReturn.get(r.id))).length

  // Pending inspections with no request on this page would otherwise be unreachable.
  const unmatched = useMemo(() => {
    const shown = new Set(enriched.map(r => warehouseByReturn.get(r.id)?.id))
    return (warehouse.data ?? []).filter(record => pendingInspection(record) && !shown.has(record.id))
  }, [enriched, warehouse.data, warehouseByReturn])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = enriched.filter(r => {
      if (urgentOnly && !r.due?.urgent) return false
      if (awaitingOnly && !pendingInspection(warehouseByReturn.get(r.id))) return false
      if (stage === 'dispute') {
        if (!r.isDispute) return false
      } else if (stage === 'in_return_transit') {
        if (!r.meta.inTransit) return false
      } else if (stage !== 'all' && r.meta.stage !== stage) {
        return false
      }
      if (q) {
        const itemsText = r.items.map(i => `${i.sku} ${i.name}`).join(' ')
        const hay = `${r.id} ${r.orderId} ${r.buyerUsername} ${r.trackingNumber || ''} ${itemsText}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    return list.sort((a, b) => {
      if (sortBy === 'DUE_ASC') {
        const aDue = a.due ? (a.disputeDueDate ?? a.dueDate) : Number.MAX_SAFE_INTEGER
        const bDue = b.due ? (b.disputeDueDate ?? b.dueDate) : Number.MAX_SAFE_INTEGER
        if (aDue !== bDue) return aDue - bDue
        return b.createdAt - a.createdAt
      }
      if (sortBy === 'AMOUNT_DESC') return b.refundAmount - a.refundAmount
      return b.createdAt - a.createdAt
    })
  }, [enriched, stage, urgentOnly, awaitingOnly, warehouseByReturn, sortBy, query])

  const detailItem = useMemo(() => enriched.find(r => r.id === detailId) || null, [enriched, detailId])

  function showStage(nextStage, { urgent = false, awaiting = false } = {}) {
    setStage(nextStage)
    setUrgentOnly(urgent)
    setAwaitingOnly(awaiting)
  }

  function changeStatus(value) {
    setStatus(value)
    setPage(1)
    // A status filter would otherwise be filtered again by the stage tab.
    showStage(value ? 'all' : 'need_action')
  }

  async function acceptRefund() {
    const result = await shopeeApi.confirmReturn(confirmTarget.id)
    if (result?.confirmed === false) throw new Error(t('returns.shopee.errors.requestNotAccepted'))
    return result
  }

  function openRefundConfirmation(ret) {
    setLocalNotice(null)
    setConfirmTarget(ret)
  }

  function openDisputeModal(ret) {
    setLocalNotice(null)
    setDisputeTarget(ret)
    setDisputeReasonId(ret.solution === 'REFUND' ? '50' : '52')
    setDisputeText('')
    setDisputeProof('')
    shopeeApi.disputeReasons(ret.id)
      .then(list => {
        if (Array.isArray(list) && list.length > 0) {
          setDisputeReasons(list)
        }
      })
      .catch(() => setDisputeReasons(null))
  }

  function submitShopeeDispute(event) {
    event.preventDefault()
    if (!disputeTarget) return
    setLocalNotice(null)
    action.run(
      async () => {
        const proofImages = disputeProof.split('\n').map(s => s.trim()).filter(Boolean)
        if (proofImages.some(url => { try { return !['https:', 'http:'].includes(new URL(url).protocol) } catch { return true } })) {
          throw new Error(t('returns.shopee.errors.invalidProofUrl'))
        }
        const result = await shopeeApi.disputeReturn(disputeTarget.id, {
          disputeReasonId: Number(disputeReasonId),
          disputeTextReason: disputeText.trim(),
          email: disputeEmail.trim(),
          proofImages,
        })
        if (result?.disputed === false) throw new Error(t('returns.shopee.errors.disputeNotAccepted'))
        return result
      },
      t('returns.shopee.notices.disputeSubmitted', { id: disputeTarget.id }),
      () => {
        setDisputeTarget(null)
        reloadAll()
      }
    )
  }

  function submitShopeeOffer(event) {
    event.preventDefault()
    if (!offerTarget) return
    const amountNum = Number(offerAmount)
    if (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > Number(offerTarget.refundAmount || 0)) {
      setLocalNotice({ error: true, message: t('returns.shopee.errors.offerOutOfRange', { max: money(offerTarget.refundAmount) }) })
      return
    }
    setLocalNotice(null)
    action.run(
      async () => {
        const result = await shopeeApi.offerReturn(offerTarget.id, {
          offerAmount: amountNum,
          offerReason: offerReason.trim() || t('returns.shopee.defaultOfferReason'),
        })
        if (result?.offered === false) throw new Error(t('returns.shopee.errors.offerNotAccepted'))
        return result
      },
      t('returns.shopee.notices.offerSent', { amount: money(amountNum), id: offerTarget.id }),
      () => {
        setOfferTarget(null)
        reloadAll()
      }
    )
  }

  return (
    <div className={demo.hub}>
      <OwnerPanel title={t('returns.common.overviewTitle')}>
        <KpiGrid cards={[
          { label: t('returns.kpi.needAction'), value: kpis.needAction, hint: t('returns.kpi.needActionHintShopee'), icon: AlertTriangle, color: '#dc2626', tone: 'kpiAction', active: stage === 'need_action' && !urgentOnly, onClick: () => showStage('need_action') },
          { label: t('returns.kpi.disputeDue'), value: kpis.urgentDue, hint: t('returns.kpi.disputeDueHint'), icon: Clock, color: '#d97706', tone: 'kpiUrgent', active: urgentOnly, onClick: () => showStage('all', { urgent: !urgentOnly }) },
          { label: t('returns.kpi.returningToShop'), value: kpis.inTransit, hint: t('returns.kpi.returningToShopHintShopee'), icon: Truck, color: '#2563eb', tone: 'kpiWarehouse', active: stage === 'in_return_transit', onClick: () => showStage('in_return_transit') },
          { label: t('returns.kpi.awaitingInspection'), value: warehouse.data ? awaitingCount : '—', hint: t('returns.kpi.awaitingInspectionHint'), icon: PackageCheck, color: '#2563eb', tone: 'kpiWarehouse', active: awaitingOnly, onClick: () => showStage('all', { awaiting: !awaitingOnly }) },
          { label: t('returns.kpi.inDisputeShopee'), value: kpis.dispute, hint: t('returns.kpi.inDisputeShopeeHint'), icon: Scale, color: '#7c3aed', tone: 'kpiDispute', active: stage === 'dispute', onClick: () => showStage('dispute') },
          { label: t('returns.kpi.openRefundValue'), value: money(kpis.openRefundTotal), hint: t('returns.kpi.openRefundValueHint'), icon: ShieldAlert, tone: 'kpiTotal', active: stage === 'all' && !urgentOnly && !awaitingOnly, onClick: () => showStage('all') },
        ]} />
      </OwnerPanel>

      <OwnerPanel title={t('returns.common.requestsTitle')}>
        <StageTabs tabs={stageTabs} stage={stage} counts={stageCounts} onSelect={id => showStage(id)} />

        <div className={styles.filters}>
          {sourceSelect}

          <label className={styles.field}>
            {t('returns.common.returnStatus')}
            <select value={status} onChange={e => changeStatus(e.target.value)}>
              <option value="">{t('returns.common.allStatuses')}</option>
              {RETURN_STATUSES.map(value => <option key={value}>{value}</option>)}
            </select>
          </label>

          <label className={styles.field}>
            {t('returns.common.sortBy')}
            <select value={sortBy} onChange={e => setSortBy(e.target.value)}>
              <option value="DUE_ASC">{t('returns.common.sortDueAsc')}</option>
              <option value="NEWEST">{t('returns.common.sortNewest')}</option>
              <option value="AMOUNT_DESC">{t('returns.common.sortAmountDesc')}</option>
            </select>
          </label>

          <label className={styles.field}>
            {t('returns.common.quickSearch')}
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t('returns.shopee.searchPlaceholder')}
            />
          </label>

          <div className={styles.actions}>
            <Button size="sm" variant="outline" disabled={resource.loading || action.busy} onClick={reloadAll}>
              <RefreshCw size={14} /> {resource.loading ? t('returns.common.loading') : t('returns.common.refreshReturns')}
            </Button>
          </div>
        </div>

        <Feedback value={localNotice || action.feedback} />
        {warehouse.error && (
          <>
            <Feedback value={{ error: true, message: t('returns.common.warehouseLoadError', { error: warehouse.error }) }} />
            <Button size="sm" variant="outline" onClick={warehouse.reload}>{t('returns.common.retryInspections')}</Button>
          </>
        )}
        <ResourceState resource={resource} />

        {!resource.loading && !resource.error && (visible.length ? (
          <DataTable
            label={t('returns.shopee.tableLabel')}
            headings={[
              t('returns.shopee.headings.returnChannel'),
              t('returns.shopee.headings.returnedItems'),
              t('returns.shopee.headings.refund'),
              t('returns.shopee.headings.statusDeadline'),
              t('returns.shopee.headings.reasonNotes'),
              t('returns.shopee.headings.warehouseInspection'),
              t('returns.shopee.headings.actions'),
            ]}
          >
            {visible.map(ret => {
              const shownItems = ret.items.slice(0, MAX_VISIBLE_ITEMS)
              const extraCount = ret.items.length - shownItems.length
              const record = warehouseByReturn.get(ret.id)
              const rowCls = ret.isDispute ? demo.rowDispute : ret.due?.urgent ? demo.rowUrgent : ''
              return (
                <tr key={ret.id} className={rowCls}>
                  <td>
                    <strong>{ret.id}</strong>
                    <p className={styles.note}>{t('returns.common.orderLabel', { orderId: ret.orderId })}</p>
                    <p>
                      <span className={`${demo.channelBadge} ${demo.channelShopee}`}>Shopee</span>
                      <span className={demo.typeBadge}>
                        {ret.solution === 'REFUND' ? t('returns.common.refundOnly') : t('returns.common.returnAndRefund')}
                      </span>
                    </p>
                    <p className={styles.note}>{t('returns.shopee.buyerLabel', { buyer: ret.buyerUsername })}</p>
                  </td>
                  <td>
                    <div className={demo.itemPreview}>
                      {shownItems.length ? shownItems.map((item, idx) => (
                        <div key={idx}>
                          <strong>{item.qty}×</strong>{' '}
                          <span className={demo.itemName} title={item.name}>{item.name}</span>
                          <div className={demo.skuCode}>{item.sku} · {item.variant}</div>
                        </div>
                      )) : <span className={styles.note}>—</span>}
                      {extraCount > 0 && (
                        <button type="button" className={demo.moreItemsBtn} onClick={() => setDetailId(ret.id)}>
                          {t('returns.common.moreItems', { count: extraCount })}
                        </button>
                      )}
                    </div>
                  </td>
                  <td>
                    <strong style={{ whiteSpace: 'nowrap' }}>{money(ret.refundAmount)}</strong>
                    {ret.reverseShippingFee > 0 && <p className={styles.note}>{t('returns.shopee.returnShipping', { amount: money(ret.reverseShippingFee) })}</p>}
                  </td>
                  <td>
                    <StatusBadge status={ret.rawStatus} tone={ret.meta.cls === 'statusAction' ? 'warning' : ret.meta.cls === 'statusDispute' ? 'processing' : undefined}>{ret.meta.label}</StatusBadge>
                    {ret.rawStatus === 'PROCESSING' && ret.needsLogistics && !ret.reverseDeliveredAt && (
                      <p className={styles.note}>
                        {t('returns.shopee.buyerReturningItem')}
                        {ret.expectedReturnDate
                          ? ` ${t('returns.shopee.expectedDate', { date: dateTime(ret.expectedReturnDate) })}`
                          : ret.buyerReturnDueDate
                            ? ` ${t('returns.shopee.shipByDate', { date: dateTime(ret.buyerReturnDueDate) })}`
                            : ''}
                      </p>
                    )}
                    {ret.negotiationStatus === 'PENDING_BUYER_RESPOND' && (
                      <p className={styles.note}>
                        {t('returns.shopee.offerPendingBuyer')}{ret.offerAmount ? ` ${money(ret.offerAmount)}` : ''}
                      </p>
                    )}
                    {ret.due && (
                      <p>
                        <span className={`${demo.slaBadge} ${demo[ret.due.cls]}`}>
                          <Clock size={11} /> {ret.due.label}
                        </span>
                      </p>
                    )}
                    {(ret.disputeDueDate || ret.dueDate) && ret.due && <p className={styles.note}>{t('returns.shopee.dueDate', { date: dateTime(ret.disputeDueDate ?? ret.dueDate) })}</p>}
                    {ret.trackingNumber && <p className={styles.note}>{t('returns.common.returnTrackingPrefix')} <strong>{ret.trackingNumber}</strong></p>}
                  </td>
                  <td>
                    <span>{ret.reasonText || ret.reason}</span>
                    {ret.isNfrExempt && (
                      <p>
                        <StatusBadge>{t('returns.shopee.nfrExempt')}</StatusBadge>
                      </p>
                    )}
                    {ret.rulingNotes && <p className={styles.note}>{ret.rulingNotes}</p>}
                  </td>
                  <td>
                    {warehouse.loading ? t('returns.common.loading') : warehouse.error ? t('returns.common.unavailable') : record ? inspectionLabel(record) : '—'}
                  </td>
                  <td>
                    <div className={demo.compactActions}>
                      {ret.meta.canConfirmReceipt && (
                        <Button disabled={action.busy} onClick={() => openRefundConfirmation(ret)}>
                          {t('returns.common.acceptRefund')}
                        </Button>
                      )}
                      {ret.meta.canOffer && (
                        <Button size="sm" variant="outline" disabled={action.busy} onClick={() => {
                          setOfferTarget(ret)
                          setOfferAmount(String(Math.max(1, Math.round(Number(ret.refundAmount || 0) * 0.5))))
                          setOfferReason('')
                        }}>
                          {t('returns.shopee.proposePartialRefund')}
                        </Button>
                      )}
                      {ret.meta.canDispute && (
                        <Button size="sm" variant="outline" disabled={action.busy} onClick={() => openDisputeModal(ret)}>
                          {t('returns.shopee.disputeReturn')}
                        </Button>
                      )}
                      {record && (
                        <Button size="sm" variant="outline" onClick={() => setInspectId(record.id)}>
                          {pendingInspection(record) ? t('returns.common.inspect') : t('returns.common.viewInspection')}
                        </Button>
                      )}
                      <Button variant="outline" onClick={() => setDetailId(ret.id)}>{t('returns.common.reviewReturn')}</Button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </DataTable>
        ) : (
          <p className={styles.empty}>{t('returns.common.noMatchingReturns')}</p>
        ))}
        {!resource.loading && !resource.error && (page > 1 || resource.data?.more) && (
          <div className={`${styles.actions} ${styles.pagination}`}>
            <Button variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>{t('returns.common.previousPage')}</Button>
            <span>{t('returns.shopee.paginationSummary', { page, total: resource.data?.total || 0 })}</span>
            <Button variant="secondary" disabled={!resource.data?.more} onClick={() => setPage(page + 1)}>{t('returns.common.nextPage')}</Button>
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
                <td><StatusBadge status={item.status}>{item.status}</StatusBadge></td>
                <td><Button variant="outline" onClick={() => setInspectId(item.id)}>{t('returns.common.inspect')}</Button></td>
              </tr>
            ))}
          </DataTable>
        </OwnerPanel>
      )}

      {inspectId !== null && <InspectionDialog key={inspectId} returnId={inspectId} close={() => setInspectId(null)} reload={reloadAll} />}

      {confirmTarget && (
        <ConfirmationDialog
          title={t('returns.common.acceptRefund')}
          description={t('returns.shopee.confirmRefundDescription', { id: confirmTarget.id, amount: money(confirmTarget.refundAmount) })}
          submit={acceptRefund}
          close={() => setConfirmTarget(null)}
          done={() => {
            setLocalNotice({ message: t('returns.shopee.notices.refundAccepted', { id: confirmTarget.id }) })
            setConfirmTarget(null)
            reloadAll()
          }}
        />
      )}

      {/* Modal: return detail */}
      <Dialog open={Boolean(detailItem)} onOpenChange={open => { if (!open) setDetailId(null) }}>
        <DialogContent className={`${styles.dialog} ${styles.marketplaceDialog} ${demo.detailDialog}`}>
          <DialogTitle>{t('returns.shopee.detail.title', { id: detailItem?.id ?? '' })}</DialogTitle>
          <DialogDescription>
            {t('returns.shopee.detail.description', { orderId: detailItem?.orderId ?? '', status: detailItem?.meta.label ?? '' })}
          </DialogDescription>
          {detailItem && (
            <>
              <div className={demo.detailMeta}>
                <div>{t('returns.shopee.detail.buyer')}<strong>{detailItem.buyerUsername}</strong><span>{detailItem.solution === 'REFUND' ? t('returns.shopee.detail.refundOnlyNoReturn') : t('returns.common.returnAndRefund')}</span></div>
                <div>{t('returns.shopee.detail.refundAmount')}<strong>{money(detailItem.refundAmount)}</strong><span>{t('returns.shopee.returnShipping', { amount: money(detailItem.reverseShippingFee) })}</span></div>
                <div>{t('returns.shopee.detail.returnTracking')}<strong>{detailItem.trackingNumber || t('returns.common.none')}</strong><span>{detailItem.due ? detailItem.due.label : '—'}</span></div>
              </div>
              <p><strong>{t('returns.shopee.detail.reasonPrefix')}</strong> {detailItem.reasonText} ({detailItem.reason}){detailItem.isNfrExempt ? ` · ${t('returns.shopee.nfrExempt')}` : ''}</p>
              {detailItem.rulingNotes && <p className={demo.noteBox}>{detailItem.rulingNotes}</p>}
              <DataTable
                label={t('returns.shopee.detail.itemsTableLabel')}
                headings={[
                  t('returns.shopee.detail.itemsHeadings.skuItem'),
                  t('returns.shopee.detail.itemsHeadings.qty'),
                  t('returns.shopee.detail.itemsHeadings.unitPrice'),
                  t('returns.shopee.detail.itemsHeadings.refund'),
                ]}
              >
                {detailItem.items.map((item, idx) => (
                  <tr key={idx}>
                    <td><strong>{item.name}</strong><p className={demo.skuCode}>{item.sku} · {item.variant}</p></td>
                    <td>{item.qty}</td>
                    <td>{money(item.price)}</td>
                    <td>{money(item.refundAmount)}</td>
                  </tr>
                ))}
              </DataTable>
              <div>
                <strong>{t('returns.shopee.detail.buyerEvidence')}</strong>
                {detailItem.buyerProofImages.length ? (
                  <ul className={demo.proofList}>
                    {detailItem.buyerProofImages.map((url, i) => (
                      <li key={i}><a href={url} target="_blank" rel="noreferrer">{t('returns.shopee.detail.proofImageIndex', { index: i + 1 })}</a></li>
                    ))}
                  </ul>
                ) : <p className={styles.note}>{t('returns.shopee.detail.noBuyerProof')}</p>}
              </div>
              {detailItem.sellerProofImages.length > 0 && (
                <div>
                  <strong>{t('returns.shopee.detail.sellerEvidence')}</strong>
                  <ul className={demo.proofList}>
                    {detailItem.sellerProofImages.map((url, i) => (
                      <li key={i}><a href={url} target="_blank" rel="noreferrer">{t('returns.shopee.detail.sellerImageIndex', { index: i + 1 })}</a></li>
                    ))}
                  </ul>
                </div>
              )}
              <div>
                <strong>{t('returns.shopee.detail.processingHistory')}</strong>
                <ul className={demo.timeline}>
                  {detailItem.records.map((rec, i) => (
                    <li key={i}>{dateTime(rec.at)} · <strong>{rec.actor}</strong>: {rec.note}</li>
                  ))}
                </ul>
              </div>
              <div className={styles.actions}>
                {detailItem.meta.canConfirmReceipt && (
                  <Button disabled={action.busy} onClick={() => { openRefundConfirmation(detailItem); setDetailId(null) }}>
                    {t('returns.common.acceptRefund')}
                  </Button>
                )}
                {detailItem.meta.canDispute && (
                  <Button size="sm" variant="outline" disabled={action.busy} onClick={() => {
                    const target = detailItem
                    setDetailId(null)
                    openDisputeModal(target)
                  }}>
                    {t('returns.shopee.disputeReturn')}
                  </Button>
                )}
                <Button variant="secondary" onClick={() => setDetailId(null)}>{t('returns.common.close')}</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal: Shopee dispute (reasons 47..52) */}
      <Dialog open={Boolean(disputeTarget)} onOpenChange={open => { if (!open && !action.busy) setDisputeTarget(null) }}>
        <DialogContent className={`${styles.dialog} ${styles.marketplaceDialog}`}>
          <DialogTitle>{t('returns.shopee.disputeModal.title')}</DialogTitle>
          <DialogDescription>
            {t('returns.shopee.disputeModal.description', { id: disputeTarget?.id ?? '' })}
          </DialogDescription>
          <form className={styles.form} onSubmit={submitShopeeDispute}>
            <label className={styles.field}>
              {t('returns.shopee.disputeModal.reasonLabel')}
              <select value={disputeReasonId} disabled={action.busy} onChange={e => setDisputeReasonId(e.target.value)}>
                {activeDisputeReasons.map(r => (
                  <option key={r.disputeReasonId} value={r.disputeReasonId}>#{r.disputeReasonId} · {r.disputeName}</option>
                ))}
              </select>
            </label>
            <p className={styles.note}>
              {activeDisputeReasons.find(r => String(r.disputeReasonId) === String(disputeReasonId))?.disputeRequirement || ''}
            </p>
            <label className={styles.field}>
              {t('returns.shopee.disputeModal.explanationLabel')}
              <textarea required maxLength={2000} disabled={action.busy} value={disputeText} onChange={e => setDisputeText(e.target.value)} placeholder={t('returns.shopee.disputeModal.explanationPlaceholder')} />
            </label>
            <label className={styles.field}>
              {t('returns.shopee.disputeModal.contactEmailLabel')}
              <input required type="email" disabled={action.busy} value={disputeEmail} onChange={e => setDisputeEmail(e.target.value)} />
            </label>
            <label className={styles.field}>
              {t('returns.shopee.disputeModal.uploadProofLabel')}
              <input
                type="file"
                accept="image/jpeg,image/png"
                disabled={action.busy}
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  await action.run(async () => {
                    const res = await shopeeApi.convertReturnImage(file, disputeTarget?.id)
                    if (!res?.url) throw new Error(t('returns.shopee.errors.uploadNoUrl'))
                    setDisputeProof(prev => (prev.trim() ? `${prev.trim()}\n${res.url}` : res.url))
                    return res
                  }, t('returns.shopee.notices.proofUploaded'))
                }}
              />
            </label>
            <label className={styles.field}>
              {t('returns.shopee.disputeModal.proofUrlsLabel')}
              <textarea required disabled={action.busy} value={disputeProof} onChange={e => setDisputeProof(e.target.value)} />
            </label>
            <Feedback value={action.feedback} />
            <div className={styles.actions}>
              <Button type="button" variant="secondary" disabled={action.busy} onClick={() => setDisputeTarget(null)}>{t('returns.common.back')}</Button>
              <Button type="submit" disabled={action.busy}>{action.busy ? t('returns.common.submitting') : t('returns.shopee.disputeModal.submit')}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Shopee partial refund offer */}
      <Dialog open={Boolean(offerTarget)} onOpenChange={open => { if (!open && !action.busy) setOfferTarget(null) }}>
        <DialogContent className={`${styles.dialog} ${styles.marketplaceDialog}`}>
          <DialogTitle>{t('returns.shopee.offerModal.title')}</DialogTitle>
          <DialogDescription>
            {t('returns.shopee.offerModal.description', { id: offerTarget?.id ?? '', max: money(offerTarget?.refundAmount) })}
          </DialogDescription>
          <form className={styles.form} onSubmit={submitShopeeOffer}>
            <label className={styles.field}>
              {t('returns.shopee.offerModal.amountLabel')}
              <input
                required
                type="number"
                min="1"
                max={Number(offerTarget?.refundAmount || 0)}
                step="1"
                disabled={action.busy}
                value={offerAmount}
                onChange={e => setOfferAmount(e.target.value)}
              />
            </label>
            <label className={styles.field}>
              {t('returns.shopee.offerModal.reasonLabel')}
              <textarea
                maxLength={500}
                disabled={action.busy}
                value={offerReason}
                onChange={e => setOfferReason(e.target.value)}
                placeholder={t('returns.shopee.offerModal.reasonPlaceholder')}
              />
            </label>
            <Feedback value={action.feedback} />
            <div className={styles.actions}>
              <Button type="button" variant="secondary" disabled={action.busy} onClick={() => setOfferTarget(null)}>{t('returns.common.cancel')}</Button>
              <Button type="submit" disabled={action.busy}>{action.busy ? t('returns.common.submitting') : t('returns.shopee.offerModal.submit')}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
