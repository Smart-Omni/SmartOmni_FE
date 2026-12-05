import { StatusBadge } from '@/shared/ui/status-badge'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle, ArrowUpRight, Boxes, CalendarDays, Check, ChevronDown, Clock3,
  History, Lightbulb, MessageCircle, Plus, RefreshCw, Search, Send,
  Settings2, ShieldCheck, SlidersHorizontal, Sparkles, Trash2, TrendingUp, X,
} from 'lucide-react'
import { insightsApi } from '@/services/api/insights'
import { productApi } from '@/services/api/operations'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { useI18n } from '@/shared/i18n'
import styles from './InsightsDemo.module.css'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { WorkspaceState } from '@/shared/ui/workspace-state'
import { Button } from '@/shared/ui/button'
import { LoadingState } from '@/shared/ui/loading-state'
import OmniChatArtwork from './OmniChatArtwork'
import WorkspaceFilter from './WorkspaceFilter'
import { Pagination } from '@/shared/ui/pagination'

const number = value => new Intl.NumberFormat('vi-VN').format(Math.round(Number(value || 0)))
const decimal = value => (value == null ? '—' : Number(value).toFixed(1).replace('.', ','))
const currency = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value || 0))

const CONFIG_SOURCE_LABELS = {
  SKU: 'Riêng SKU',
  TENANT_DEFAULT: 'Mặc định shop',
  SYSTEM_DEFAULT: 'Mặc định hệ thống',
}

const DISCOUNT_PRESETS = [0, 5, 10, 15, 20, 30, 50]

function conversationDate(date) {
  return date ? new Date(date).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }) : ''
}

function formatContextMeta(meta) {
  if (!meta || typeof meta !== 'object') return ''
  const parts = []
  if (meta.snapshotPeriodDays) parts.push(`Phân tích ${meta.snapshotPeriodDays} ngày`)
  if (meta.upcomingEventCount > 0) parts.push(`${meta.upcomingEventCount} sự kiện sắp tới`)
  return parts.join(' · ')
}

function platformLabel(platform) {
  if (platform === 'SHOPEE') return 'Shopee'
  if (platform === 'TIKTOK_SHOP') return 'TikTok Shop'
  return 'Cả hai sàn'
}

function daysInclusive(startDate, endDate) {
  if (!startDate) return 3
  const s = new Date(`${startDate}T00:00:00`)
  const e = new Date(`${endDate || startDate}T00:00:00`)
  const diff = Math.round((e - s) / 86400000) + 1
  return Math.max(1, Math.min(30, diff))
}

function marginStatusMeta(status) {
  if (status === 'LOSS_RISK') return { label: 'Nguy cơ lỗ', cls: styles.advBadgeDanger, color: '#b91c1c' }
  if (status === 'LOW_MARGIN') return { label: 'Biên mỏng', cls: styles.advBadgeWarn, color: '#a16207' }
  if (status === 'SAFE') return { label: 'An toàn', cls: styles.advBadgeSafe, color: '#15803d' }
  if (status === 'NOT_LISTED') return { label: 'Chưa lên sàn', cls: styles.advBadgeMuted, color: '#64748b' }
  return { label: 'Chưa nhập giá vốn', cls: styles.advBadgeMuted, color: '#64748b' }
}

function renderInlineMarkdown(text, keyPrefix) {
  const tokens = String(text || '').split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g)
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return <strong key={key}>{token.slice(2, -2)}</strong>
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return <code key={key}>{token.slice(1, -1)}</code>
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      return <em key={key}>{token.slice(1, -1)}</em>
    }
    return token
  })
}

function FormattedChatContent({ content }) {
  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n')
  const blocks = []
  let listType = null
  let listItems = []
  let paraLines = []

  const flushList = () => {
    if (!listItems.length) return
    const items = listItems
    const type = listType
    listItems = []
    listType = null
    const Tag = type === 'ol' ? 'ol' : 'ul'
    blocks.push(
      <Tag key={`list-${blocks.length}`}>
        {items.map((item, i) => <li key={i}>{renderInlineMarkdown(item, `li-${blocks.length}-${i}`)}</li>)}
      </Tag>
    )
  }

  const flushPara = () => {
    if (!paraLines.length) return
    const joined = paraLines.join('\n')
    paraLines = []
    blocks.push(<p key={`p-${blocks.length}`}>{renderInlineMarkdown(joined, `p-${blocks.length}`)}</p>)
  }

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (!trimmed) {
      flushPara()
      flushList()
      continue
    }
    if (/^[-*_]{3,}$/.test(trimmed)) {
      flushPara()
      flushList()
      blocks.push(<hr key={`hr-${blocks.length}`} className={styles.advisorChatDivider} />)
      continue
    }
    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/)
    if (headingMatch) {
      flushPara()
      flushList()
      blocks.push(<h4 key={`h-${blocks.length}`}>{renderInlineMarkdown(headingMatch[1], `h-${blocks.length}`)}</h4>)
      continue
    }
    const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/)
    if (ulMatch) {
      flushPara()
      if (listType && listType !== 'ul') flushList()
      listType = 'ul'
      listItems.push(ulMatch[1])
      continue
    }
    const olMatch = trimmed.match(/^\d+[.)]\s+(.+)$/)
    if (olMatch) {
      flushPara()
      if (listType && listType !== 'ol') flushList()
      listType = 'ol'
      listItems.push(olMatch[1])
      continue
    }
    flushList()
    paraLines.push(rawLine)
  }
  flushPara()
  flushList()

  return <div className={styles.advisorChatBubble}>{blocks}</div>
}

function isCanceled(error) {
  return error?.name === 'CanceledError' || error?.code === 'ERR_CANCELED' || error?.name === 'AbortError'
}

function isProGateError(error) {
  return error?.status === 403 && (error?.code === 'FEATURE_NOT_AVAILABLE' || !error?.code)
}

function TablePagination({ totalItems, page, pageSize, onPageChange, onPageSizeChange, unitLabel = 'SKU' }) {
  const { t } = useI18n()
  if (totalItems <= 0) return null
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const safePage = Math.min(page, totalPages)
  const from = (safePage - 1) * pageSize + 1
  const to = Math.min(totalItems, safePage * pageSize)

  return (
    <footer className={styles.advPagination}>
      <span className={styles.advPaginationSummary}>
        {t('insights.advisor.paginationShowing')} {number(from)}–{number(to)} / {number(totalItems)} {unitLabel}
      </span>
      <Pagination
        page={safePage}
        pageCount={totalPages}
        onPageChange={onPageChange}
        label={t('insights.advisor.paginationNavAria')}
        previousLabel={t('insights.advisor.paginationPrev')}
        nextLabel={t('insights.advisor.paginationNext')}
        pageLabel={value => t('orders.common.pageNumber', { page: value })}
      />
      <div className={styles.advPaginationSize}>
        <span>{t('insights.advisor.paginationPerPage')}</span>
        <WorkspaceFilter
          label={t('insights.advisor.paginationPerPageAria')}
          value={String(pageSize)}
          onChange={value => { onPageSizeChange(Number(value)); onPageChange(1) }}
          options={[10, 20, 50].map(size => ({ value: String(size), label: String(size) }))}
        />
      </div>
    </footer>
  )
}

function ChannelMarginCell({ detail }) {
  const { pick } = useI18n()
  if (!detail || detail.status === 'NOT_LISTED') {
    return <StatusBadge tone="warning">{pick('Chưa liên kết', 'Not listed')}</StatusBadge>
  }
  const meta = marginStatusMeta(detail.status)
  return (
    <div className={styles.advChannelBox}>
      <div className={styles.advChannelLine}>
        <span className={styles.advChannelSub}>
          {currency(detail.listingPrice)} → {currency(detail.discountedPrice)}
        </span>
      </div>
      {detail.status === 'MISSING_COST_PRICE' ? (
        <span className={styles.advChannelSub}>{pick('Phí', 'Fee')} ~{currency(detail.estimatedFeeAmount)} ({decimal(detail.feeRatePct)}%)</span>
      ) : (
        <>
          <div className={styles.advChannelLine}>
            <strong style={{ color: meta.color }}>
              {currency(detail.netProfitPerUnit)} ({decimal(detail.netMarginPct)}%)
            </strong>
          </div>
          <span className={styles.advChannelSub}>
            {pick('Phí', 'Fee')} {decimal(detail.feeRatePct)}% · {pick('Giảm tối đa', 'Max safe off')}: <strong>{decimal(detail.maxSafeDiscountPct)}%</strong>
          </span>
        </>
      )}
    </div>
  )
}

export default function ApiInsights() {
  const { t, locale, pick } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const initialTab = searchParams.get('tab')
  const [activeTab, setActiveTab] = useState(
    ['inventory', 'margin', 'simulator'].includes(initialTab) ? initialTab : 'inventory'
  )

  const [snapshot, setSnapshot] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [proRequired, setProRequired] = useState(false)
  const [period, setPeriod] = useState('7')
  const [includeCalendarUplift, setIncludeCalendarUplift] = useState(true)
  const [historyError, setHistoryError] = useState(null)
  const [generating, setGenerating] = useState(false)

  // Tab 1: Unified inventory table search, filter, pagination & right-side drawer
  const [inventorySearch, setInventorySearch] = useState('')
  const [inventoryFilter, setInventoryFilter] = useState('ALL') // ALL | URGENT | WARNING | OK
  const [inventoryPage, setInventoryPage] = useState(1)
  const [inventoryPageSize, setInventoryPageSize] = useState(10)
  const [drawerSkuId, setDrawerSkuId] = useState(null)
  const drawerFocusRef = useRef(null)
  const drawerTransitionRef = useRef(false)

  // Planning config modal state
  const [planningModalOpen, setPlanningModalOpen] = useState(false)
  const planningFocusRef = useRef(null)
  const planningLauncherRef = useRef(null)
  const [planningConfigs, setPlanningConfigs] = useState(null)
  const [configTarget, setConfigTarget] = useState('default')
  const [configForm, setConfigForm] = useState({
    leadTimeDays: '7',
    safetyStockDays: '3',
    safetyStockUnits: '',
    moq: '1',
    costPrice: '',
  })
  const [savingConfig, setSavingConfig] = useState(false)
  const [configMessage, setConfigMessage] = useState('')
  const [configError, setConfigError] = useState('')

  // Tab 2: Per-channel Pre-sale Margin Estimator state
  const [marginPlatform, setMarginPlatform] = useState('ALL') // ALL | SHOPEE | TIKTOK_SHOP
  const [marginDiscount, setMarginDiscount] = useState(15)
  const [marginCustomFee, setMarginCustomFee] = useState('')
  const [marginSearch, setMarginSearch] = useState('')
  const [marginStatusFilter, setMarginStatusFilter] = useState('ALL')
  const [marginPage, setMarginPage] = useState(1)
  const [marginPageSize, setMarginPageSize] = useState(10)
  const [marginLoading, setMarginLoading] = useState(false)
  const [marginError, setMarginError] = useState('')
  const [marginResult, setMarginResult] = useState(null)
  const [costDrafts, setCostDrafts] = useState({})
  const [savingCostSkuId, setSavingCostSkuId] = useState(null)
  const [savedCostSkuId, setSavedCostSkuId] = useState(null)

  // Tab 3: Campaign Simulator (What-If) + Calendar event picker
  const [calendarEvents, setCalendarEvents] = useState([])
  const [selectedEventKey, setSelectedEventKey] = useState(searchParams.get('eventKey') || '')
  const [whatIfSkuId, setWhatIfSkuId] = useState('')
  const [whatIfPlatform, setWhatIfPlatform] = useState('BOTH')
  const [whatIfUplift, setWhatIfUplift] = useState('60')
  const [whatIfDays, setWhatIfDays] = useState('3')
  const [whatIfDiscount, setWhatIfDiscount] = useState('15')
  const [whatIfLoading, setWhatIfLoading] = useState(false)
  const [whatIfError, setWhatIfError] = useState('')
  const [whatIfResult, setWhatIfResult] = useState(null)
  const [whatIfPage, setWhatIfPage] = useState(1)
  const [whatIfPageSize, setWhatIfPageSize] = useState(10)

  // Persistent Gemini chat state
  const [chatOpen, setChatOpen] = useState(false)
  const [chatDraft, setChatDraft] = useState('')
  const [conversations, setConversations] = useState([])
  const [activeConversationId, setActiveConversationId] = useState(null)
  const [chatMessages, setChatMessages] = useState([])
  const [loadingConversations, setLoadingConversations] = useState(false)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [sendingChat, setSendingChat] = useState(false)
  const [chatError, setChatError] = useState('')
  const chatEndRef = useRef(null)
  const chatLauncherRef = useRef(null)
  const autoAppliedEventRef = useRef(false)
  const autoOpenedAskAiRef = useRef(false)

  // Draggable floating AI Chat bubble position (saved in localStorage)
  const [launcherPos, setLauncherPos] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('smartomni_ai_chat_pos') || 'null')
      if (saved && typeof saved.x === 'number' && typeof saved.y === 'number') return saved
    } catch { /* ignore */ }
    return null
  })
  const dragStateRef = useRef({ active: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 })

  const handleLauncherPointerDown = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
    }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  const handleLauncherPointerMove = (e) => {
    const st = dragStateRef.current
    if (!st.active) return
    const dx = e.clientX - st.startX
    const dy = e.clientY - st.startY
    if (!st.moved && Math.hypot(dx, dy) < 6) return
    st.moved = true
    const size = 54
    const pad = 12
    const x = Math.max(pad, Math.min(window.innerWidth - size - pad, st.origX + dx))
    const y = Math.max(pad, Math.min(window.innerHeight - size - pad, st.origY + dy))
    st.lastPos = { x, y }
    setLauncherPos({ x, y })
  }

  const handleLauncherPointerUp = (e) => {
    const st = dragStateRef.current
    if (!st.active) return
    st.active = false
    e.currentTarget.releasePointerCapture?.(e.pointerId)
    if (st.moved && st.lastPos) {
      try { localStorage.setItem('smartomni_ai_chat_pos', JSON.stringify(st.lastPos)) } catch { /* ignore */ }
    } else if (!st.moved) {
      openChat()
    }
  }

  const products = useMemo(() => snapshot?.products || [], [snapshot])
  const priority = products[0] || null
  const nextUpcomingEvent = calendarEvents[0] || snapshot?.upcomingEvents?.[0] || null

  const chatPromptGroups = useMemo(() => {
    const nextEventName = nextUpcomingEvent?.name || 'đợt sale sắp tới'
    const topSku = priority ? `${priority.skuCode} (${priority.name})` : 'các SKU chủ lực'
    return [
      {
        title: 'Quyết định chạy Sale',
        icon: CalendarDays,
        prompts: [
          `Đợt "${nextEventName}" shop có nên tham gia chạy sale không? Nên đẩy SKU nào và giảm tối đa bao nhiêu % trên từng sàn Shopee & TikTok?`,
          `Nếu mình giảm ${marginDiscount}% toàn shop trong 3 ngày tới, những SKU nào có nguy cơ lỗ hoặc cạn kho giữa chừng?`,
        ],
      },
      {
        title: 'Tồn kho & Nhập hàng',
        icon: Boxes,
        prompts: [
          'Hôm nay cần ưu tiên nhập những SKU nào trước để không bị đứt hàng trên cả Shopee và TikTok?',
          `Có SKU nào đang tồn kho cao nhưng bán chậm cần xả hàng hoặc ghép combo trong đợt "${nextEventName}" không?`,
        ],
      },
      {
        title: 'Lợi nhuận & Phí sàn',
        icon: ShieldCheck,
        prompts: [
          'Phí sàn Shopee hay TikTok đang ăn vào biên lợi nhuận của shop nhiều hơn? Thực nhận 7 ngày qua thế nào?',
          `Phân tích biên lợi nhuận và tốc độ bán 2 sàn của ${topSku}; voucher đang chạy trên sàn có hiệu quả không?`,
        ],
      },
      {
        title: 'Sức khỏe Shop & Đánh giá',
        icon: AlertTriangle,
        prompts: [
          'Sức khỏe gian hàng hiện có cảnh báo SLA hay đơn sắp trễ hạn nào cần xử lý gấp không?',
          'Khách hay hủy đơn, trả hàng và đánh giá thấp gần đây vì lý do gì? Cần khắc phục gì trước ngày sale?',
        ],
      },
    ]
  }, [nextUpcomingEvent, priority, marginDiscount])
  const warningProducts = useMemo(() => products.filter(p => p.suggestedReorderQty > 0), [products])
  const urgentProducts = useMemo(() => products.filter(p => p.daysPastLeadTime != null && p.daysPastLeadTime < 0), [products])
  const drawerSku = useMemo(() => products.find(p => p.skuId === drawerSkuId) || null, [products, drawerSkuId])

  const filteredInventoryProducts = useMemo(() => {
    const q = inventorySearch.trim().toLocaleLowerCase('vi')
    return products.filter(p => {
      if (inventoryFilter === 'URGENT' && !(p.daysPastLeadTime != null && p.daysPastLeadTime < 0)) return false
      if (inventoryFilter === 'WARNING' && !(p.suggestedReorderQty > 0)) return false
      if (inventoryFilter === 'OK' && p.suggestedReorderQty > 0) return false
      if (!q) return true
      return p.skuCode.toLocaleLowerCase('vi').includes(q) || p.name.toLocaleLowerCase('vi').includes(q)
    })
  }, [products, inventorySearch, inventoryFilter])

  const filteredMarginItems = useMemo(() => {
    const items = marginResult?.items || []
    const q = marginSearch.trim().toLocaleLowerCase('vi')
    return items.filter(item => {
      if (marginStatusFilter !== 'ALL' && item.status !== marginStatusFilter) return false
      if (!q) return true
      return item.skuCode.toLocaleLowerCase('vi').includes(q) || item.name.toLocaleLowerCase('vi').includes(q)
    })
  }, [marginResult, marginSearch, marginStatusFilter])

  const paginatedInventoryProducts = useMemo(() => {
    const totalPages = Math.max(1, Math.ceil(filteredInventoryProducts.length / inventoryPageSize))
    const safePage = Math.min(inventoryPage, totalPages)
    const start = (safePage - 1) * inventoryPageSize
    return filteredInventoryProducts.slice(start, start + inventoryPageSize)
  }, [filteredInventoryProducts, inventoryPage, inventoryPageSize])

  const paginatedMarginItems = useMemo(() => {
    const totalPages = Math.max(1, Math.ceil(filteredMarginItems.length / marginPageSize))
    const safePage = Math.min(marginPage, totalPages)
    const start = (safePage - 1) * marginPageSize
    return filteredMarginItems.slice(start, start + marginPageSize)
  }, [filteredMarginItems, marginPage, marginPageSize])

  const whatIfItems = useMemo(() => whatIfResult?.items || [], [whatIfResult])
  const paginatedWhatIfItems = useMemo(() => {
    const totalPages = Math.max(1, Math.ceil(whatIfItems.length / whatIfPageSize))
    const safePage = Math.min(whatIfPage, totalPages)
    const start = (safePage - 1) * whatIfPageSize
    return whatIfItems.slice(start, start + whatIfPageSize)
  }, [whatIfItems, whatIfPage, whatIfPageSize])

  const switchTab = useCallback((nextTab) => {
    setActiveTab(nextTab)
    setSearchParams(prev => {
      const next = new URLSearchParams(prev)
      next.set('tab', nextTab)
      return next
    }, { replace: true })
  }, [setSearchParams])

  useEffect(() => {
    if (chatOpen && (chatMessages.length || sendingChat)) chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [chatMessages, chatOpen, sendingChat])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function loadInitialData() {
      try {
        const now = new Date()
        const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1)
        const [latest, configs, calThis, calNext] = await Promise.all([
          insightsApi.advisor.latestSnapshot(signal),
          insightsApi.advisor.planningConfigs(signal),
          insightsApi.calendar.month(now.getFullYear(), now.getMonth() + 1, signal).catch(() => null),
          insightsApi.calendar.month(nextMonth.getFullYear(), nextMonth.getMonth() + 1, signal).catch(() => null),
        ])
        if (signal.aborted) return
        setProRequired(false)
        setPlanningConfigs(configs)
        if (latest) {
          setSnapshot(latest)
          setPeriod(String(latest.periodDays || 7))
          setIncludeCalendarUplift(Boolean(latest.includeCalendarUplift))
        } else {
          setSnapshot(null)
        }
        const seenKeys = new Set()
        const upcomingCal = [...(calThis?.events || []), ...(calNext?.events || [])]
          .filter(ev => !ev.isPast && ev.source !== 'marketplace_live' && !seenKeys.has(ev.eventKey) && seenKeys.add(ev.eventKey))
          .sort((a, b) => a.startDate.localeCompare(b.startDate))
        setCalendarEvents(upcomingCal)
      } catch (error) {
        if (signal.aborted || isCanceled(error)) return
        if (isProGateError(error)) {
          setProRequired(true)
        } else {
          setLoadError(error?.message || 'Không thể tải dữ liệu OmniKat.')
        }
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    }
    void loadInitialData()
    return () => controller.abort()
  }, [])

  const fetchMarginCheck = useCallback(async (opts = {}) => {
    setMarginLoading(true)
    setMarginError('')
    try {
      const discount = opts.discountPercent ?? marginDiscount
      const platform = opts.platform ?? marginPlatform
      const customFee = opts.customFeeRatePct !== undefined ? opts.customFeeRatePct : marginCustomFee
      const res = await insightsApi.advisor.marginCheck({
        skuId: null,
        discountPercent: Number(discount || 0),
        platform,
        customFeeRatePct: customFee !== '' && customFee != null ? Number(customFee) : null,
      })
      setMarginResult(res)
      if (res?.items) {
        setCostDrafts(prev => {
          const next = { ...prev }
          res.items.forEach(item => {
            if (!(item.skuId in next)) {
              next[item.skuId] = item.costPrice != null ? String(Math.round(Number(item.costPrice))) : ''
            }
          })
          return next
        })
      }
    } catch (error) {
      if (!isCanceled(error)) {
        setMarginError(error?.message || 'Không thể kiểm tra biên lợi nhuận.')
      }
    } finally {
      setMarginLoading(false)
    }
  }, [marginDiscount, marginPlatform, marginCustomFee])

  // Auto-load & debounce Margin Estimator when Tab 2 is active (or once on mount for KPI card)
  useEffect(() => {
    if (proRequired || loading) return
    const timer = setTimeout(() => {
      fetchMarginCheck()
    }, activeTab === 'margin' ? 220 : 0)
    return () => clearTimeout(timer)
  }, [activeTab, marginDiscount, marginPlatform, marginCustomFee, proRequired, loading, fetchMarginCheck])

  const snapshotPeriodDays = snapshot?.periodDays
  const executeWhatIf = useCallback(async (overrides = {}) => {
    setWhatIfLoading(true)
    setWhatIfError('')
    try {
      const res = await insightsApi.advisor.whatIf({
        skuId: (overrides.skuId ?? whatIfSkuId) ? Number(overrides.skuId ?? whatIfSkuId) : null,
        periodDays: Number(snapshotPeriodDays || period || 7),
        upliftPct: Number((overrides.upliftPct ?? whatIfUplift) || 0),
        campaignDays: Number((overrides.campaignDays ?? whatIfDays) || 1),
        discountPercent: Number((overrides.discountPercent ?? whatIfDiscount) || 0),
        platform: overrides.platform ?? whatIfPlatform,
      })
      setWhatIfResult(res)
      setWhatIfPage(1)
    } catch (error) {
      setWhatIfError(error?.message || 'Không thể chạy giả lập kịch bản sale.')
    } finally {
      setWhatIfLoading(false)
    }
  }, [whatIfSkuId, snapshotPeriodDays, period, whatIfUplift, whatIfDays, whatIfDiscount, whatIfPlatform])

  const applyCalendarEventToSimulator = useCallback((eventKey, autoRun = false) => {
    setSelectedEventKey(eventKey)
    if (!eventKey) return
    const ev = calendarEvents.find(e => e.eventKey === eventKey)
    if (!ev) return
    const uplift = ev.effectiveUpliftPct ?? ev.expectedUpliftPct ?? ev.prediction?.predictedUpliftPct ?? 50
    const days = daysInclusive(ev.startDate, ev.endDate)
    const plat = ev.platform || 'BOTH'
    const disc = ev.discountPercent != null ? String(ev.discountPercent) : whatIfDiscount
    setWhatIfUplift(String(Math.round(Number(uplift))))
    setWhatIfDays(String(days))
    setWhatIfPlatform(plat)
    setWhatIfDiscount(disc)
    if (autoRun) {
      executeWhatIf({ upliftPct: Math.round(Number(uplift)), campaignDays: days, platform: plat, discountPercent: Number(disc || 0) })
    }
  }, [calendarEvents, whatIfDiscount, executeWhatIf])

  // Apply deep-linked ?eventKey=... from Sales Calendar once events load
  useEffect(() => {
    const paramEventKey = searchParams.get('eventKey')
    if (paramEventKey && calendarEvents.length > 0 && !autoAppliedEventRef.current && !proRequired) {
      autoAppliedEventRef.current = true
      setActiveTab('simulator')
      applyCalendarEventToSimulator(paramEventKey, true)
    }
  }, [searchParams, calendarEvents, proRequired, applyCalendarEventToSimulator])

  async function generateSnapshot() {
    setGenerating(true)
    setHistoryError(null)
    setLoadError('')
    try {
      const result = await insightsApi.advisor.generateSnapshot({
        periodDays: Number(period),
        includeCalendarUplift,
      })
      if (result?.insufficientHistory) {
        setHistoryError({
          periodDays: result.periodDays,
          availableHistoryDays: result.availableHistoryDays,
          code: result.historyErrorCode || 'INSUFFICIENT_SALES_HISTORY',
        })
      } else if (result) {
        setSnapshot(result)
        if (result.id !== snapshot?.id) setInventoryPage(1)
      }
    } catch (error) {
      if (isProGateError(error)) {
        setProRequired(true)
      } else {
        setLoadError(error?.message || 'Không thể tạo bản phân tích tồn kho.')
      }
    } finally {
      setGenerating(false)
    }
  }

  async function saveInlineCostPrice(skuId) {
    const raw = (costDrafts[skuId] ?? '').trim()
    const parsed = raw === '' ? null : Number(raw)
    if (parsed !== null && (Number.isNaN(parsed) || parsed < 0)) {
      setMarginError('Giá vốn phải là số không âm (hoặc để trống để xóa).')
      return
    }
    const existingItem = marginResult?.items?.find(i => i.skuId === skuId)
    const prevVal = existingItem?.costPrice != null ? Math.round(Number(existingItem.costPrice)) : null
    if (parsed === prevVal) return

    setSavingCostSkuId(skuId)
    setMarginError('')
    try {
      await productApi.updateSkuCostPrice(skuId, parsed)
      setSavedCostSkuId(skuId)
      setTimeout(() => setSavedCostSkuId(curr => (curr === skuId ? null : curr)), 1800)
      await fetchMarginCheck()
    } catch (error) {
      setMarginError(error?.message || 'Không thể lưu giá vốn SKU.')
    } finally {
      setSavingCostSkuId(null)
    }
  }

  function hydrateConfigForm(target, configsData) {
    const data = configsData || planningConfigs
    if (target === 'default') {
      const def = data?.tenantDefault
      setConfigForm({
        leadTimeDays: String(def?.leadTimeDays ?? 7),
        safetyStockDays: String(def?.safetyStockDays ?? 3),
        safetyStockUnits: def?.safetyStockUnits != null ? String(def.safetyStockUnits) : '',
        moq: String(def?.moq ?? 1),
        costPrice: '',
      })
    } else {
      const skuId = Number(target)
      const override = data?.skuOverrides?.find(c => c.skuId === skuId)
      const skuRow = products.find(p => p.skuId === skuId)
      const fallback = override || skuRow || data?.tenantDefault
      const resolvedCost = skuRow?.costPrice ?? override?.costPrice ?? null
      setConfigForm({
        leadTimeDays: String(fallback?.leadTimeDays ?? 7),
        safetyStockDays: String(fallback?.safetyStockDays ?? 3),
        safetyStockUnits: fallback?.safetyStockUnits != null ? String(fallback.safetyStockUnits) : '',
        moq: String(fallback?.moq ?? 1),
        costPrice: resolvedCost != null ? String(Math.round(Number(resolvedCost))) : '',
      })
    }
  }

  function openPlanningModal(target = 'default') {
    planningFocusRef.current = document.activeElement
    setConfigTarget(String(target))
    setConfigMessage('')
    setConfigError('')
    hydrateConfigForm(String(target), planningConfigs)
    setPlanningModalOpen(true)
  }

  async function savePlanningConfig(event) {
    event.preventDefault()
    setSavingConfig(true)
    setConfigMessage('')
    setConfigError('')
    try {
      const payload = {
        leadTimeDays: Number(configForm.leadTimeDays),
        safetyStockDays: Number(configForm.safetyStockDays),
        safetyStockUnits: configForm.safetyStockUnits.trim() === '' ? null : Number(configForm.safetyStockUnits),
        moq: Number(configForm.moq),
        costPrice: configTarget === 'default'
          ? null
          : (configForm.costPrice.trim() === '' ? null : Number(configForm.costPrice)),
      }
      if (configTarget === 'default') {
        await insightsApi.advisor.updateDefaultPlanningConfig(payload)
      } else {
        await insightsApi.advisor.updateSkuPlanningConfig(Number(configTarget), payload)
        setCostDrafts(prev => ({
          ...prev,
          [Number(configTarget)]: payload.costPrice != null ? String(Math.round(payload.costPrice)) : '',
        }))
        fetchMarginCheck()
      }
      const refreshed = await insightsApi.advisor.planningConfigs()
      setPlanningConfigs(refreshed)
      setConfigMessage('Đã lưu tham số. Nhấn “Tạo phân tích mới” để áp dụng vào đề xuất tồn kho.')
    } catch (error) {
      setConfigError(error?.message || 'Không thể lưu tham số nhập hàng.')
    } finally {
      setSavingConfig(false)
    }
  }

  async function loadConversationMessages(id) {
    setActiveConversationId(id)
    setChatError('')
    setLoadingMessages(true)
    try {
      const detail = await insightsApi.advisor.getConversation(id)
      setChatMessages(detail?.messages || [])
    } catch (error) {
      setChatError(error?.message || 'Không thể tải lịch sử tin nhắn.')
    } finally {
      setLoadingMessages(false)
    }
  }

  async function openChat(prefillPrompt = null) {
    setChatOpen(true)
    setChatError('')
    setLoadingConversations(true)
    try {
      const list = await insightsApi.advisor.listConversations()
      const items = Array.isArray(list) ? list : []
      setConversations(items)
      if (prefillPrompt) {
        setActiveConversationId(null)
        setChatMessages([])
        setChatDraft(prefillPrompt)
      } else if (items.length > 0) {
        const targetId = items.some(c => c.id === activeConversationId) ? activeConversationId : items[0].id
        await loadConversationMessages(targetId)
      } else {
        setActiveConversationId(null)
        setChatMessages([])
      }
    } catch (error) {
      if (isProGateError(error)) {
        setProRequired(true)
        setChatOpen(false)
      } else {
        setChatError(error?.message || 'Không thể tải danh sách cuộc trò chuyện.')
      }
    } finally {
      setLoadingConversations(false)
    }
  }

  // Deep-link ?askAi=... from Sales Calendar opens Chat with a fresh tailored prompt
  useEffect(() => {
    const askAiParam = searchParams.get('askAi')
    if (askAiParam && !loading && !proRequired && !autoOpenedAskAiRef.current) {
      autoOpenedAskAiRef.current = true
      openChat(askAiParam)
      setSearchParams(prev => {
        const next = new URLSearchParams(prev)
        next.delete('askAi')
        return next
      }, { replace: true })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, loading, proRequired])

  async function startNewChat() {
    setChatError('')
    try {
      const created = await insightsApi.advisor.createConversation()
      if (created) {
        setConversations(prev => [created, ...prev])
        setActiveConversationId(created.id)
        setChatMessages([])
        setChatDraft('')
      }
    } catch (error) {
      setChatError(error?.message || 'Không thể tạo cuộc trò chuyện mới.')
    }
  }

  async function removeConversation(event, id) {
    event.stopPropagation()
    setChatError('')
    try {
      await insightsApi.advisor.deleteConversation(id)
      const remaining = conversations.filter(c => c.id !== id)
      setConversations(remaining)
      if (activeConversationId === id) {
        if (remaining.length > 0) {
          await loadConversationMessages(remaining[0].id)
        } else {
          setActiveConversationId(null)
          setChatMessages([])
        }
      }
    } catch (error) {
      setChatError(error?.message || 'Không thể xóa cuộc trò chuyện.')
    }
  }

  async function sendChatMessage(event) {
    event.preventDefault()
    const text = chatDraft.trim()
    if (!text || sendingChat) return
    setSendingChat(true)
    setChatError('')
    try {
      let targetId = activeConversationId
      if (!targetId) {
        const created = await insightsApi.advisor.createConversation()
        targetId = created.id
        setConversations(prev => [created, ...prev])
        setActiveConversationId(targetId)
      }
      const res = await insightsApi.advisor.sendMessage(targetId, text)
      if (res?.userMessage && res?.assistantMessage) {
        setChatMessages(prev => [...prev, res.userMessage, res.assistantMessage])
      }
      if (res?.conversation) {
        setConversations(prev => [res.conversation, ...prev.filter(c => c.id !== res.conversation.id)])
      }
      setChatDraft('')
    } catch (error) {
      if (error?.status === 503 || error?.code === 'AI_LLM_NOT_CONFIGURED') {
        setChatError('OmniKat hiện chưa sẵn sàng trên máy chủ. Vui lòng thử lại sau.')
      } else if (error?.status === 429 || error?.code === 'AI_LLM_RATE_LIMITED') {
        setChatError('OmniKat đang tạm thời quá tải. Vui lòng chờ ít phút rồi gửi lại.')
      } else {
        setChatError(error?.message || 'Không thể gửi tin nhắn tới OmniKat.')
      }
    } finally {
      setSendingChat(false)
    }
  }

  if (proRequired) {
    return (
      <div className={`${styles.page} ${styles.advPage}`}>
        <div className={styles.advHeader}>
          <div>
            <h1>{t('portal.nav.items.aiInsights')}</h1>
          </div>
        </div>
        <WorkspaceState kind="upgrade" label={t('insights.advisor.proGateAria')} title={t('insights.advisor.proGateTitle')} description={t('insights.advisor.proGateDesc')}>
          <Button asChild><Link to="/merchant/billing">{t('insights.advisor.proGateCta')} <ArrowUpRight size={16} aria-hidden="true" /></Link></Button>
        </WorkspaceState>
      </div>
    )
  }

  const marginRiskTotal = (marginResult?.lossRiskCount || 0) + (marginResult?.lowMarginCount || 0)
  const selectedCalEvent = calendarEvents.find(e => e.eventKey === selectedEventKey) || null

  return (
    <div className={`${styles.page} ${styles.advPage}`}>
      <header className={styles.advHeader}>
        <div>
          <h1>{t('portal.nav.items.aiInsights')}</h1>
        </div>
      </header>

      <div className={styles.advToolbar}>
        <WorkspaceFilter label={t('insights.advisor.salesPeriodAria')} value={period}
          onChange={value => { setPeriod(value); setHistoryError(null) }}
          options={[7, 30, 60, 90, 180, 365, 730, 1095].map(days => ({ value: String(days), label: pick(`${number(days)} ngày gần nhất`, `Last ${days.toLocaleString('en-US')} days`) }))} />

        <label className={styles.advisorUpliftToggle}>
          <input
            type="checkbox"
            checked={includeCalendarUplift}
            onChange={e => setIncludeCalendarUplift(e.target.checked)}
          />
          <span>{t('insights.advisor.includeCalendarUplift')}</span>
        </label>

        <button type="button" className={styles.advisorGenerateButton} disabled={generating || loading} onClick={generateSnapshot}>
          <RefreshCw size={15} className={generating ? styles.advisorSpin : ''} />
          {generating ? t('insights.advisor.analyzing') : snapshot ? t('insights.advisor.generateNew') : t('insights.advisor.generate')}
        </button>

        <button type="button" className={styles.advisorSecondaryBtn} ref={planningLauncherRef} onClick={() => openPlanningModal('default')}>
          <Settings2 size={15} /> {t('insights.advisor.planningParams')}
        </button>

        {snapshot ? (
          <span className={styles.advUpdated}>
            <Clock3 size={14} /> {t('insights.advisor.updatedAt', { time: new Date(snapshot.generatedAt).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) })}
          </span>
        ) : (
          <span className={styles.advUpdated}>{loading ? t('insights.common.loadingDots') : t('insights.advisor.noSnapshotYet')}</span>
        )}
      </div>

      {loadError && <div className={styles.advisorHistoryError} role="alert"><AlertTriangle size={19} /><div><strong>{pick('Không thể tải dữ liệu OmniKat', 'Could not load OmniKat data')}</strong><p>{loadError}</p></div></div>}

      {historyError && (
        <div className={styles.advisorHistoryError} role="alert">
          <AlertTriangle size={19} />
          <div>
            <strong>{pick(`Không đủ dữ liệu đơn hàng cho kỳ ${number(historyError.periodDays)} ngày`, `Insufficient order history for ${number(historyError.periodDays)} days`)}</strong>
            <p>{pick(`Gian hàng hiện có ${number(historyError.availableHistoryDays)} ngày lịch sử đơn hàng hợp lệ. Hãy chọn kỳ ngắn hơn hoặc đồng bộ thêm đơn hàng.`, `Store currently has ${number(historyError.availableHistoryDays)} days of valid order history. Choose a shorter period or sync more orders.`)}</p>
            <code>{historyError.code}</code>
          </div>
        </div>
      )}

      {/* Compact KPI Strip */}
      {snapshot && (
        <section className={styles.advKpiGrid} aria-label={t('insights.advisor.kpiStripAria')}>
          <article className={`${styles.advKpiCard} ${urgentProducts.length > 0 ? styles.advKpiWarn : ''}`}>
            <span><AlertTriangle size={14} /> {t('insights.advisor.kpiUrgentSkus')}</span>
            <strong className={styles.advisorMetric} data-tone={urgentProducts.length > 0 ? 'error' : warningProducts.length > 0 ? 'warning' : 'success'}>{number(urgentProducts.length)} <small style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>{t('insights.advisor.kpiWarningsSuffix', { count: number(warningProducts.length) })}</small></strong>
            <small>{urgentProducts.length > 0 ? t('insights.advisor.kpiUrgentHint') : t('insights.advisor.kpiSafeHint')}</small>
          </article>
          <article className={styles.advKpiCard}>
            <span><Boxes size={14} /> {t('insights.advisor.kpiReorderTitle')}</span>
            <strong className={styles.advisorMetric} data-tone="today">{number(snapshot.summary?.totalSuggestedReorderUnits || 0)} <small style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>{pick('sp', 'units')}</small></strong>
            <small>{snapshot.summary?.estimatedReorderCost > 0 ? t('insights.advisor.kpiReorderCost', { amount: currency(snapshot.summary.estimatedReorderCost) }) : t('insights.advisor.kpiReorderMissingCost')}</small>
          </article>
          <article className={styles.advKpiCard}>
            <span><CalendarDays size={14} /> {t('insights.advisor.kpiUpcomingEvents')}</span>
            <strong className={styles.advisorMetric} data-tone="processing">{number(snapshot.upcomingEvents?.length || calendarEvents.length)}</strong>
            <small>
              {calendarEvents[0]
                ? t('insights.advisor.kpiNearestEvent', { name: calendarEvents[0].name, pct: decimal(calendarEvents[0].effectiveUpliftPct ?? calendarEvents[0].prediction?.predictedUpliftPct) })
                : t('insights.advisor.kpiNoUpcomingEvent')}
            </small>
          </article>
          <article className={`${styles.advKpiCard} ${(marginResult?.lossRiskCount || 0) > 0 ? styles.advKpiWarn : ''}`}>
            <span><ShieldCheck size={14} /> {t('insights.advisor.kpiMarginTitle', { discount: marginDiscount })}</span>
            <strong className={styles.advisorMetric} data-tone={!marginResult ? undefined : marginResult.lossRiskCount > 0 ? 'error' : marginResult.lowMarginCount > 0 ? 'warning' : 'success'}>
              {marginResult ? t('insights.advisor.kpiMarginSummary', { loss: number(marginResult.lossRiskCount), low: number(marginResult.lowMarginCount) }) : '—'}
            </strong>
            <small>
              {marginResult
                ? t('insights.advisor.kpiFeeSummary', { shopee: decimal(marginResult.shopeeFeeRatePct), tiktok: decimal(marginResult.tiktokFeeRatePct) })
                : t('insights.advisor.kpiCheckingFees')}
            </small>
          </article>
        </section>
      )}

      {/* 3-Tab Navigation */}
      <nav className={styles.advTabs} role="tablist" aria-label={t('insights.advisor.tabsAria')}>
        <button
          type="button"
          role="tab"
          data-liquid-glass-tab=""
          data-gradient-rim={activeTab === 'inventory' ? '' : undefined}
          aria-selected={activeTab === 'inventory'}
          className={`${styles.advTab} ${activeTab === 'inventory' ? styles.advTabActive : ''}`}
          onClick={() => switchTab('inventory')}
        >
          <Boxes size={16} /> {t('insights.advisor.tabInventory')}
          {warningProducts.length > 0 && (
            <span className={`${styles.advTabBadge} ${urgentProducts.length > 0 ? styles.advTabBadgeDanger : ''}`}>
              {warningProducts.length}
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          data-liquid-glass-tab=""
          data-gradient-rim={activeTab === 'margin' ? '' : undefined}
          aria-selected={activeTab === 'margin'}
          className={`${styles.advTab} ${activeTab === 'margin' ? styles.advTabActive : ''}`}
          onClick={() => switchTab('margin')}
        >
          <ShieldCheck size={16} /> {t('insights.advisor.tabMargin')}
          {marginRiskTotal > 0 && (
            <span className={`${styles.advTabBadge} ${(marginResult?.lossRiskCount || 0) > 0 ? styles.advTabBadgeDanger : ''}`}>
              {marginRiskTotal}
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          data-liquid-glass-tab=""
          data-gradient-rim={activeTab === 'simulator' ? '' : undefined}
          aria-selected={activeTab === 'simulator'}
          className={`${styles.advTab} ${activeTab === 'simulator' ? styles.advTabActive : ''}`}
          onClick={() => switchTab('simulator')}
        >
          <SlidersHorizontal size={16} /> {t('insights.advisor.tabSimulator')}
        </button>
      </nav>
      <div className={styles.advMobileTabs}>
        <WorkspaceFilter label={t('insights.advisor.tabsAria')} value={activeTab} onChange={switchTab} options={[
          { value: 'inventory', label: t('insights.advisor.tabInventory') },
          { value: 'margin', label: t('insights.advisor.tabMargin') },
          { value: 'simulator', label: t('insights.advisor.tabSimulator') },
        ]} />
      </div>

      {loading && <LoadingState title={t('insights.common.loadingDots')} />}

      {/* ==================== TAB 1: INVENTORY & REORDER ==================== */}
      {activeTab === 'inventory' && (
        !loading && !snapshot ? (
          <section className={styles.advisorSnapshotEmpty}>
            <span><Sparkles size={22} /></span>
            <h3>Chưa có báo cáo tồn kho</h3>
            <p>Chọn kỳ dữ liệu phía trên rồi tạo phân tích. Báo cáo sẽ được lưu vào cơ sở dữ liệu SmartOmni để bạn xem lại khi quay lại trang.</p>
            <button type="button" disabled={generating} onClick={generateSnapshot}><Sparkles size={15} /> Tạo phân tích đầu tiên</button>
          </section>
        ) : snapshot ? (
          <div className={styles.advisorInventoryBody}>
            {(Number(period) !== snapshot.periodDays || includeCalendarUplift !== snapshot.includeCalendarUplift) && (
              <div className={styles.advisorSnapshotNotice}>
                <Clock3 size={15} />
                <span>Đang xem bản đã lưu cho {snapshot.periodDays} ngày ({snapshot.includeCalendarUplift ? 'có tính Lịch sale' : 'không tính Lịch sale'}). Nhấn “Tạo phân tích mới” để cập nhật theo bộ lọc hiện tại.</span>
              </div>
            )}

            {snapshot.partialHistory && (
              <div className={styles.advisorSnapshotNotice}>
                <Clock3 size={15} />
                <span>Gian hàng có {snapshot.effectiveDays} ngày lịch sử đơn hàng, nên tốc độ bán được tính trên thực tế {snapshot.effectiveDays} ngày.</span>
              </div>
            )}

            {snapshot.upcomingEvents?.length > 0 && (
              <div className={styles.advisorCampaignBanner}>
                <div>
                  <CalendarDays size={16} />
                  <span>
                    <strong>{snapshot.upcomingEvents.length} sự kiện Lịch sale ảnh hưởng chu kỳ nhập hàng:</strong>{' '}
                    {snapshot.upcomingEvents.slice(0, 3).map(ev => `${ev.name} (+${decimal(ev.upliftPct)}%)`).join(', ')}
                    {snapshot.upcomingEvents.length > 3 ? ` và ${snapshot.upcomingEvents.length - 3} sự kiện khác` : ''}.
                  </span>
                </div>
                <Link to="/merchant/insights/sales-calendar">Mở Lịch sale &amp; sự kiện <ArrowUpRight size={14} /></Link>
              </div>
            )}

            {snapshot.summary?.unmappedUnits > 0 && (
              <div className={styles.advisorUnmappedNotice} role="status">
                <AlertTriangle size={16} />
                <span>
                  <strong>{number(snapshot.summary.unmappedUnits)} sản phẩm chưa khớp SKU</strong> · {number(snapshot.summary.unmappedOrderLines)} dòng đơn trong kỳ.
                </span>
              </div>
            )}

            {priority && (
              <section className={`${styles.advisorPriority} ${styles.advisorPriorityCompact}`}>
                <div className={styles.advisorPriorityMain}>
                  <div className={styles.advisorPriorityTop}>
                    <span className={`${styles.advisorPriorityLabel} ${priority.suggestedReorderQty > 0 ? '' : styles.advisorPriorityBestSeller}`}>
                      {priority.suggestedReorderQty > 0 ? (
                        <><AlertTriangle size={15} /> Ưu tiên nhập hàng</>
                      ) : (
                        <><TrendingUp size={15} /> Bán chạy nhất</>
                      )}
                    </span>
                    <span className={priority.suggestedReorderQty > 0 ? styles.advisorRisk : styles.advisorRiskOk}>
                      <i /> {priority.suggestedReorderQty > 0 ? 'Cần xem xét nhập' : 'Tồn kho ổn định'}
                    </span>
                  </div>
                  <h3>{priority.name}</h3>
                  <div className={styles.advisorEvidence}>
                    <span>{priority.skuCode}</span>
                    <span>Tồn {number(priority.available)} sp</span>
                    {priority.coverDays != null && <span>Đủ ~{decimal(priority.coverDays)} ngày</span>}
                  </div>
                </div>
                <div className={styles.advisorPriorityStat}>
                  <span>Đề xuất nhập</span>
                  <strong className={styles.advisorMetric} data-tone={priority.suggestedReorderQty > 0 ? 'today' : 'success'}>{number(priority.suggestedReorderQty)} <small>sp</small></strong>
                  <button type="button" style={{ fontSize: 12.5 }} onClick={() => setDrawerSkuId(priority.skuId)}>
                    Xem chi tiết <ArrowUpRight size={14} />
                  </button>
                </div>
              </section>
            )}

            <section className={styles.advCard}>
              <div className={styles.advCardHead}>
                <div>
                  <h3>Tồn kho &amp; nhập hàng <span className={styles.advisorInventoryCount}>({number(filteredInventoryProducts.length)} SKU)</span></h3>
                  <details className={styles.advisorInventoryGuide}>
                    <summary>{pick('Hướng dẫn', 'Guide')}</summary>
                    <p>Tồn khả dụng = tồn kho trừ giữ chỗ, dùng chung cho Shopee và TikTok Shop. Chọn một SKU để xem tốc độ bán từng sàn, tác động Lịch sale, công thức và tham số nhập hàng.</p>
                  </details>
                </div>
                <div className={styles.advisorMarketplaceMarks}>
                  <MarketplaceLogo marketplace="shopee" size={19} decorative />
                  <MarketplaceLogo marketplace="tiktok" size={19} decorative />
                </div>
              </div>

              <div className={styles.advFilterBar}>
                <div className={styles.advSearchBox}>
                  <Search size={15} />
                  <input
                    aria-label="Tìm SKU hoặc tên sản phẩm"
                    placeholder="Tìm theo mã SKU hoặc tên sản phẩm..."
                    value={inventorySearch}
                    onChange={e => { setInventorySearch(e.target.value); setInventoryPage(1) }}
                  />
                </div>
                <div className={styles.advPills}>
                  {[
                    ['ALL', `Tất cả (${products.length})`],
                    ['URGENT', `Gấp (${urgentProducts.length})`],
                    ['WARNING', `Cần nhập (${warningProducts.length})`],
                    ['OK', `Ổn định (${products.length - warningProducts.length})`],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={`${styles.advPill} ${inventoryFilter === key ? styles.advPillActive : ''}`}
                      onClick={() => { setInventoryFilter(key); setInventoryPage(1) }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.advTableWrap}>
                <table className={styles.advTable}>
                  <thead>
                    <tr>
                      <th>SKU &amp; Sản phẩm</th>
                      <th className={styles.advNum}>Tồn khả dụng</th>
                      <th className={styles.advNum}>Bán / ngày</th>
                      <th className={styles.advNum}>Còn đủ</th>
                      <th className={styles.advNum}>Điểm đặt lại</th>
                      <th className={styles.advNum}>Đề xuất nhập</th>
                      <th>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedInventoryProducts.map(product => {
                      const isUrgent = product.daysPastLeadTime != null && product.daysPastLeadTime < 0
                      const needsReorder = product.suggestedReorderQty > 0
                      return (
                        <tr
                          key={product.skuId}
                          className={styles.advTableRowClickable}
                          onClick={() => setDrawerSkuId(product.skuId)}
                        >
                          <td>
                            <div className={styles.advSkuCell}>
                              <strong>{product.name}</strong>
                              <span>
                                {product.skuCode} · Đã bán {number(product.unitsSold)} sp (SP {number(product.shopeeUnits)} · TT {number(product.tiktokUnits)})
                                {product.appliedEventNames?.length ? ` · +${decimal((product.eventMultiplier - 1) * 100)}% sale` : ''}
                              </span>
                            </div>
                          </td>
                          <td className={styles.advNum}><strong>{number(product.available)}</strong> sp</td>
                          <td className={styles.advNum}>{decimal(product.effectiveVelocity)} sp</td>
                          <td className={styles.advNum} style={{ color: isUrgent ? '#b91c1c' : undefined, fontWeight: isUrgent ? 700 : 500 }}>
                            {product.coverDays != null ? `${decimal(product.coverDays)} ngày` : '—'}
                          </td>
                          <td className={styles.advNum}>{number(product.reorderPoint)} sp</td>
                          <td className={styles.advNum}>
                            <strong>{needsReorder ? `${number(product.suggestedReorderQty)} sp` : '—'}</strong>
                          </td>
                          <td>
                            {isUrgent ? (
                              <StatusBadge tone="error">Gấp · thiếu {decimal(Math.abs(product.daysPastLeadTime))} ngày</StatusBadge>
                            ) : needsReorder ? (
                              <StatusBadge tone="warning">Cần nhập</StatusBadge>
                            ) : (
                              <StatusBadge tone="success">Ổn định</StatusBadge>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                    {!filteredInventoryProducts.length && (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: 28, color: 'var(--color-muted-foreground)' }}>
                          Không tìm thấy SKU nào khớp bộ lọc hiện tại.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <TablePagination
                totalItems={filteredInventoryProducts.length}
                page={inventoryPage}
                pageSize={inventoryPageSize}
                onPageChange={setInventoryPage}
                onPageSizeChange={setInventoryPageSize}
              />
            </section>
          </div>
        ) : null
      )}

      {/* ==================== TAB 2: PER-CHANNEL PROFIT & MARGIN ESTIMATOR ==================== */}
      {activeTab === 'margin' && (
        <section className={`${styles.advCard} ${styles.advMarginCard}`}>
          <div className={styles.advCardHead}>
            <div>
              <h3>Ước tính lợi nhuận</h3>
              <details className={styles.advisorInventoryGuide}>
                <summary>{pick('Hướng dẫn', 'Guide')}</summary>
                <p>Sử dụng giá niêm yết đồng bộ trực tiếp từ Shopee &amp; TikTok Shop, phí sàn thực tế từ lịch sử đối soát và giá vốn (COGS) dùng chung cho mỗi SKU. Bạn có thể gõ trực tiếp giá vốn ngay trên bảng.</p>
              </details>
            </div>
            <div className={styles.advMarginActions}>
              <WorkspaceFilter
                label="Sàn bán hàng"
                value={marginPlatform}
                onChange={value => { setMarginPlatform(value); setMarginPage(1) }}
                options={[
                  { value: 'ALL', label: 'So sánh 2 sàn', icon: <><MarketplaceLogo marketplace="shopee" size={16} decorative /><MarketplaceLogo marketplace="tiktok" size={16} decorative /></> },
                  { value: 'SHOPEE', label: 'Shopee', icon: <MarketplaceLogo marketplace="shopee" size={16} decorative /> },
                  { value: 'TIKTOK_SHOP', label: 'TikTok Shop', icon: <MarketplaceLogo marketplace="tiktok" size={16} decorative /> },
                ]}
              />
              <button
                type="button"
                className={styles.advisorSecondaryBtn}
                onClick={() => openChat(`Mình định chạy giảm giá ${marginDiscount}% (${platformLabel(marginPlatform)}). Dựa trên giá bán từng sàn, phí sàn thực tế và giá vốn hiện tại, những SKU nào nên chạy và mức giảm an toàn tối đa trên Shopee vs TikTok là bao nhiêu?`)}
              >
                <MessageCircle size={14} /> Hỏi OmniKat tư vấn mức giảm
              </button>
            </div>
          </div>

          <div className={styles.advDiscountPanel}>
            <div className={styles.advDiscountRow}>
              <div className={styles.advSliderWrap}>
                <span style={{ fontWeight: 700, color: 'var(--color-foreground)', whiteSpace: 'nowrap' }}>Mức giảm giá dự kiến</span>
                <input
                  aria-label="Mức giảm giá dự kiến (%)"
                  type="range"
                  min={0}
                  max={70}
                  step={1}
                  value={marginDiscount}
                  onChange={e => setMarginDiscount(Number(e.target.value))}
                />
                <span className={styles.advSliderValue}>-{marginDiscount}%</span>
              </div>
              <div className={styles.advPills}>
                {DISCOUNT_PRESETS.map(p => (
                  <button
                    key={p}
                    type="button"
                    className={`${styles.advPill} ${marginDiscount === p ? styles.advPillActive : ''}`}
                    onClick={() => setMarginDiscount(p)}
                  >
                    {p === 0 ? 'Giá gốc' : `-${p}%`}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.advFeeStrip}>
              <span className={styles.advFeeChip}>
                <MarketplaceLogo marketplace="shopee" size={14} decorative />
                Phí Shopee: {marginResult ? `${decimal(marginResult.shopeeFeeRatePct)}%` : '—'}
                {marginResult?.shopeeFeeRateSource === 'FINANCE_SNAPSHOTS' ? ' (thực tế)' : ' (mặc định)'}
              </span>
              <span className={styles.advFeeChip}>
                <MarketplaceLogo marketplace="tiktok" size={14} decorative />
                Phí TikTok: {marginResult ? `${decimal(marginResult.tiktokFeeRatePct)}%` : '—'}
                {marginResult?.tiktokFeeRateSource === 'FINANCE_SNAPSHOTS' ? ' (thực tế)' : ' (mặc định)'}
              </span>
              <label className={styles.advCustomFee}>
                <span>Giả định phí sàn tùy chỉnh (%):</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  placeholder="Tự động"
                  value={marginCustomFee}
                  onChange={e => setMarginCustomFee(e.target.value)}
                  style={{ width: 88, height: 32, padding: '0 8px', border: '1px solid var(--color-input)', borderRadius: 7, fontSize: 12.5 }}
                />
              </label>
            </div>
          </div>

          <div className={styles.advFilterBar}>
            <div className={styles.advSearchBox}>
              <Search size={15} />
              <input
                aria-label="Tìm SKU trong bảng lợi nhuận"
                placeholder="Tìm mã SKU hoặc tên sản phẩm..."
                value={marginSearch}
                onChange={e => { setMarginSearch(e.target.value); setMarginPage(1) }}
              />
            </div>
            <WorkspaceFilter
              label="Đánh giá lợi nhuận"
              value={marginStatusFilter}
              onChange={value => { setMarginStatusFilter(value); setMarginPage(1) }}
              options={[
                { value: 'ALL', label: `Tất cả đánh giá (${marginResult?.items?.length || 0})` },
                { value: 'LOSS_RISK', label: `Nguy cơ lỗ (${marginResult?.lossRiskCount || 0})` },
                { value: 'LOW_MARGIN', label: `Biên mỏng <10% (${marginResult?.lowMarginCount || 0})` },
                { value: 'SAFE', label: `An toàn (${marginResult?.safeCount || 0})` },
                { value: 'MISSING_COST_PRICE', label: `Chưa có giá vốn (${marginResult?.missingCostCount || 0})` },
              ]}
            />
          </div>

          {marginError && <p className={styles.advisorLookupError} role="alert">{marginError}</p>}

          <div className={styles.advTableWrap}>
            <table className={styles.advTable}>
              <thead>
                <tr>
                  <th>SKU &amp; Sản phẩm</th>
                  <th className={styles.advNum}>Giá vốn / sp (gõ để lưu)</th>
                  {(marginPlatform === 'ALL' || marginPlatform === 'SHOPEE') && (
                    <th>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <MarketplaceLogo marketplace="shopee" size={14} decorative /> Shopee
                      </span>
                    </th>
                  )}
                  {(marginPlatform === 'ALL' || marginPlatform === 'TIKTOK_SHOP') && (
                    <th>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <MarketplaceLogo marketplace="tiktok" size={14} decorative /> TikTok Shop
                      </span>
                    </th>
                  )}
                  <th className={styles.advNum}>Giảm tối đa hòa vốn</th>
                  <th>Đánh giá</th>
                </tr>
              </thead>
              <tbody>
                {paginatedMarginItems.map(item => {
                  const meta = marginStatusMeta(item.status)
                  const isUnmappedBoth = item.shopee?.status === 'NOT_LISTED' && item.tiktok?.status === 'NOT_LISTED'
                  return (
                    <tr key={item.skuId}>
                      <td>
                        <div className={styles.advSkuCell}>
                          <strong>{item.name}</strong>
                          <span>
                            {item.skuCode}
                            {isUnmappedBoth ? ` · Giá tham khảo nội bộ: ${currency(item.basePrice)}` : ''}
                          </span>
                        </div>
                      </td>
                      <td className={styles.advNum}>
                        <div className={styles.advInlineCost}>
                          <input
                            aria-label={`Giá vốn ${item.skuCode}`}
                            type="number"
                            min={0}
                            step={1000}
                            placeholder="Nhập giá vốn"
                            disabled={savingCostSkuId === item.skuId}
                            value={costDrafts[item.skuId] ?? ''}
                            onChange={e => setCostDrafts(prev => ({ ...prev, [item.skuId]: e.target.value }))}
                            onBlur={() => saveInlineCostPrice(item.skuId)}
                            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
                          />
                          {savedCostSkuId === item.skuId && <span className={styles.advInlineCostSaved}><Check size={13} /></span>}
                        </div>
                      </td>
                      {(marginPlatform === 'ALL' || marginPlatform === 'SHOPEE') && (
                        <td>
                          {isUnmappedBoth && marginPlatform === 'ALL' ? (
                            <span className={styles.advChannelSub}>
                              Nội bộ: {currency(item.discountedPrice)} → <strong style={{ color: meta.color }}>{item.netProfitPerUnit != null ? `${currency(item.netProfitPerUnit)} (${decimal(item.netMarginPct)}%)` : '—'}</strong>
                            </span>
                          ) : (
                            <ChannelMarginCell detail={item.shopee} />
                          )}
                        </td>
                      )}
                      {(marginPlatform === 'ALL' || marginPlatform === 'TIKTOK_SHOP') && (
                        <td>
                          {isUnmappedBoth && marginPlatform === 'ALL' ? (
                            <StatusBadge tone="warning">Chưa liên kết</StatusBadge>
                          ) : (
                            <ChannelMarginCell detail={item.tiktok} />
                          )}
                        </td>
                      )}
                      <td className={styles.advNum}>
                        {item.maxSafeDiscountPct != null ? (
                          <strong style={{ color: Number(item.maxSafeDiscountPct) < marginDiscount ? '#b91c1c' : '#17543f' }}>
                            {decimal(item.maxSafeDiscountPct)}%
                          </strong>
                        ) : '—'}
                      </td>
                      <td>
                        <StatusBadge status={item.status}>{meta.label}</StatusBadge>
                      </td>
                    </tr>
                  )
                })}
                {!marginLoading && !filteredMarginItems.length && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--color-muted-foreground)' }}>
                      Không có SKU nào khớp bộ lọc.
                    </td>
                  </tr>
                )}
                {marginLoading && !marginResult && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--color-muted-foreground)' }}>
                      Đang tính biên lợi nhuận cho từng sàn...
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            totalItems={filteredMarginItems.length}
            page={marginPage}
            pageSize={marginPageSize}
            onPageChange={setMarginPage}
            onPageSizeChange={setMarginPageSize}
          />
        </section>
      )}

      {/* ==================== TAB 3: CAMPAIGN SIMULATOR (WHAT-IF) ==================== */}
      {activeTab === 'simulator' && (
        <section className={`${styles.advCard} ${styles.advSimulatorCard}`}>
          <div className={styles.advCardHead}>
            <div>
              <h3>{pick('Giả lập chiến dịch', 'Campaign simulator')}</h3>
              <details className={styles.advisorInventoryGuide}>
                <summary>{pick('Hướng dẫn', 'Guide')}</summary>
                <p>{pick('Chọn sự kiện hoặc nhập kịch bản để ước tính tồn kho và lợi nhuận trước ngày sale. Khi chọn sự kiện, mức tăng nhu cầu được điền theo dự báo từ lịch sử đơn hàng.', 'Choose an event or enter a scenario to estimate inventory and profit before a sale. Selecting an event fills demand growth from order-history forecasts.')}</p>
              </details>
            </div>
          </div>

          <form
            onSubmit={e => { e.preventDefault(); executeWhatIf() }}
            className={styles.advScenarioForm}
          >
            <div className={styles.advScenarioSelects}>
              <div className={styles.advScenarioField}>
                <span>Sự kiện Lịch sale</span>
                <WorkspaceFilter label="Sự kiện Lịch sale" value={selectedEventKey || '__CUSTOM__'}
                  onChange={value => applyCalendarEventToSimulator(value === '__CUSTOM__' ? '' : value, false)}
                  options={[
                    { value: '__CUSTOM__', label: 'Kịch bản tùy chỉnh' },
                    ...calendarEvents.map(ev => ({ value: ev.eventKey, label: `${ev.name} (${platformLabel(ev.platform)} · +${decimal(ev.effectiveUpliftPct ?? ev.prediction?.predictedUpliftPct)}%)` })),
                  ]} />
              </div>
              <div className={styles.advScenarioField}>
                <span>Sàn chạy chiến dịch</span>
                <WorkspaceFilter label="Sàn chạy chiến dịch" value={whatIfPlatform} onChange={setWhatIfPlatform}
                  options={[
                    { value: 'BOTH', label: 'Cả hai sàn', icon: <><MarketplaceLogo marketplace="shopee" size={16} decorative /><MarketplaceLogo marketplace="tiktok" size={16} decorative /></> },
                    { value: 'SHOPEE', label: 'Shopee', icon: <MarketplaceLogo marketplace="shopee" size={16} decorative /> },
                    { value: 'TIKTOK_SHOP', label: 'TikTok Shop', icon: <MarketplaceLogo marketplace="tiktok" size={16} decorative /> },
                  ]} />
              </div>
              <div className={styles.advScenarioField}>
                <span>Phạm vi SKU</span>
                <WorkspaceFilter label="Phạm vi SKU" value={whatIfSkuId || '__TOP__'}
                  onChange={value => setWhatIfSkuId(value === '__TOP__' ? '' : value)}
                  options={[
                    { value: '__TOP__', label: 'Top 15 SKU đang bán' },
                    ...products.map(product => ({ value: String(product.skuId), label: `${product.skuCode} · ${product.name}` })),
                  ]} />
              </div>
            </div>

            <div className={styles.advScenarioNumbers}>
              <label className={styles.advScenarioField}>
                Tăng nhu cầu (%)
                <input
                  type="number"
                  min={0}
                  max={500}
                  step={5}
                  value={whatIfUplift}
                  onChange={e => setWhatIfUplift(e.target.value)}
                />
              </label>
              <label className={styles.advScenarioField}>
                Số ngày sale
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={whatIfDays}
                  onChange={e => setWhatIfDays(e.target.value)}
                />
              </label>
              <label className={styles.advScenarioField}>
                Giảm giá (%)
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={whatIfDiscount}
                  onChange={e => setWhatIfDiscount(e.target.value)}
                />
              </label>
            </div>
            <div className={styles.advScenarioActions}>
              <button type="submit" className={styles.advisorGenerateButton} disabled={whatIfLoading}>
                <Sparkles size={15} /> {whatIfLoading ? 'Đang mô phỏng...' : 'Chạy mô phỏng'}
              </button>
              <button
                type="button"
                className={styles.advisorSecondaryBtn}
                onClick={() => openChat(
                  `Mình đang giả lập chiến dịch ${selectedCalEvent ? `"${selectedCalEvent.name}"` : 'tùy chỉnh'} trên ${platformLabel(whatIfPlatform)} trong ${whatIfDays} ngày với mức tăng nhu cầu +${whatIfUplift}% và giảm giá ${whatIfDiscount}%. Shop có nên chạy kịch bản này không, cần nhập thêm SKU nào trước và nên giữ mức giảm bao nhiêu trên mỗi sàn?`
                )}
              >
                <MessageCircle size={14} /> Hỏi OmniKat
              </button>
            </div>

            {selectedCalEvent?.prediction && (
              <p style={{ margin: 0, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Đang dùng dự báo cho <strong>{selectedCalEvent.name}</strong>: +{decimal(selectedCalEvent.effectiveUpliftPct ?? selectedCalEvent.prediction.predictedUpliftPct)}%
                {selectedCalEvent.prediction.sampleEventCount > 0 ? ` (từ ${selectedCalEvent.prediction.sampleEventCount} sự kiện lịch sử cùng loại)` : ''}.
              </p>
            )}
          </form>

          {whatIfError && <p className={styles.advisorLookupError} role="alert">{whatIfError}</p>}

          {whatIfResult && (
            <div style={{ display: 'grid', gap: 14 }}>
              <div className={styles.advKpiGrid}>
                <article className={`${styles.advKpiCard} ${whatIfResult.stockoutRiskCount > 0 ? styles.advKpiWarn : ''}`}>
                  <span>Nguy cơ cạn kho trong sale</span>
                  <strong className={styles.advisorMetric} data-tone={whatIfResult.stockoutRiskCount > 0 ? 'error' : 'success'}>{number(whatIfResult.stockoutRiskCount)} SKU</strong>
                  <small>{platformLabel(whatIfResult.platform)} · {whatIfResult.campaignDays} ngày · +{decimal(whatIfResult.upliftPct)}%</small>
                </article>
                <article className={styles.advKpiCard}>
                  <span>Cần nhập thêm cho đợt sale</span>
                  <strong className={styles.advisorMetric} data-tone="today">+{number(whatIfResult.totalExtraReorderUnits)} sp</strong>
                  <small>{whatIfResult.estimatedExtraCapital > 0 ? `Vốn thêm ~${currency(whatIfResult.estimatedExtraCapital)}` : 'Nhập giá vốn SKU để ước tính vốn'}</small>
                </article>
                <article className={styles.advKpiCard}>
                  <span>Phí Shopee áp dụng</span>
                  <strong className={styles.advisorMetric} data-tone="processing">{decimal(whatIfResult.shopeeFeeRatePct)}%</strong>
                  <small>Giảm giá mô phỏng: -{decimal(whatIfResult.discountPercent)}%</small>
                </article>
                <article className={styles.advKpiCard}>
                  <span>Phí TikTok Shop áp dụng</span>
                  <strong className={styles.advisorMetric} data-tone="processing">{decimal(whatIfResult.tiktokFeeRatePct)}%</strong>
                  <small>Tự động phân bổ theo tỷ trọng đơn từng sàn</small>
                </article>
              </div>

              <div className={styles.advTableWrap}>
                <table className={styles.advTable}>
                  <thead>
                    <tr>
                      <th>SKU &amp; Sản phẩm</th>
                      <th className={styles.advNum}>Dự kiến bán</th>
                      <th className={styles.advNum}>Đủ tồn (trước → sau)</th>
                      <th className={styles.advNum}>Nhập thêm</th>
                      <th className={styles.advNum}>Doanh thu / Lãi ròng</th>
                      <th>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedWhatIfItems.map(item => (
                      <tr key={item.skuId}>
                        <td>
                          <div className={styles.advSkuCell}>
                            <strong>{item.name}</strong>
                            <span>{item.skuCode} · Tồn hiện tại {number(item.available)} sp ({decimal(item.baselineVelocity)} → {decimal(item.simulatedCampaignVelocity)} sp/ngày)</span>
                          </div>
                        </td>
                        <td className={styles.advNum}><strong>{number(item.projectedCampaignUnits)}</strong> sp</td>
                        <td className={styles.advNum}>
                          {decimal(item.baselineCoverDays)} → <strong>{decimal(item.simulatedCoverDays)} ngày</strong>
                          {item.projectedStockoutDate && (
                            <div className={styles.advChannelSub}>Cạn {new Date(`${item.projectedStockoutDate}T00:00:00`).toLocaleDateString('vi-VN')}</div>
                          )}
                        </td>
                        <td className={styles.advNum}><strong>+{number(item.extraReorderUnits)} sp</strong></td>
                        <td className={styles.advNum}>
                          <strong>{currency(item.estimatedCampaignRevenue)}</strong>
                          <div className={styles.advChannelSub} style={{ color: item.estimatedCampaignNetProfit != null && Number(item.estimatedCampaignNetProfit) < 0 ? '#b91c1c' : '#166534' }}>
                            {item.estimatedCampaignNetProfit != null ? `Lãi ròng ~${currency(item.estimatedCampaignNetProfit)}` : 'Chưa nhập giá vốn'}
                          </div>
                        </td>
                        <td>
                          <StatusBadge tone={item.willStockoutDuringCampaign ? 'error' : 'success'}>
                            {item.willStockoutDuringCampaign ? 'Hết hàng trong sale' : 'Đủ hàng đợt sale'}
                          </StatusBadge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <TablePagination
                totalItems={whatIfItems.length}
                page={whatIfPage}
                pageSize={whatIfPageSize}
                onPageChange={setWhatIfPage}
                onPageSizeChange={setWhatIfPageSize}
              />
            </div>
          )}
        </section>
      )}

      {/* ==================== RIGHT-SIDE SKU DETAIL DRAWER ==================== */}
      {drawerSku && (
        <Dialog open onOpenChange={open => { if (!open) setDrawerSkuId(null) }}>
          <DialogContent className={styles.advDrawer} showCloseButton={false}
            onOpenAutoFocus={() => { drawerFocusRef.current = document.activeElement; drawerTransitionRef.current = false }}
            onCloseAutoFocus={event => { event.preventDefault(); if (!drawerTransitionRef.current) drawerFocusRef.current?.focus() }}>
            <header className={styles.advDrawerHead}>
              <div>
                <span className={styles.advDrawerEyebrow}>Chi tiết SKU</span>
                <DialogTitle asChild><h2>{drawerSku.name}</h2></DialogTitle>
                <DialogDescription>{drawerSku.skuCode} · {snapshot?.effectiveDays} ngày phân tích</DialogDescription>
              </div>
              <button type="button" className={styles.advisorCloseButton} aria-label="Đóng chi tiết SKU" onClick={() => setDrawerSkuId(null)}><X size={18} /></button>
            </header>
            <div className={styles.advDrawerBody}>
              <div className={styles.advDrawerGrid}>
                <div className={styles.advDrawerStat}>
                  <span>Tồn khả dụng</span>
                  <strong className={styles.advisorMetric} data-tone="today">{number(drawerSku.available)} sp</strong>
                </div>
                <div className={styles.advDrawerStat}>
                  <span>Tốc độ bán</span>
                  <strong className={styles.advisorMetric} data-tone="processing">{decimal(drawerSku.effectiveVelocity)} sp/ngày</strong>
                </div>
                <div className={styles.advDrawerStat}>
                  <span>Đủ hàng trong</span>
                  <strong className={styles.advisorMetric} data-tone={drawerSku.coverDays == null ? undefined : drawerSku.coverDays < drawerSku.leadTimeDays ? 'error' : 'success'}>{decimal(drawerSku.coverDays)} ngày</strong>
                </div>
                <div className={styles.advDrawerStat}>
                  <span>Đề xuất nhập</span>
                  <strong className={styles.advisorMetric} data-tone={drawerSku.suggestedReorderQty > 0 ? 'today' : 'success'}>{number(drawerSku.suggestedReorderQty)} sp</strong>
                </div>
              </div>

              <div className={styles.advDrawerSection}>
                <h3>Cách tính lượng nhập</h3>
                <div className={styles.advFormulaList}>
                  <div><span>Tồn kho thực tế / Giữ chỗ</span><strong>{number(drawerSku.onHand)} − {number(drawerSku.reserved)} = {number(drawerSku.available)} sp</strong></div>
                  <div><span className={styles.advDrawerChannels}><MarketplaceLogo marketplace="shopee" size={14} decorative /> Shopee / <MarketplaceLogo marketplace="tiktok" size={14} decorative /> TikTok</span><strong>{number(drawerSku.shopeeUnits)} sp · {number(drawerSku.tiktokUnits)} sp</strong></div>
                  <div><span>Hệ số Lịch sale</span><strong>{drawerSku.eventMultiplier > 1.001 ? `${decimal(drawerSku.eventMultiplier)}x (${drawerSku.appliedEventNames?.join(', ')})` : '1,0x (ngày thường)'}</strong></div>
                  <div><span>Nhu cầu trong thời gian nhập ({drawerSku.leadTimeDays} ngày)</span><strong>{number(Math.ceil(drawerSku.effectiveVelocity * drawerSku.leadTimeDays))} sp</strong></div>
                  <div><span>Dự trữ an toàn</span><strong>{number(drawerSku.resolvedSafetyUnits)} sp</strong></div>
                  <div><span>Điểm đặt hàng lại (ROP)</span><strong>{number(drawerSku.reorderPoint)} sp</strong></div>
                  <div><span>Thiếu hụt trước ROP</span><strong>{number(drawerSku.shortage)} sp</strong></div>
                  <div><span>Lô nhập tối thiểu (MOQ)</span><strong>{number(drawerSku.moq)} sp</strong></div>
                  <div><span>Nguồn tham số</span><strong>{CONFIG_SOURCE_LABELS[drawerSku.configSource] || drawerSku.configSource}</strong></div>
                </div>
              </div>

            </div>
            <footer className={styles.advDrawerActions}>
              <button type="button" className={styles.advisorGenerateButton} onClick={() => { const id = drawerSku.skuId; drawerTransitionRef.current = true; setDrawerSkuId(null); openPlanningModal(id) }}>
                <Settings2 size={14} /> Chỉnh tham số &amp; giá vốn
              </button>
              <button
                type="button"
                className={styles.advisorSecondaryBtn}
                onClick={() => {
                  const code = drawerSku.skuCode
                  const name = drawerSku.name
                  drawerTransitionRef.current = true
                  setDrawerSkuId(null)
                  openChat(`Phân tích chi tiết SKU ${code} (${name}): tồn kho hiện tại có đủ cho đợt sale sắp tới không, nên nhập thêm bao nhiêu và mức giảm giá an toàn tối đa trên Shopee vs TikTok là bao nhiêu?`)
                }}
              >
                <MessageCircle size={14} /> Hỏi OmniKat
              </button>
            </footer>
          </DialogContent>
        </Dialog>
      )}

      {/* ==================== PLANNING CONFIG MODAL ==================== */}
      <Dialog open={planningModalOpen} onOpenChange={setPlanningModalOpen}>
        <DialogContent className={styles.planningDialog} showCloseButton={false}
          onCloseAutoFocus={event => { event.preventDefault(); (planningFocusRef.current?.isConnected ? planningFocusRef.current : planningLauncherRef.current)?.focus() }}>
          <header className={styles.planningHeader}>
            <div>
              <DialogTitle asChild><h2>Tham số nhập hàng</h2></DialogTitle>
              <DialogDescription className="sr-only">Cấu hình thời gian nhập, tồn an toàn, lô nhập tối thiểu và giá vốn.</DialogDescription>
              <details className={styles.advisorInventoryGuide}>
                <summary>{pick('Hướng dẫn', 'Guide')}</summary>
                <p>Tham số riêng của SKU được ưu tiên hơn mặc định gian hàng. Để trống tồn an toàn cố định để tính theo số ngày. Giá vốn dùng chung cho Shopee và TikTok Shop.</p>
              </details>
            </div>
            <button type="button" className={styles.advisorCloseButton} aria-label="Đóng cửa sổ tham số" onClick={() => setPlanningModalOpen(false)}><X size={18} /></button>
          </header>
          <form onSubmit={savePlanningConfig} className={styles.planningForm}>
            <div className={styles.planningFields}>
              <div className={styles.planningField}>
                <span>Áp dụng cho</span>
                <WorkspaceFilter label="Phạm vi tham số nhập hàng" value={configTarget}
                  onChange={value => { setConfigTarget(value); setConfigMessage(''); setConfigError(''); hydrateConfigForm(value, planningConfigs) }}
                  options={[
                    { value: 'default', label: 'Mặc định toàn gian hàng' },
                    ...products.map(product => ({ value: String(product.skuId), label: `${product.skuCode} · ${product.name}` })),
                  ]} />
              </div>
              <div className={styles.planningGrid}>
                <label className={styles.planningField}>
                  Thời gian nhập hàng (ngày)
                  <input type="number" min={0} max={365} required value={configForm.leadTimeDays} onChange={e => setConfigForm(f => ({ ...f, leadTimeDays: e.target.value }))} />
                </label>
                <label className={styles.planningField}>
                  Số ngày tồn an toàn
                  <input type="number" min={0} max={365} required value={configForm.safetyStockDays} onChange={e => setConfigForm(f => ({ ...f, safetyStockDays: e.target.value }))} />
                </label>
                <label className={styles.planningField}>
                  <span>Tồn an toàn cố định (sp)</span>
                  <input type="number" min={0} placeholder="Tự động theo ngày" value={configForm.safetyStockUnits} onChange={e => setConfigForm(f => ({ ...f, safetyStockUnits: e.target.value }))} />
                </label>
                <label className={styles.planningField}>
                  Lô nhập tối thiểu (MOQ)
                  <input type="number" min={1} max={100000} required value={configForm.moq} onChange={e => setConfigForm(f => ({ ...f, moq: e.target.value }))} />
                </label>
              </div>
              {configTarget !== 'default' && (
                <label className={styles.planningField}>
                  Giá vốn SKU (đ/sp)
                  <input type="number" min={0} step={1000} placeholder="Chưa nhập giá vốn" value={configForm.costPrice} onChange={e => setConfigForm(f => ({ ...f, costPrice: e.target.value }))} />
                </label>
              )}
              {configError && <p className={styles.advisorLookupError} role="alert">{configError}</p>}
              {configMessage && <p className={styles.planningSaved} role="status">{configMessage}</p>}
            </div>
            <footer className={styles.planningActions}>
              <button type="submit" className={styles.advisorGenerateButton} disabled={savingConfig}>{savingConfig ? 'Đang lưu...' : 'Lưu tham số'}</button>
            </footer>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== TRỢ LÝ OMNI CHAT MODAL ==================== */}
      <button
        type="button"
        className={styles.advisorChatLauncher}
        ref={chatLauncherRef}
        data-chat-open={chatOpen || Boolean(drawerSku) || planningModalOpen}
        aria-label={t('insights.advisor.chatLauncherAria')}
        title={t('insights.advisor.chatLauncherTitle')}
        style={launcherPos ? { left: launcherPos.x, top: launcherPos.y, right: 'auto', bottom: 'auto' } : undefined}
        onPointerDown={handleLauncherPointerDown}
        onPointerMove={handleLauncherPointerMove}
        onPointerUp={handleLauncherPointerUp}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openChat() } }}
      >
        <MessageCircle size={24} />
      </button>
      <Dialog open={chatOpen} onOpenChange={setChatOpen}>
          <DialogContent className={styles.advisorChatModal} showCloseButton={false}
            onCloseAutoFocus={event => { event.preventDefault(); chatLauncherRef.current?.focus() }}>
            <header className={styles.advisorChatHeader}>
              <span><MessageCircle size={19} /></span>
              <div>
                <DialogTitle asChild><strong>{t('insights.advisor.chatTitle')}</strong></DialogTitle>
                <DialogDescription asChild><small>{t('insights.advisor.chatSubtitle')}</small></DialogDescription>
              </div>
              <button type="button" className={styles.advisorCloseButton} aria-label={t('insights.advisor.chatCloseAria')} onClick={() => setChatOpen(false)}><X size={19} /></button>
            </header>
            <div className={styles.advisorChatBody}>
              <aside className={styles.advisorChatSidebar} aria-label={t('insights.advisor.chatHistoryAria')}>
                <div className={styles.advisorChatSidebarHead}>
                  <strong><History size={15} /> {t('insights.advisor.chatHistoryTitle')}</strong>
                  <button type="button" onClick={startNewChat} disabled={sendingChat}><Plus size={15} /> {t('insights.advisor.chatNewConversation')}</button>
                </div>
                <div className={styles.advisorChatConversationList}>
                  {conversations.map(conversation => (
                    <div
                      key={conversation.id}
                      className={`${styles.advisorChatConversation} ${conversation.id === activeConversationId ? styles.advisorChatConversationActive : ''}`}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}
                    >
                      <button
                        type="button"
                        style={{ all: 'unset', flex: 1, minWidth: 0, cursor: 'pointer', display: 'grid', gap: 2 }}
                        aria-current={conversation.id === activeConversationId ? 'true' : undefined}
                        onClick={() => { loadConversationMessages(conversation.id); setChatDraft('') }}
                      >
                        <span>{conversation.title}</span>
                        <small>{conversation.messageCount ? t('insights.advisor.chatTurns', { date: conversationDate(conversation.updatedAt), count: Math.ceil(conversation.messageCount / 2) }) : t('insights.advisor.chatNoMessages')}</small>
                      </button>
                      <button
                        type="button"
                        className={styles.advisorChatDeleteBtn}
                        aria-label={pick(`Xóa cuộc trò chuyện ${conversation.title}`, `Delete conversation ${conversation.title}`)}
                        onClick={e => removeConversation(e, conversation.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
                {!loadingConversations && !conversations.length && (
                  <p className={styles.advisorChatSidebarEmpty}>{t('insights.advisor.chatSidebarEmpty')}</p>
                )}
              </aside>
              <main className={styles.advisorChatMain}>
                {chatError && <div className={styles.advisorChatError} role="alert">{chatError}</div>}
                <div className={styles.advisorChatHistory} aria-live="polite">
                  {loadingMessages && <p className={styles.advisorChatSidebarEmpty}>{t('insights.advisor.chatLoadingMessages')}</p>}
                  {!loadingMessages && !chatMessages.length && !sendingChat && (
                    <div className={styles.advisorChatWelcome}>
                      <div className={styles.advisorChatHero}>
                        <div><span className={styles.advisorChatEyebrow}>OMNIKAT AI</span>
                          <h2>{t('insights.advisor.chatWelcomeTitle')}</h2>
                          <p>{t('insights.advisor.chatWelcomeDesc')}</p></div>
                        <OmniChatArtwork className={styles.advisorChatArtwork} />
                      </div>
                      <div className={styles.advPromptSectionLabel}>
                        <Lightbulb size={13} /> {t('insights.advisor.chatPromptSectionLabel')}
                      </div>
                      <div className={styles.advPromptGroups}>
                        {chatPromptGroups.map(group => {
                          const Icon = group.icon
                          return (
                            <div key={group.title} className={styles.advPromptGroup}>
                              <span className={styles.advPromptGroupHead}><Icon size={13} /> {group.title}</span>
                              {group.prompts.map(prompt => (
                                <button key={prompt} type="button" onClick={() => setChatDraft(prompt)}>
                                  {prompt}
                                </button>
                              ))}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                  {chatMessages.map(message => {
                    const metaLabel = message.role === 'assistant' ? formatContextMeta(message.contextMeta) : ''
                    return (
                      <div className={`${styles.advisorChatMessage} ${message.role === 'user' ? styles.advisorChatUser : styles.advisorChatAssistant}`} key={message.id}>
                        <span className={styles.advisorChatMessageLabel}>
                          {message.role === 'assistant' && <Sparkles size={14} aria-hidden="true" />}
                          {message.role === 'user' ? t('insights.advisor.chatUserLabel') : t('insights.advisor.chatTitle')}
                        </span>
                        {message.role === 'assistant'
                          ? <FormattedChatContent content={message.content} />
                          : <p style={{ whiteSpace: 'pre-wrap' }}>{message.content}</p>}
                        {metaLabel && <span className={styles.advisorChatMeta}>{metaLabel}</span>}
                      </div>
                    )
                  })}
                  {sendingChat && (
                    <>
                      <div className={`${styles.advisorChatMessage} ${styles.advisorChatUser}`}>
                        <span className={styles.advisorChatMessageLabel}>{t('insights.advisor.chatUserLabel')}</span>
                        <p style={{ whiteSpace: 'pre-wrap' }}>{chatDraft.trim()}</p>
                      </div>
                      <div className={`${styles.advisorChatMessage} ${styles.advisorChatAssistant}`}>
                        <span className={styles.advisorChatMessageLabel}><Sparkles size={14} aria-hidden="true" />{t('insights.advisor.chatTitle')}</span>
                        <div className={styles.advisorChatThinking} role="status">
                          <span className={styles.advisorChatThinkingDots} aria-hidden="true"><i /><i /><i /></span>
                          <span>{t('insights.advisor.chatThinking')}</span>
                        </div>
                      </div>
                    </>
                  )}
                  <div ref={chatEndRef} />
                </div>
                <form className={styles.advisorChatComposer} onSubmit={sendChatMessage}>
                  <div className={styles.advisorChatInput}>
                    <textarea
                      aria-label={t('insights.advisor.chatInputAria')}
                      rows={1}
                      maxLength={1500}
                      disabled={sendingChat}
                      placeholder={t('insights.advisor.chatInputPlaceholder')}
                      value={chatDraft}
                      onChange={e => setChatDraft(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form.requestSubmit() } }}
                    />
                    <button type="submit" aria-label={t('insights.advisor.chatSendAria')} disabled={!chatDraft.trim() || sendingChat}><Send size={17} /></button>
                  </div>
                </form>
              </main>
            </div>
          </DialogContent>
      </Dialog>
    </div>
  )
}
