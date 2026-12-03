import { StatusBadge } from '@/shared/ui/status-badge'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Clock, PackageCheck, Printer, RefreshCw, Truck } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { useI18n } from '@/shared/i18n'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { shopeeApi } from '@/services/api/shopee'
import { tiktokApi } from '@/services/api/tiktok'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime, money, useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'
import demo from './OrderHubDemo.module.css'
import { maskAddress, maskPhone } from './orderPrivacy'
import { isTiktokShopDisconnected } from './marketplaces'
import { downloadTiktokLabel, loadTiktokHub, normalizeTiktokOrders } from './tiktokOrderHub'
import {
  TiktokBatchShipDialog,
  TiktokBuyerCancelDialog,
  TiktokCancelDialog,
  TiktokDetailTools,
  TiktokEscrowDialog,
  TiktokShipDialog,
} from './TiktokOrderDialogs'

const HOUR_MS = 3_600_000
const MINUTE_MS = 60_000
const PICKUP_STUCK_HOURS = 24
const TRANSIT_STUCK_HOURS = 72
const MAX_VISIBLE_ITEMS = 2
const CHANNELS = { SHOPEE: 'Shopee', TIKTOK: 'TikTok Shop' }
const HANDOVER_STORAGE_KEY = 'smartomni_shopee_handovers_v1'

function loadHandoverMap() {
  try {
    const raw = localStorage.getItem(HANDOVER_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

const STATUS_META = {
  UNPAID: { labelKey: 'orders.hub.status.UNPAID', cls: 'statusPending', stage: 'all', canCancel: true },
  READY_TO_SHIP: { labelKey: 'orders.hub.status.READY_TO_SHIP', cls: 'statusToShip', stage: 'to_prepare', canPrepare: true, canCancel: true },
  PROCESSED: { labelKey: 'orders.hub.status.PROCESSED', cls: 'statusProcessed', stage: 'ready_pickup', hasLabel: true, canHandover: true },
  IN_CANCEL: { labelKey: 'orders.hub.status.IN_CANCEL', cls: 'statusInCancel', stage: 'cancel_request', isCancelReq: true },
  SHIPPED: { labelKey: 'orders.hub.status.SHIPPED', cls: 'statusShipping', stage: 'shipping', hasLabel: true },
  TO_CONFIRM_RECEIVE: { labelKey: 'orders.hub.status.TO_CONFIRM_RECEIVE', cls: 'statusShipping', stage: 'shipping', hasLabel: true },
  COMPLETED: { labelKey: 'orders.hub.status.COMPLETED', cls: 'statusDone', stage: 'completed' },
  CANCELLED: { labelKey: 'orders.hub.status.CANCELLED', cls: 'statusDone', stage: 'cancelled' },
  TO_RETURN: { labelKey: 'orders.hub.status.TO_RETURN', cls: 'statusInCancel', stage: 'returned' },
}

const STAGE_TABS = [
  { id: 'to_prepare', labelKey: 'orders.hub.stages.to_prepare' },
  { id: 'ready_pickup', labelKey: 'orders.hub.stages.ready_pickup' },
  { id: 'stuck', labelKey: 'orders.hub.stages.stuck' },
  { id: 'cancel_request', labelKey: 'orders.hub.stages.cancel_request' },
  { id: 'shipping', labelKey: 'orders.hub.stages.shipping' },
  { id: 'completed', labelKey: 'orders.hub.stages.completed' },
  { id: 'cancelled', labelKey: 'orders.hub.stages.cancelled' },
  { id: 'returned', labelKey: 'orders.hub.stages.returned' },
  { id: 'all', labelKey: 'orders.hub.stages.all' },
]

function normalizeShopeeOrder(raw, packedSet, handoverMap = {}, t) {
  const sn = raw.orderSn || raw.platformOrderId || raw.id
  const items = (raw.items || []).map(item => ({
    sku: item.modelSku || item.itemSku || String(item.modelId || item.itemId || '—'),
    name: item.itemName || t('orders.hub.shopeeDefaults.productName'),
    variant: item.modelName || t('orders.common.defaultVariant'),
    qty: item.quantityPurchased ?? 1,
    price: item.discountedPrice ?? item.originalPrice ?? 0,
  }))
  const createdAt = raw.createTime ? raw.createTime * 1000 : Date.now()
  const updatedAt = raw.updateTime ? raw.updateTime * 1000 : createdAt
  const deadlineAt = raw.shipByDate ? raw.shipByDate * 1000 : null

  const logisticsStatus = raw.logisticsStatus || ''
  const handedOver = Boolean(handoverMap[sn]) || logisticsStatus === 'LOGISTICS_HANDED_OVER'
  const paymentRaw = String(raw.paymentMethod || '').toLowerCase()
  const paymentLabel = (raw.cod === true || paymentRaw.includes('cod') || paymentRaw.includes('cash'))
    ? t('orders.hub.shopeeDefaults.cod')
    : (raw.cod === false || paymentRaw ? t('orders.hub.shopeeDefaults.shopeePay') : '')
  const cancelReasonText = raw.buyerCancelReason || raw.cancelReason
  const cancelRespondBy = raw.cancelRespondBy ? raw.cancelRespondBy * 1000 : null

  return {
    id: sn,
    channel: 'SHOPEE',
    rawStatus: raw.orderStatus || raw.status || 'UNPAID',
    logisticsStatus,
    handedOver,
    paymentLabel,
    buyerName: raw.recipientAddress?.name || raw.buyerUsername || t('orders.hub.shopeeDefaults.buyerName'),
    buyerPhone: maskPhone(raw.recipientAddress?.phone),
    shippingAddress: maskAddress(raw.recipientAddress?.fullAddress),
    buyerNote: cancelReasonText ? t('orders.common.cancellationReasonNote', { reason: cancelReasonText }) : '',
    carrier: raw.shippingCarrier || t('orders.hub.shopeeDefaults.carrier'),
    trackingNumber: raw.trackingNo || raw.trackingNumber || '',
    createdAt,
    updatedAt,
    handoverAt: handoverMap[sn] || (logisticsStatus === 'LOGISTICS_HANDED_OVER' ? updatedAt : null),
    cancelRespondBy,
    deadlineAt,
    totalAmount: raw.totalAmount ?? 0,
    packed: packedSet.has(sn) || ['PROCESSED', 'SHIPPED', 'TO_CONFIRM_RECEIVE', 'COMPLETED'].includes(raw.orderStatus),
    items,
  }
}

function getStuckInfo(order, now, t) {
  const tiktok = order.channel === 'TIKTOK'
  if (order.rawStatus === (tiktok ? 'AWAITING_COLLECTION' : 'PROCESSED')) {
    if (!order.handoverAt) return null
    const idleHours = Math.floor(Math.max(0, now - order.handoverAt) / HOUR_MS)
    if (idleHours >= PICKUP_STUCK_HOURS) {
      return {
        kind: 'pickup',
        idleHours,
        lastUpdate: order.handoverAt,
        reason: t(tiktok ? 'orders.hub.stuck.pickupReasonTiktok' : 'orders.hub.stuck.pickupReasonShopee', { hours: idleHours, threshold: PICKUP_STUCK_HOURS }),
        badge: t('orders.hub.stuck.pickupBadge', { hours: idleHours }),
      }
    }
    return null
  }
  const lastUpdate = order.updatedAt || order.createdAt
  const idleHours = Math.floor(Math.max(0, now - lastUpdate) / HOUR_MS)
  const inTransit = tiktok ? ['IN_TRANSIT', 'PARTIALLY_SHIPPING'] : ['SHIPPED', 'TO_CONFIRM_RECEIVE']
  if (inTransit.includes(order.rawStatus) && idleHours >= TRANSIT_STUCK_HOURS) {
    return {
      kind: 'transit',
      idleHours,
      lastUpdate,
      reason: t('orders.hub.stuck.transitReason', { hours: idleHours, threshold: TRANSIT_STUCK_HOURS }),
      badge: t('orders.hub.stuck.transitBadge', { hours: idleHours }),
    }
  }
  return null
}

function getSlaStatus(order, now, t) {
  const meta = order.meta || STATUS_META[order.rawStatus] || {}
  const targetDeadline = order.rawStatus === 'IN_CANCEL' && order.cancelRespondBy
    ? order.cancelRespondBy
    : order.deadlineAt
  if ((!meta.canPrepare && !meta.isCancelReq) || !targetDeadline) return null
  const diff = targetDeadline - now
  if (diff < 0) {
    const absMins = Math.abs(Math.round(diff / MINUTE_MS))
    const hrs = Math.floor(absMins / 60)
    const mins = absMins % 60
    return {
      bucket: 'overdue',
      diff,
      cls: 'slaOverdue',
      rowCls: 'rowOverdue',
      label: hrs > 0 ? t('orders.hub.sla.overdueHm', { hrs, mins }) : t('orders.hub.sla.overdueM', { mins }),
    }
  }
  const totalMins = Math.max(1, Math.round(diff / MINUTE_MS))
  const hrs = Math.floor(totalMins / 60)
  const mins = totalMins % 60
  if (diff <= 6 * HOUR_MS) {
    return {
      bucket: 'critical',
      diff,
      cls: 'slaCritical',
      rowCls: 'rowUrgent',
      label: hrs > 0 ? t('orders.hub.sla.leftHm', { hrs, mins }) : t('orders.hub.sla.leftM', { mins }),
    }
  }
  if (diff <= 24 * HOUR_MS) {
    return {
      bucket: 'today',
      diff,
      cls: 'slaSoon',
      rowCls: '',
      label: t('orders.hub.sla.leftHm', { hrs, mins }),
    }
  }
  return {
    bucket: 'normal',
    diff,
    cls: 'slaOk',
    rowCls: '',
    label: t('orders.hub.sla.leftH', { hrs }),
  }
}

export default function OrderHubDemo() {
  const [searchParams] = useSearchParams()
  const [channel, setChannel] = useState(() => searchParams.get('source') === 'tiktok' ? 'TIKTOK' : 'SHOPEE')
  // Keyed by channel so filters, selections, dialogs and notices never carry over between marketplaces.
  return <ChannelOrderHub key={channel} channel={channel} setChannel={setChannel} />
}

function ChannelOrderHub({ channel, setChannel }) {
  const { t } = useI18n()
  const tiktok = channel === 'TIKTOK'
  const channelName = CHANNELS[channel]
  const navigate = useNavigate()
  const [pageTokens, setPageTokens] = useState([null])
  const pageToken = pageTokens[pageTokens.length - 1]
  const [stage, setStage] = useState('to_prepare')
  const [slaFilter, setSlaFilter] = useState('ALL')
  const [sortBy, setSortBy] = useState('SLA_ASC')
  const [query, setQuery] = useState('')
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const [packedIds, setPackedIds] = useState(() => new Set())
  const [handoverMap, setHandoverMap] = useState(() => loadHandoverMap())
  const [localNotice, setLocalNotice] = useState(null)
  const [knownTotalCount, setKnownTotalCount] = useState(null)
  const [knownStatusCounts, setKnownStatusCounts] = useState(null)
  const [now, setNow] = useState(() => Date.now())

  const [detailOrderId, setDetailOrderId] = useState(null)
  const [shipOrderSn, setShipOrderSn] = useState(null)
  const [batchShipSns, setBatchShipSns] = useState([])
  const [pickingOpen, setPickingOpen] = useState(false)
  const [escrowOrderSn, setEscrowOrderSn] = useState(null)
  const [cancelOrderSn, setCancelOrderSn] = useState(null)
  const [cancelReviewOrderSn, setCancelReviewOrderSn] = useState(null)
  const [cancelRequest, setCancelRequest] = useState(null)
  const [supportOrder, setSupportOrder] = useState(null)

  const action = useApiAction()
  const loader = useCallback(
    signal => (tiktok
      ? loadTiktokHub(pageToken, signal)
      : shopeeApi.ordersPage({ pageSize: 50, cursor: pageToken || undefined }, signal)),
    [tiktok, pageToken]
  )
  const resource = useApiResource(loader)

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    window.addEventListener('focus', resource.reload)
    return () => window.removeEventListener('focus', resource.reload)
  }, [resource.reload])

  useEffect(() => {
    if (resource.data?.totalCount != null) {
      setKnownTotalCount(resource.data.totalCount)
    }
    if (resource.data?.statusCounts) {
      setKnownStatusCounts(resource.data.statusCounts)
    }
  }, [resource.data?.totalCount, resource.data?.statusCounts])

  const markHandover = useCallback((orderSn) => {
    action.run(
      () => shopeeApi.handoverOrder(orderSn),
      t('orders.hub.notices.handoverDone', { orderSn }),
      () => {
        const ts = Date.now()
        setHandoverMap(prev => {
          const next = { ...prev, [orderSn]: ts }
          try { localStorage.setItem(HANDOVER_STORAGE_KEY, JSON.stringify(next)) } catch { /* ignore */ }
          return next
        })
        resource.reload()
      }
    )
  }, [action, resource, t])

  const enriched = useMemo(() => {
    if (tiktok) {
      return normalizeTiktokOrders(resource.data, packedIds, t).map(order => ({
        ...order,
        // TikTok gives no response deadline for cancellations, so only orders to prepare carry a ship deadline.
        sla: order.meta.canPrepare ? getSlaStatus(order, now, t) : null,
        stuck: getStuckInfo(order, now, t),
      }))
    }
    const rawList = Array.isArray(resource.data?.orders)
      ? resource.data.orders
      : (Array.isArray(resource.data) ? resource.data : [])
    return rawList.map(raw => {
      const order = normalizeShopeeOrder(raw, packedIds, handoverMap, t)
      const rawMeta = STATUS_META[order.rawStatus]
      const baseMeta = rawMeta ? { ...rawMeta, label: t(rawMeta.labelKey) } : { label: order.rawStatus, cls: 'statusDone', stage: 'all' }
      const meta = order.rawStatus === 'PROCESSED'
        ? (order.handedOver
          ? { ...baseMeta, label: t('orders.hub.status.PROCESSED_HANDED_OVER'), canHandover: false, canCancel: false }
          : { ...baseMeta, canCancel: true })
        : baseMeta
      return {
        ...order,
        meta,
        sla: getSlaStatus({ ...order, meta }, now, t),
        stuck: getStuckInfo(order, now, t),
      }
    })
  }, [tiktok, resource.data, packedIds, handoverMap, now, t])

  const kpis = useMemo(() => {
    const toPrepare = enriched.filter(o => o.meta.canPrepare)
    return {
      overdue: toPrepare.filter(o => o.sla?.bucket === 'overdue').length,
      critical: toPrepare.filter(o => o.sla?.bucket === 'critical').length,
      today: toPrepare.filter(o => ['overdue', 'critical', 'today'].includes(o.sla?.bucket)).length,
      stuck: enriched.filter(o => Boolean(o.stuck)).length,
      totalPrepare: toPrepare.length,
    }
  }, [enriched])

  const stageCounts = useMemo(() => {
    const counts = { to_prepare: 0, ready_pickup: 0, stuck: 0, cancel_request: 0, shipping: 0, completed: 0, cancelled: 0, returned: 0, all: 0 }
    for (const order of enriched) {
      counts.all += 1
      if (order.stuck) counts.stuck += 1
      if (order.meta.stage && counts[order.meta.stage] != null) counts[order.meta.stage] += 1
    }
    if (!tiktok && knownStatusCounts) {
      for (const key of Object.keys(counts)) {
        if (key !== 'stuck') counts[key] = 0
      }
      for (const [rawStatus, count] of Object.entries(knownStatusCounts)) {
        counts.all += count
        const mappedStage = STATUS_META[rawStatus]?.stage
        if (mappedStage && counts[mappedStage] != null && mappedStage !== 'all') {
          counts[mappedStage] += count
        }
      }
    }
    return counts
  }, [enriched, tiktok, knownStatusCounts])

  const visibleOrders = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = enriched.filter(order => {
      if (stage === 'stuck') {
        if (!order.stuck) return false
      } else if (stage !== 'all' && order.meta.stage !== stage) {
        return false
      }
      if (slaFilter === 'OVERDUE' && order.sla?.bucket !== 'overdue') return false
      if (slaFilter === 'CRITICAL' && order.sla?.bucket !== 'critical') return false
      if (slaFilter === 'TODAY' && !['overdue', 'critical', 'today'].includes(order.sla?.bucket)) return false
      if (q) {
        const skuText = order.items.map(i => `${i.sku} ${i.name}`).join(' ')
        const haystack = `${order.id} ${order.buyerName} ${order.trackingNumber || ''} ${skuText}`.toLowerCase()
        if (!haystack.includes(q)) return false
      }
      return true
    })

    return filtered.sort((a, b) => {
      if (stage === 'stuck') {
        return (b.stuck?.idleHours || 0) - (a.stuck?.idleHours || 0)
      }
      if (stage === 'cancel_request') {
        const aExp = a.cancelRespondBy ?? Number.MAX_SAFE_INTEGER
        const bExp = b.cancelRespondBy ?? Number.MAX_SAFE_INTEGER
        return aExp - bExp
      }
      if (sortBy === 'SLA_ASC') {
        const aDiff = a.sla ? a.sla.diff : Number.MAX_SAFE_INTEGER
        const bDiff = b.sla ? b.sla.diff : Number.MAX_SAFE_INTEGER
        if (aDiff !== bDiff) return aDiff - bDiff
        return b.createdAt - a.createdAt
      }
      if (sortBy === 'AMOUNT_DESC') return b.totalAmount - a.totalAmount
      return b.createdAt - a.createdAt
    })
  }, [enriched, stage, slaFilter, sortBy, query])

  // Orders waiting to ship without any deadline mean the backend does not return it, so a count of 0 would mislead.
  const noTiktokDeadlines = tiktok && enriched.some(o => o.meta.canPrepare) && !enriched.some(o => o.deadlineAt)
  const noDeadlineHint = t('orders.hub.kpi.noDeadlineHint')

  const detailOrder = useMemo(
    () => enriched.find(o => o.id === detailOrderId) || null,
    [enriched, detailOrderId]
  )

  const selectedOrders = useMemo(
    () => enriched.filter(o => selectedIds.has(o.id)),
    [enriched, selectedIds]
  )

  const pickingItems = useMemo(() => {
    const targetOrders = selectedOrders.length ? selectedOrders : visibleOrders.filter(o => o.meta.canPrepare)
    const map = new Map()
    for (const order of targetOrders) {
      for (const item of order.items) {
        const key = `${item.sku}::${item.variant}`
        const current = map.get(key) || { sku: item.sku, name: item.name, variant: item.variant, totalQty: 0, orderIds: [] }
        current.totalQty += item.qty
        current.orderIds.push(`${order.id} (×${item.qty})`)
        map.set(key, current)
      }
    }
    return { orders: targetOrders, rows: Array.from(map.values()) }
  }, [selectedOrders, visibleOrders])

  function toggleSelect(id) {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function selectUrgentOrders() {
    const urgentIds = visibleOrders
      .filter(o => o.meta.canPrepare && ['overdue', 'critical'].includes(o.sla?.bucket))
      .map(o => o.id)
    setSelectedIds(new Set(urgentIds))
    setLocalNotice({
      message: urgentIds.length
        ? t('orders.hub.notices.urgentSelected', { count: urgentIds.length })
        : t('orders.hub.notices.noUrgentOrders'),
    })
  }

  function markPickedOrders() {
    const next = new Set(packedIds)
    pickingItems.orders.forEach(o => next.add(o.id))
    setPackedIds(next)
    setPickingOpen(false)
    setLocalNotice({ message: t('orders.hub.notices.markedPicked', { count: pickingItems.orders.length }) })
  }

  async function downloadAwb(order) {
    const orderSn = order.id
    await action.run(async () => {
      const pdf = await (tiktok ? downloadTiktokLabel(order) : shopeeApi.awb(orderSn))
      const url = URL.createObjectURL(pdf)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `AWB-${orderSn.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
    }, t('orders.hub.notices.awbDownloaded', { orderSn, channel: channelName }))
  }

  function syncOrders() {
    if (!tiktok) {
      return action.run(
        () => shopeeApi.batchSync({ pageSize: 50 }),
        result => t('orders.hub.notices.shopeeSyncRequested', { count: result.length }),
        () => { setPageTokens([null]); resource.reload() }
      )
    }
    return action.run(
      () => tiktokApi.syncOrders({}),
      result => result?.enqueuedCount != null
        ? t('orders.hub.notices.tiktokSyncQueued', {
          enqueued: result.enqueuedCount,
          total: result.totalFetched,
          failedPart: result.failedCount ? t('orders.hub.notices.failedPart', { failedCount: result.failedCount }) : '',
        })
        : t('orders.hub.notices.tiktokSynced', { count: result?.totalFetched ?? 0 }),
      () => { setPageTokens([null]); resource.reload() }
    )
  }

  function finishTiktokAction(message, close) {
    close(null)
    setLocalNotice({ message })
    resource.reload()
  }

  function finishBatch(res) {
    setSelectedIds(new Set())
    setBatchShipSns([])
    setLocalNotice({
      message: res?.failed?.length
        ? t('orders.hub.notices.batchPartial', { ok: res.ok, total: batchShipSns.length, errors: res.failed.join('; ') })
        : t('orders.hub.notices.batchSuccess', { count: res?.ok ?? batchShipSns.length, channel: channelName }),
    })
    resource.reload()
  }

  function changePage(tokens) {
    setSelectedIds(new Set())
    setPageTokens(tokens)
  }

  const supportText = supportOrder
    ? t('orders.hub.support.template', {
      id: supportOrder.id,
      channel: channelName,
      tracking: supportOrder.trackingNumber || t('orders.hub.support.trackingNotAssigned'),
      carrier: supportOrder.carrier,
      status: supportOrder.meta.label,
      lastUpdate: dateTime(supportOrder.stuck?.lastUpdate),
      hours: supportOrder.stuck?.idleHours,
    })
    : ''
  const disconnected = tiktok && isTiktokShopDisconnected(resource)
  const nextPageToken = tiktok
    ? resource.data?.nextPageToken
    : (resource.data?.more && resource.data?.nextCursor ? resource.data.nextCursor : null)
  const displayTotalCount = resource.data?.totalCount ?? knownTotalCount
  const slaCards = [
    { id: 'OVERDUE', label: t('orders.hub.kpi.overdueLabel'), Icon: AlertTriangle, color: '#dc2626', cls: demo.kpiOverdue, value: kpis.overdue, hint: t('orders.hub.kpi.overdueHint') },
    { id: 'CRITICAL', label: t('orders.hub.kpi.criticalLabel'), Icon: Clock, color: '#d97706', cls: demo.kpiUrgent, value: kpis.critical, hint: t('orders.hub.kpi.criticalHint') },
    { id: 'TODAY', label: t('orders.hub.kpi.todayLabel'), Icon: Clock, color: '#2563eb', cls: demo.kpiToday, value: kpis.today, hint: t('orders.hub.kpi.todayHint') },
  ]

  const channelSelect = <label className={styles.field}>
    {t('orders.hub.filters.orderSource')}
    <select value={channel} onChange={e => setChannel(e.target.value)}>
      <option value="SHOPEE">{t('orders.hub.filters.shopeeLive')}</option>
      <option value="TIKTOK">{t('orders.common.tiktokShop')}</option>
    </select>
  </label>

  return (
    <div className={demo.hub}>
      <OwnerPanel title={t('orders.hub.kpi.panelTitle')}>
          <div className={demo.kpiGrid}>
            {slaCards.map(({ id, label, Icon, color, cls, value, hint }) => (
              <button
                key={id}
                type="button"
                disabled={noTiktokDeadlines}
                className={`${demo.kpiCard} ${cls} ${slaFilter === id ? demo.kpiCardActive : ''}`}
                onClick={() => { setStage('to_prepare'); setSlaFilter(slaFilter === id ? 'ALL' : id) }}
              >
                <span className={demo.kpiLabel}>{label} <Icon size={14} color={color} /></span>
                <span className={demo.kpiValue}>{noTiktokDeadlines ? '—' : value}</span>
                <span className={demo.kpiHint}>{noTiktokDeadlines ? noDeadlineHint : hint}</span>
              </button>
            ))}

            <button
              type="button"
              className={`${demo.kpiCard} ${demo.kpiStuck} ${stage === 'stuck' ? demo.kpiCardActive : ''}`}
              onClick={() => { setStage('stuck'); setSlaFilter('ALL') }}
            >
              <span className={demo.kpiLabel}>{t('orders.hub.kpi.stuckLabel')} <AlertTriangle size={14} color="#7c3aed" /></span>
              <span className={demo.kpiValue}>{kpis.stuck}</span>
              <span className={demo.kpiHint}>{t(tiktok ? 'orders.hub.kpi.stuckHintTiktok' : 'orders.hub.kpi.stuckHintShopee')}</span>
            </button>

            <button
              type="button"
              className={`${demo.kpiCard} ${demo.kpiTotal} ${slaFilter === 'ALL' && stage === 'to_prepare' ? demo.kpiCardActive : ''}`}
              onClick={() => { setStage('to_prepare'); setSlaFilter('ALL') }}
            >
              <span className={demo.kpiLabel}>{t('orders.hub.kpi.toPrepareLabel')} <PackageCheck size={14} /></span>
              <span className={demo.kpiValue}>{kpis.totalPrepare}</span>
              <span className={demo.kpiHint}>{t('orders.hub.kpi.toPrepareHint', { channel: channelName })}</span>
            </button>
          </div>
      </OwnerPanel>

      <OwnerPanel title={t('orders.hub.panelTitle')}>
        <div className={styles.filters}>
          {channelSelect}

              <label className={styles.field}>
                {t('orders.hub.filters.sortBy')}
                <select value={sortBy} onChange={e => setSortBy(e.target.value)}>
                  <option value="SLA_ASC">{t('orders.hub.filters.sortSlaAsc')}</option>
                  <option value="NEWEST">{t('orders.hub.filters.sortNewest')}</option>
                  <option value="AMOUNT_DESC">{t('orders.hub.filters.sortAmountDesc')}</option>
                </select>
              </label>

              <label className={styles.field}>
                {t('orders.hub.filters.quickSearch')}
                <input
                  type="search"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder={t('orders.hub.filters.quickSearchPlaceholder')}
                />
              </label>
        </div>

          <>
            <div className={demo.stageTabs} role="tablist" aria-label={t('orders.hub.filters.stageTabsAria')}>
              {STAGE_TABS.map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={stage === tab.id}
                  className={`${demo.stageTab} ${stage === tab.id ? demo.stageTabActive : ''}`}
                  onClick={() => { setStage(tab.id); setSelectedIds(new Set()); if (tab.id !== 'to_prepare') setSlaFilter('ALL') }}
                >
                  <span>{t(tab.labelKey)}</span>
                  <span className={demo.stageCount}>
                    {tab.id === 'all' && !tiktok && displayTotalCount != null ? displayTotalCount : (stageCounts[tab.id] ?? 0)}
                  </span>
                </button>
              ))}
            </div>

            <div className={styles.actions}>
              <Button disabled={action.busy} onClick={syncOrders}>
                <RefreshCw size={15} /> {tiktok ? t('orders.hub.actions.syncTiktok') : t('orders.hub.actions.syncShopee')}
              </Button>
              <Button variant="outline" disabled={action.busy} onClick={resource.reload}>
                {t('orders.hub.actions.refreshList')}
              </Button>
              {stage === 'to_prepare' && (
                <>
                  <Button variant="outline" disabled={noTiktokDeadlines} title={noTiktokDeadlines ? noDeadlineHint : undefined} onClick={selectUrgentOrders}>
                    {t('orders.hub.actions.selectUrgent')}
                  </Button>
                  <Button variant="outline" disabled={!pickingItems.orders.length} onClick={() => setPickingOpen(true)}>
                    {t('orders.hub.actions.pickingListCount', { count: selectedOrders.length || visibleOrders.filter(o => o.meta.canPrepare).length })}
                  </Button>
                </>
              )}
            </div>

            {selectedOrders.length > 0 && stage === 'to_prepare' && (
              <div className={demo.batchBar}>
                <span className={demo.batchInfo}>{t('orders.hub.batch.selectedPrefix')}<strong>{selectedOrders.length}</strong>{t('orders.hub.batch.selectedSuffix')}</span>
                <div className={styles.actions}>
                  <Button variant="outline" onClick={() => setPickingOpen(true)}>{t('orders.hub.actions.pickingList')}</Button>
                  <Button disabled={action.busy} onClick={() => setBatchShipSns(selectedOrders.map(o => o.id))}>
                    <Truck size={15} /> {t('orders.hub.actions.arrangeBatchCount', { count: selectedOrders.length })}
                  </Button>
                  <Button variant="secondary" onClick={() => setSelectedIds(new Set())}>{t('orders.hub.actions.clearSelection')}</Button>
                </div>
              </div>
            )}

            <Feedback value={localNotice} />
            <Feedback value={action.feedback} />
            {resource.data?.warnings?.length > 0 && (
              <Feedback value={{ error: true, message: t('orders.hub.notices.tiktokWarnings', { warnings: resource.data.warnings.map(w => t(`orders.tiktok.warnings.${w}`)).join(t('orders.tiktok.warnings.and')) }) }} />
            )}
            {disconnected ? (
              <>
                <Feedback value={{ error: true, message: t('orders.hub.notices.tiktokDisconnected') }} />
                <Button variant="outline" onClick={() => navigate('/merchant/shops?marketplace=tiktok-shop')}>{t('orders.hub.actions.connectTiktok')}</Button>
              </>
            ) : <ResourceState resource={resource} />}

            {!resource.loading && !resource.error && (
              visibleOrders.length ? (
                <DataTable
                  label={t('orders.hub.table.label', { channel: channelName })}
                  headings={stage === 'to_prepare'
                    ? ['', t('orders.hub.table.orderChannel'), t('orders.hub.table.itemsToPick'), t('orders.hub.table.total'), t('orders.hub.table.statusDeadline'), t('orders.hub.table.quickActions')]
                    : [t('orders.hub.table.orderChannel'), t('orders.hub.table.itemsToPick'), t('orders.hub.table.total'), t('orders.hub.table.statusDeadline'), t('orders.hub.table.trackingNumber'), t('orders.hub.table.actions')]}
                >
                  {visibleOrders.map(order => {
                    const rowCls = order.stuck ? demo.rowStuck : (order.sla?.rowCls ? demo[order.sla.rowCls] : '')
                    const shownItems = order.items.slice(0, MAX_VISIBLE_ITEMS)
                    const extraCount = order.items.length - shownItems.length
                    return (
                      <tr key={order.id} className={rowCls}>
                        {stage === 'to_prepare' && (
                          <td className={demo.checkboxCell}>
                            <input
                              type="checkbox"
                              aria-label={t('orders.hub.table.selectOrderAria', { id: order.id })}
                              checked={selectedIds.has(order.id)}
                              onChange={() => toggleSelect(order.id)}
                            />
                          </td>
                        )}
                        <td>
                          <strong>{order.id}</strong>
                          <p>
                            <span className={`${demo.channelBadge} ${tiktok ? demo.channelTiktok : demo.channelShopee}`}>{channelName}</span>
                            {order.packed && (
                              <span className={demo.packedBadge}>
                                <CheckCircle2 size={11} /> {t('orders.hub.table.packed')}
                              </span>
                            )}
                          </p>
                          <p className={styles.note}>{order.buyerName} · {order.buyerPhone}</p>
                        </td>
                        <td>
                          <div className={demo.itemPreview}>
                            {shownItems.map((item, idx) => (
                              <div key={idx}>
                                <strong>{item.qty}×</strong>{' '}
                                <span className={demo.itemName} title={item.name}>{item.name}</span>
                                <div className={demo.skuCode}>{item.sku} · {item.variant}</div>
                              </div>
                            ))}
                            {extraCount > 0 && (
                              <button
                                type="button"
                                className={demo.moreItemsBtn}
                                onClick={() => setDetailOrderId(order.id)}
                              >
                                {t('orders.hub.table.moreItems', { count: extraCount })}
                              </button>
                            )}
                          </div>
                        </td>
                        <td>
                          <strong>{money(order.totalAmount)}</strong>
                          {order.paymentLabel && <p className={styles.note}>{order.paymentLabel}</p>}
                        </td>
                        <td>
                          <StatusBadge status={order.rawStatus}>{order.meta.label}</StatusBadge>
                          {order.stuck && (
                            <>
                              <p>
                                <span className={demo.stuckBadge}>
                                  <AlertTriangle size={11} /> {order.stuck.badge}
                                </span>
                              </p>
                              <p className={styles.note}>
                                {t('orders.hub.table.lastUpdate', { date: dateTime(order.stuck.lastUpdate), reason: order.stuck.reason })}
                              </p>
                            </>
                          )}
                          {order.sla && (
                            <p>
                              <span className={`${demo.slaBadge} ${demo[order.sla.cls]}`}>
                                <Clock size={11} /> {order.sla.label}
                              </span>
                            </p>
                          )}
                          {order.sla && (
                            <p className={styles.note}>
                              {t('orders.hub.table.due', { date: dateTime(order.deadlineAt) })}
                            </p>
                          )}
                        </td>
                        {stage !== 'to_prepare' && (
                          <td>
                            {order.trackingNumber ? <strong>{order.trackingNumber}</strong> : '—'}
                            <p className={styles.note}>{order.carrier}</p>
                          </td>
                        )}
                        <td>
                          <div className={styles.actions}>
                            {order.meta.canPrepare && (
                              <Button disabled={action.busy} onClick={() => setShipOrderSn(order.id)}>
                                {t('orders.hub.actions.prepareOrder')}
                              </Button>
                            )}
                            {order.meta.canHandover && (
                              <Button disabled={action.busy} onClick={() => markHandover(order.id)}>
                                <Truck size={14} /> {t('orders.hub.actions.handOver')}
                              </Button>
                            )}
                            {(order.meta.hasLabel || order.trackingNumber) && (
                              <Button variant="outline" disabled={action.busy} onClick={() => downloadAwb(order)}>
                                <Printer size={14} /> {t('orders.hub.actions.printLabel')}
                              </Button>
                            )}
                            {order.stuck && (
                              <Button variant="outline" onClick={() => setSupportOrder(order)}>
                                {t('orders.hub.actions.reportSupport')}
                              </Button>
                            )}
                            {order.meta.isCancelReq && (
                              <Button variant="destructive" onClick={() => (tiktok ? setCancelRequest(order.cancelRequest) : setCancelReviewOrderSn(order.id))}>
                                {t('orders.hub.actions.reviewCancellation')}
                              </Button>
                            )}
                            {order.meta.canCancel && (
                              <Button variant="destructive" onClick={() => setCancelOrderSn(order.id)}>
                                {t('orders.hub.actions.cancelOrder')}
                              </Button>
                            )}
                            <Button variant="outline" onClick={() => setDetailOrderId(order.id)}>{t('orders.hub.actions.viewDetails')}</Button>
                            {!(tiktok && order.rawStatus === 'UNPAID') && <Button variant="outline" onClick={() => setEscrowOrderSn(order.id)}>{t('orders.hub.actions.viewEscrow')}</Button>}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </DataTable>
              ) : (
                <p className={styles.empty}>{t('orders.common.noOrdersMatch')}</p>
              )
            )}
            {!resource.loading && !resource.error && (pageTokens.length > 1 || nextPageToken) && (
              <div className={`${styles.actions} ${styles.pagination}`}>
                <Button variant="secondary" disabled={pageTokens.length === 1} onClick={() => changePage(pageTokens.slice(0, -1))}>{t('orders.common.previousPage')}</Button>
                <span>{t('orders.hub.table.paginationInfo', { page: pageTokens.length, totalPart: displayTotalCount != null ? t('orders.common.ordersCountSuffix', { count: displayTotalCount }) : '' })}</span>
                <Button variant="secondary" disabled={!nextPageToken} onClick={() => changePage([...pageTokens, nextPageToken])}>{t('orders.common.nextPage')}</Button>
              </div>
            )}
          </>
      </OwnerPanel>

      {/* Modal: order detail (wide enough for the full item table) */}
      <Dialog open={Boolean(detailOrder)} onOpenChange={open => { if (!open) setDetailOrderId(null) }}>
        <DialogContent className={`${styles.dialog} ${styles.marketplaceDialog} ${demo.detailDialog}`}>
          <DialogTitle>{t('orders.common.orderTitle', { id: detailOrder?.id })}</DialogTitle>
          <DialogDescription>
            {channelName} · {detailOrder?.meta.label}
          </DialogDescription>
          {detailOrder && (
            <>
              <div className={demo.detailMeta}>
                <div>{t('orders.hub.detail.recipient')}<strong>{detailOrder.buyerName}</strong><span>{detailOrder.buyerPhone}</span></div>
                <div>{t('orders.hub.detail.shipping')}<strong>{detailOrder.carrier}</strong><span>{detailOrder.trackingNumber || t('orders.hub.detail.noTrackingYet')}</span></div>
                <div>{t('orders.hub.detail.shipBy')}<strong>{dateTime(detailOrder.deadlineAt)}</strong><span>{detailOrder.sla ? detailOrder.sla.label : '—'}</span></div>
              </div>
              <p><strong>{t('orders.hub.detail.deliveryAddressMasked')}</strong> {detailOrder.shippingAddress}</p>
              {detailOrder.buyerNote && <p className={demo.noteBox}><strong>{t('orders.hub.detail.note')}</strong> {detailOrder.buyerNote}</p>}
              {detailOrder.items.length ? (
                <DataTable label={t('orders.hub.detail.itemsTableLabel')} headings={[t('orders.hub.detail.colSkuItem'), t('orders.hub.detail.colQty'), t('orders.hub.detail.colUnitPrice'), t('orders.hub.detail.colAmount')]}>
                  {detailOrder.items.map((item, idx) => (
                    <tr key={idx}>
                      <td><strong>{item.name}</strong><p className={demo.skuCode}>{item.sku} · {item.variant}</p></td>
                      <td>{item.qty}</td>
                      <td>{money(item.price)}</td>
                      <td>{money(item.price * item.qty)}</td>
                    </tr>
                  ))}
                </DataTable>
              ) : (
                <p className={styles.empty}>{t('orders.hub.detail.noItems')}</p>
              )}
              {tiktok && <TiktokDetailTools orderId={detailOrder.id} items={detailOrder.items} />}
              <div className={styles.actions}>
                {detailOrder.meta.canPrepare && (
                  <Button onClick={() => { setDetailOrderId(null); setShipOrderSn(detailOrder.id) }}>
                    {t('orders.hub.detail.prepareOrderNow')}
                  </Button>
                )}
                {detailOrder.meta.canHandover && (
                  <Button onClick={() => { markHandover(detailOrder.id); setDetailOrderId(null) }}>
                    <Truck size={14} /> {t('orders.hub.detail.handOverToCarrier')}
                  </Button>
                )}
                {(detailOrder.meta.hasLabel || detailOrder.trackingNumber) && (
                  <Button variant="outline" disabled={action.busy} onClick={() => downloadAwb(detailOrder)}>
                    <Printer size={14} /> {t('orders.hub.detail.printLabelAwb')}
                  </Button>
                )}
                <Button variant="secondary" onClick={() => setDetailOrderId(null)}>{t('orders.common.close')}</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal: arrange a single shipment (shipping-parameter and ship APIs) */}
      {shipOrderSn && tiktok && (
        <TiktokShipDialog orderId={shipOrderSn} close={() => setShipOrderSn(null)} done={message => finishTiktokAction(message, setShipOrderSn)} />
      )}
      {shipOrderSn && !tiktok && (
        <ShipOrderDialog
          orderSn={shipOrderSn}
          close={() => setShipOrderSn(null)}
          reload={resource.reload}
        />
      )}

      {/* Modal: batch shipment */}
      {batchShipSns.length > 0 && tiktok && (
        <TiktokBatchShipDialog orderIds={batchShipSns} close={() => setBatchShipSns([])} done={finishBatch} />
      )}
      {batchShipSns.length > 0 && !tiktok && (
        <BatchShipDialog
          orderSns={batchShipSns}
          close={() => setBatchShipSns([])}
          done={finishBatch}
        />
      )}

      {/* Modal: picking list */}
      <Dialog open={pickingOpen} onOpenChange={setPickingOpen}>
        <DialogContent className={`${styles.dialog} ${styles.marketplaceDialog} ${demo.detailDialog}`}>
          <DialogTitle>{t('orders.hub.picking.title')}</DialogTitle>
          <DialogDescription>
            {t('orders.hub.picking.description', { count: pickingItems.orders.length })}
          </DialogDescription>
          {pickingItems.rows.length ? (
            <DataTable label={t('orders.hub.picking.tableLabel')} headings={[t('orders.hub.picking.colSkuItem'), t('orders.hub.picking.colTotalToPick'), t('orders.hub.picking.colOrders')]}>
              {pickingItems.rows.map(row => (
                <tr key={`${row.sku}:${row.variant}`}>
                  <td>
                    <strong>{row.name}</strong>
                    <p className={demo.skuCode}>{row.sku} · {row.variant}</p>
                  </td>
                  <td><span className={demo.pickingTotal}>{row.totalQty}</span></td>
                  <td>{row.orderIds.join(', ')}</td>
                </tr>
              ))}
            </DataTable>
          ) : (
            <p className={styles.empty}>{t('orders.hub.picking.empty')}</p>
          )}
          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => setPickingOpen(false)}>{t('orders.common.close')}</Button>
            <Button variant="outline" onClick={markPickedOrders}>{t('orders.hub.picking.markPickedPacked')}</Button>
            <Button
              disabled={!pickingItems.orders.length}
              onClick={() => {
                const sns = pickingItems.orders.map(o => o.id)
                setPickingOpen(false)
                setBatchShipSns(sns)
              }}
            >
              {t('orders.hub.picking.arrangeBatch', { count: pickingItems.orders.length })}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: escrow */}
      {escrowOrderSn && (tiktok
        ? <TiktokEscrowDialog orderId={escrowOrderSn} close={() => setEscrowOrderSn(null)} />
        : <EscrowDialog orderSn={escrowOrderSn} close={() => setEscrowOrderSn(null)} />)}

      {/* Modal: cancel order / review cancellation */}
      {cancelOrderSn && (tiktok
        ? <TiktokCancelDialog orderId={cancelOrderSn} close={() => setCancelOrderSn(null)} done={message => finishTiktokAction(message, setCancelOrderSn)} />
        : <CancelDialog orderSn={cancelOrderSn} close={() => setCancelOrderSn(null)} reload={resource.reload} />)}
      {cancelReviewOrderSn && <BuyerCancelDialog orderSn={cancelReviewOrderSn} close={() => setCancelReviewOrderSn(null)} reload={resource.reload} />}
      {cancelRequest && <TiktokBuyerCancelDialog request={cancelRequest} close={() => setCancelRequest(null)} done={message => finishTiktokAction(message, setCancelRequest)} />}

      {/* Modal: report a stuck order */}
      <Dialog open={Boolean(supportOrder)} onOpenChange={open => { if (!open) setSupportOrder(null) }}>
        <DialogContent className={`${styles.dialog} ${styles.marketplaceDialog}`}>
          <DialogTitle>{t('orders.hub.support.title')}</DialogTitle>
          <DialogDescription>{t('orders.hub.support.description', { id: supportOrder?.id, channel: channelName })}</DialogDescription>
          {supportOrder && (
            <>
              <div className={demo.detailMeta}>
                <div>{t('orders.hub.support.trackingNumber')}<strong>{supportOrder.trackingNumber || t('orders.common.none')}</strong><span>{supportOrder.carrier}</span></div>
                <div>{t('orders.hub.support.currentStatus')}<strong>{supportOrder.meta.label}</strong><span>{supportOrder.stuck?.badge}</span></div>
                <div>{t('orders.hub.support.lastUpdate')}<strong>{dateTime(supportOrder.stuck?.lastUpdate)}</strong><span>{t('orders.hub.support.idleHours', { hours: supportOrder.stuck?.idleHours })}</span></div>
              </div>
              <div className={demo.noteBox}>
                <strong>{t('orders.hub.support.messageHeading')}</strong>
                <p>{supportText}</p>
              </div>
              <div className={styles.actions}>
                <Button variant="secondary" onClick={() => setSupportOrder(null)}>{t('orders.common.close')}</Button>
                <Button onClick={() => {
                  navigator.clipboard?.writeText(supportText).catch(() => {})
                  setLocalNotice({ message: t('orders.hub.notices.supportCopied', { id: supportOrder.id }) })
                  setSupportOrder(null)
                }}>
                  {t('orders.hub.support.copyMessage')}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ShipOrderDialog({ orderSn, close, reload }) {
  const { t } = useI18n()
  const action = useApiAction()
  const [mode, setMode] = useState('dropoff')
  const [address, setAddress] = useState('')
  const [slot, setSlot] = useState('')
  const [branch, setBranch] = useState('')
  const loader = useCallback(() => shopeeApi.shippingParameters(orderSn), [orderSn])
  const resource = useApiResource(loader)
  const parameters = resource.data
  const addresses = parameters?.pickupAddresses || []
  const selectedAddress = addresses.find(item => String(item.addressId) === address)

  function submit(event) {
    event.preventDefault()
    action.run(
      () => shopeeApi.ship(
        orderSn,
        mode === 'pickup'
          ? { shippingMode: 'pickup', addressId: Number(address), pickupTimeId: slot }
          : { shippingMode: 'dropoff', ...(branch ? { branchId: Number(branch) } : {}) }
      ),
      result => result?.trackingNumber
        ? t('orders.hub.shopeeDialogs.shipConfirmedTracking', { trackingNumber: result.trackingNumber })
        : t('orders.hub.shopeeDialogs.shipArranged'),
      () => { reload(); close() }
    )
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
      <DialogContent className={`${styles.dialog} ${styles.marketplaceDialog}`}>
        <DialogTitle>{t('orders.common.arrangeShipment')}</DialogTitle>
        <DialogDescription>{t('orders.common.shopeeOrder', { id: orderSn })}</DialogDescription>
        <ResourceState resource={resource} />
        {!resource.loading && !resource.error && (
          <form className={styles.form} onSubmit={submit}>
            <label className={styles.field}>
              {t('orders.common.handoverMethod')}
              <select value={mode} onChange={e => setMode(e.target.value)}>
                <option value="dropoff">{t('orders.common.handoverDropoffFull')}</option>
                <option value="pickup">{t('orders.common.handoverPickupFull')}</option>
              </select>
            </label>
            {mode === 'pickup' ? (
              <>
                <label className={styles.field}>
                  {t('orders.hub.shopeeDialogs.pickupAddress')}
                  <select required value={address} onChange={e => { setAddress(e.target.value); setSlot('') }}>
                    <option value="">{t('orders.hub.shopeeDialogs.selectPickupAddress')}</option>
                    {addresses.map(item => <option key={item.addressId} value={item.addressId}>{item.address}</option>)}
                  </select>
                </label>
                <label className={styles.field}>
                  {t('orders.hub.shopeeDialogs.pickupTimeSlot')}
                  <select required value={slot} onChange={e => setSlot(e.target.value)}>
                    <option value="">{t('orders.hub.shopeeDialogs.selectTimeSlot')}</option>
                    {selectedAddress?.timeSlots?.map(item => (
                      <option key={item.pickupTimeId} value={item.pickupTimeId}>
                        {dateTime(item.date)} · {item.timeText}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            ) : parameters?.dropoffBranches?.length ? (
              <label className={styles.field}>
                {t('orders.hub.shopeeDialogs.dropoffBranch')}
                <select required value={branch} onChange={e => setBranch(e.target.value)}>
                  <option value="">{t('orders.hub.shopeeDialogs.selectBranch')}</option>
                  {parameters.dropoffBranches.map(item => (
                    <option key={item.branchId} value={item.branchId}>{item.address || item.branchId}</option>
                  ))}
                </select>
              </label>
            ) : (
              <p className={styles.note}>{t('orders.hub.shopeeDialogs.noBranchRequired')}</p>
            )}
            <Feedback value={action.feedback} />
            <div className={styles.actions}>
              <Button type="button" variant="secondary" disabled={action.busy} onClick={close}>{t('orders.common.back')}</Button>
              <Button type="submit" disabled={action.busy}>{action.busy ? t('orders.common.submitting') : t('orders.common.confirmShipment')}</Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function BatchShipDialog({ orderSns, close, done }) {
  const { t } = useI18n()
  const action = useApiAction()
  const [mode, setMode] = useState('dropoff')

  function submit(event) {
    event.preventDefault()
    action.run(async () => {
      let ok = 0
      const failed = []
      for (const orderSn of orderSns) {
        try {
          const params = await shopeeApi.shippingParameters(orderSn)
          const firstAddress = params?.pickupAddresses?.[0]
          const firstSlot = firstAddress?.timeSlots?.[0]
          const firstBranch = params?.dropoffBranches?.[0]
          const body = mode === 'pickup' && firstAddress && firstSlot
            ? { shippingMode: 'pickup', addressId: firstAddress.addressId, pickupTimeId: firstSlot.pickupTimeId }
            : { shippingMode: 'dropoff', ...(firstBranch ? { branchId: firstBranch.branchId } : {}) }
          await shopeeApi.ship(orderSn, body)
          ok += 1
        } catch (err) {
          failed.push(`${orderSn}: ${err.message}`)
        }
      }
      if (ok === 0 && failed.length) {
        throw new Error(t('orders.hub.shopeeDialogs.batchFailed', { error: failed[0] }))
      }
      return { ok, failed }
    },
    res => res.failed.length
      ? t('orders.hub.notices.batchPartial', { ok: res.ok, total: orderSns.length, errors: res.failed.join('; ') })
      : t('orders.hub.shopeeDialogs.batchSuccess', { count: res.ok }),
    done)
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
      <DialogContent className={`${styles.dialog} ${styles.marketplaceDialog}`}>
        <DialogTitle>{t('orders.hub.shopeeDialogs.batchTitle', { count: orderSns.length })}</DialogTitle>
        <DialogDescription>
          {t('orders.hub.shopeeDialogs.batchDescription')}
        </DialogDescription>
        <form className={styles.form} onSubmit={submit}>
          <div className={demo.noteBox}>{t('orders.tiktok.dialogs.ordersToProcess')} <strong>{orderSns.join(', ')}</strong></div>
          <label className={styles.field}>
            {t('orders.hub.shopeeDialogs.defaultHandoverMethod')}
            <select value={mode} onChange={e => setMode(e.target.value)}>
              <option value="dropoff">{t('orders.common.handoverDropoffFull')}</option>
              <option value="pickup">{t('orders.hub.shopeeDialogs.handoverPickupEarliest')}</option>
            </select>
          </label>
          <Feedback value={action.feedback} />
          <div className={styles.actions}>
            <Button type="button" variant="secondary" disabled={action.busy} onClick={close}>{t('orders.common.back')}</Button>
            <Button type="submit" disabled={action.busy}>{action.busy ? t('orders.common.processing') : t('orders.common.confirmBatchShipment')}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function EscrowDialog({ orderSn, close }) {
  const { t } = useI18n()
  const loader = useCallback(() => shopeeApi.escrow(orderSn), [orderSn])
  const resource = useApiResource(loader)
  const p = resource.data
  return (
    <Dialog open onOpenChange={open => { if (!open) close() }}>
      <DialogContent className={`${styles.dialog} ${styles.marketplaceDialog}`}>
        <DialogTitle>{t('orders.hub.shopeeDialogs.escrowTitle')}</DialogTitle>
        <DialogDescription>{t('orders.common.shopeeOrder', { id: orderSn })}</DialogDescription>
        <ResourceState resource={resource} />
        {!resource.loading && !resource.error && p && (
          <dl className={styles.details}>
            {[
              ['originalItemTotal', t('orders.escrow.originalItemTotal'), p.orderOriginalPrice],
              ['buyerPaidTotal', t('orders.escrow.buyerPaidTotal'), p.buyerTotalAmount],
              ['shopeeShippingRebate', t('orders.escrow.shopeeShippingRebate'), p.shopeeShippingRebate],
              ['commissionFee', t('orders.escrow.commissionFee'), p.commissionFee],
              ['transactionFee', t('orders.escrow.transactionFee'), p.sellerTransactionFee],
              ['serviceFee', t('orders.escrow.serviceFee'), p.serviceFee],
              ['returnShippingFee', t('orders.escrow.returnShippingFee'), p.reverseShippingFee],
              ['returnRefund', t('orders.escrow.returnRefund'), p.sellerReturnRefund],
              ['expectedPayout', t('orders.escrow.expectedPayout'), Math.max(0, Number(p.escrowAmount || 0))],
            ].map(([key, label, value]) => (
              <div key={key}><dt>{label}</dt><dd>{money(value)}</dd></div>
            ))}
          </dl>
        )}
        <div className={styles.actions}>
          <Button variant="secondary" onClick={close}>{t('orders.common.close')}</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function CancelDialog({ orderSn, close, reload }) {
  const { t } = useI18n()
  const action = useApiAction()
  const [reason, setReason] = useState('OUT_OF_STOCK')
  function submit(event) {
    event.preventDefault()
    action.run(async () => {
      const res = await shopeeApi.cancelOrder(orderSn, reason)
      if (res?.canceled === false) throw new Error(t('orders.hub.shopeeDialogs.cancelRejected'))
      return res
    }, t('orders.common.orderCancelled', { id: orderSn }), () => { reload(); close() })
  }
  return (
    <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
      <DialogContent className={`${styles.dialog} ${styles.marketplaceDialog}`}>
        <DialogTitle>{t('orders.hub.shopeeDialogs.cancelTitle')}</DialogTitle>
        <DialogDescription>{t('orders.common.orderTitle', { id: orderSn })}</DialogDescription>
        <form className={styles.form} onSubmit={submit}>
          <label className={styles.field}>
            {t('orders.common.cancellationReason')}
            <select value={reason} onChange={e => setReason(e.target.value)}>
              <option value="OUT_OF_STOCK">{t('orders.hub.shopeeDialogs.reasonOutOfStock')}</option>
              <option value="UNDELIVERABLE_AREA">{t('orders.hub.shopeeDialogs.reasonUndeliverableArea')}</option>
              <option value="CUSTOMER_REQUEST">{t('orders.hub.shopeeDialogs.reasonBuyerRequest')}</option>
            </select>
          </label>
          <Feedback value={action.feedback} />
          <div className={styles.actions}>
            <Button type="button" variant="secondary" disabled={action.busy} onClick={close}>{t('orders.common.back')}</Button>
            <Button type="submit" variant="destructive" disabled={action.busy}>
              {action.busy ? t('orders.common.submitting') : t('orders.common.confirmCancellation')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function BuyerCancelDialog({ orderSn, close, reload }) {
  const { t } = useI18n()
  const action = useApiAction()
  const [operation, setOperation] = useState('ACCEPT')
  function submit(event) {
    event.preventDefault()
    action.run(async () => {
      const res = await shopeeApi.handleCancellation(orderSn, operation)
      if (res?.success === false) throw new Error(t('orders.hub.shopeeDialogs.actionRejected'))
      return res
    }, t('orders.common.buyerCancelProcessed'), () => { reload(); close() })
  }
  return (
    <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
      <DialogContent className={`${styles.dialog} ${styles.marketplaceDialog}`}>
        <DialogTitle>{t('orders.common.reviewBuyerCancellation')}</DialogTitle>
        <DialogDescription>{t('orders.common.orderTitle', { id: orderSn })}</DialogDescription>
        <form className={styles.form} onSubmit={submit}>
          <label className={styles.field}>
            {t('orders.common.sellerDecision')}
            <select value={operation} onChange={e => setOperation(e.target.value)}>
              <option value="ACCEPT">{t('orders.common.acceptCancellation')}</option>
              <option value="REJECT">{t('orders.common.rejectCancellation')}</option>
            </select>
          </label>
          <Feedback value={action.feedback} />
          <div className={styles.actions}>
            <Button type="button" variant="secondary" disabled={action.busy} onClick={close}>{t('orders.common.back')}</Button>
            <Button type="submit" disabled={action.busy}>
              {action.busy ? t('orders.common.submitting') : t('orders.common.confirmDecision')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
