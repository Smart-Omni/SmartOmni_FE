import underline from '@/shared/ui/underline-fields.module.css'
import toggle from '@/shared/ui/setting-toggle.module.css'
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
import { useI18n, getLocale, t as translateLabel } from '@/shared/i18n'
import styles from './InsightsDemo.module.css'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { WorkspaceState } from '@/shared/ui/workspace-state'
import { Button } from '@/shared/ui/button'
import { LoadingState } from '@/shared/ui/loading-state'
import OmniChatArtwork from './OmniChatArtwork'
import WorkspaceFilter from './WorkspaceFilter'
import { Pagination } from '@/shared/ui/pagination'
import { BacktestLineChart, FeatureImportanceBars, SkuDailyForecastChart } from './ForecastCharts'

const number = value => new Intl.NumberFormat(getLocale()).format(Math.round(Number(value || 0)))
const decimal = value => (value == null ? '—' : new Intl.NumberFormat(getLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(value)))
const currency = value => new Intl.NumberFormat(getLocale(), { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value || 0))

const CONFIG_SOURCE_LABELS = {
  SKU: 'advisorText.text4076561f1d',
  TENANT_DEFAULT: 'advisorText.text5611b0a5b6',
  SYSTEM_DEFAULT: 'advisorText.text16e1a41aa4',
}

const DISCOUNT_PRESETS = [0, 5, 10, 15, 20, 30, 50]

function conversationDate(date) {
  return date ? new Date(date).toLocaleDateString(getLocale(), { day: '2-digit', month: '2-digit' }) : ''
}

function formatContextMeta(meta) {
  if (!meta || typeof meta !== 'object') return ''
  const parts = []
  if (meta.snapshotPeriodDays) parts.push(translateLabel('advisorText.textb7dd1b3b60', { v0: meta.snapshotPeriodDays }))
  if (meta.upcomingEventCount > 0) parts.push(translateLabel('advisorText.text8446752bda', { v0: meta.upcomingEventCount }))
  return parts.join(' · ')
}

function platformLabel(platform) {
  if (platform === 'SHOPEE') return 'Shopee'
  if (platform === 'TIKTOK_SHOP') return 'TikTok Shop'
  return translateLabel('advisorText.textde956a1e2b')
}

function daysInclusive(startDate, endDate) {
  if (!startDate) return 3
  const s = new Date(`${startDate}T00:00:00`)
  const e = new Date(`${endDate || startDate}T00:00:00`)
  const diff = Math.round((e - s) / 86400000) + 1
  return Math.max(1, Math.min(30, diff))
}

function marginStatusMeta(status) {
  if (status === 'LOSS_RISK') return { label: translateLabel('advisorText.text47680e8cac'), cls: styles.advBadgeDanger, color: '#b91c1c' }
  if (status === 'LOW_MARGIN') return { label: translateLabel('advisorText.text81783eea8b'), cls: styles.advBadgeWarn, color: '#a16207' }
  if (status === 'SAFE') return { label: translateLabel('advisorText.text77c4a7f54b'), cls: styles.advBadgeSafe, color: '#15803d' }
  if (status === 'NOT_LISTED') return { label: translateLabel('advisorText.text6aca0a2fd6'), cls: styles.advBadgeMuted, color: '#64748b' }
  return { label: translateLabel('advisorText.text8bdb4d2543'), cls: styles.advBadgeMuted, color: '#64748b' }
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

  // AI Demand Forecasting model quality & per-SKU daily forecast state
  const [forecastSummary, setForecastSummary] = useState(null)
  const [retrainingForecast, setRetrainingForecast] = useState(false)
  const [retrainNotice, setRetrainNotice] = useState('')
  const [retrainError, setRetrainError] = useState('')
  const [skuForecastDays, setSkuForecastDays] = useState(30)
  const [skuForecastPoints, setSkuForecastPoints] = useState([])
  const [skuForecastLoading, setSkuForecastLoading] = useState(false)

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
    const nextEventName = nextUpcomingEvent?.name || t('advisorText.texte0b16ae1b6')
    const topSku = priority ? `${priority.skuCode} (${priority.name})` : t('advisorText.text07d51895ed')
    return [
      {
        title: t('advisorText.text087fccd941'),
        icon: CalendarDays,
        prompts: [
          t('advisorText.textfbbbff15d3', { v0: nextEventName }),
          t('advisorText.textc15669755b', { v0: marginDiscount }),
        ],
      },
      {
        title: t('advisorText.text26e1fa337f'),
        icon: Boxes,
        prompts: [
          t('advisorText.textc76c1475c2'),
          t('advisorText.textbef5af09ed', { v0: nextEventName }),
        ],
      },
      {
        title: t('advisorText.textdfcab711fe'),
        icon: ShieldCheck,
        prompts: [
          t('advisorText.texta14ef48470'),
          t('advisorText.texte1a1695caa', { v0: topSku }),
        ],
      },
      {
        title: t('advisorText.textf3d8570f65'),
        icon: AlertTriangle,
        prompts: [
          t('advisorText.text517ceb832c'),
          t('advisorText.textb700c451e2'),
        ],
      },
    ]
  }, [nextUpcomingEvent, priority, marginDiscount, t])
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
        const [latest, configs, calThis, calNext, fcSummary] = await Promise.all([
          insightsApi.advisor.latestSnapshot(signal),
          insightsApi.advisor.planningConfigs(signal),
          insightsApi.calendar.month(now.getFullYear(), now.getMonth() + 1, signal).catch(() => null),
          insightsApi.calendar.month(nextMonth.getFullYear(), nextMonth.getMonth() + 1, signal).catch(() => null),
          insightsApi.forecast.summary(signal).catch(() => null),
        ])
        if (signal.aborted) return
        setProRequired(false)
        setPlanningConfigs(configs)
        setForecastSummary(fcSummary && typeof fcSummary.hasActiveModel === 'boolean' ? fcSummary : null)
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
          setLoadError(error?.message || translateLabel('advisorText.text26fe87b924'))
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
        setMarginError(error?.message || translateLabel('advisorText.text6149ad8ec1'))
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
      setWhatIfError(error?.message || translateLabel('advisorText.text513351c1dc'))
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
        setLoadError(error?.message || translateLabel('advisorText.textdd8f2bcb0f'))
      }
    } finally {
      setGenerating(false)
    }
  }

  // Load daily AI forecast curve when the right-side SKU drawer is open
  useEffect(() => {
    if (!drawerSkuId) return undefined
    const controller = new AbortController()
    let active = true
    async function loadSkuForecast() {
      setSkuForecastLoading(true)
      try {
        const rows = await insightsApi.forecast.bySku(drawerSkuId, { days: skuForecastDays }, controller.signal)
        if (active && !controller.signal.aborted) {
          setSkuForecastPoints(Array.isArray(rows) ? rows : [])
        }
      } catch {
        if (active && !controller.signal.aborted) setSkuForecastPoints([])
      } finally {
        if (active && !controller.signal.aborted) setSkuForecastLoading(false)
      }
    }
    void loadSkuForecast()
    return () => {
      active = false
      controller.abort()
    }
  }, [drawerSkuId, skuForecastDays])

  async function runForecastRetrain() {
    setRetrainingForecast(true)
    setRetrainNotice('')
    setRetrainError('')
    try {
      const result = await insightsApi.forecast.run()
      const freshSummary = await insightsApi.forecast.summary().catch(() => null)
      if (freshSummary && typeof freshSummary.hasActiveModel === 'boolean') {
        setForecastSummary(freshSummary)
      }
      if (result?.activated) {
        setRetrainNotice(t('insights.forecast.activatedNotice', {
          version: result.versionNumber || '—',
          rmse: result.rmse != null ? Number(result.rmse).toFixed(2) : '—',
          baseline: result.baselineRmse != null ? Number(result.baselineRmse).toFixed(2) : '—',
        }))
        if (snapshot) {
          await generateSnapshot()
        }
      } else if (result) {
        setRetrainNotice(t('insights.forecast.rolledBackNotice', {
          version: result.versionNumber || '—',
          reason: result.rollbackReason || 'ROLLED_BACK',
        }))
      }
    } catch (error) {
      setRetrainError(error?.message || t('insights.forecast.retrainError'))
    } finally {
      setRetrainingForecast(false)
    }
  }

  function formatForecastSourceLabel(product) {
    if (!product?.forecastSource) return t('insights.forecast.sourceFallbackNoModel')
    if (product.forecastSource === 'ML_ACTIVE') {
      return t('insights.forecast.sourceMlActive', { version: product.forecastModelVersion || 'active' })
    }
    if (product.forecastSource === 'FALLBACK_COLD_START_SKU') return t('insights.forecast.sourceFallbackColdStart')
    if (product.forecastSource === 'FALLBACK_STALE_FORECAST') return t('insights.forecast.sourceFallbackStale')
    return t('insights.forecast.sourceFallbackNoModel')
  }

  async function saveInlineCostPrice(skuId) {
    const raw = (costDrafts[skuId] ?? '').trim()
    const parsed = raw === '' ? null : Number(raw)
    if (parsed !== null && (Number.isNaN(parsed) || parsed < 0)) {
      setMarginError(translateLabel('advisorText.text40f366b4a5'))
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
      setMarginError(error?.message || translateLabel('advisorText.text4874101db9'))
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
      setConfigMessage(translateLabel('advisorText.text39820b5a82'))
    } catch (error) {
      setConfigError(error?.message || translateLabel('advisorText.text8c1e2d41b6'))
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
      setChatError(error?.message || translateLabel('advisorText.text84377aa237'))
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
        setChatError(error?.message || translateLabel('advisorText.text317bc48c83'))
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
      setChatError(error?.message || translateLabel('advisorText.text29e14c27ac'))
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
      setChatError(error?.message || translateLabel('advisorText.textb9f10c287a'))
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
        setChatError(translateLabel('advisorText.text5fd8812fb3'))
      } else if (error?.status === 429 || error?.code === 'AI_LLM_RATE_LIMITED') {
        setChatError(translateLabel('advisorText.text0eea0958a0'))
      } else {
        setChatError(error?.message || translateLabel('advisorText.text6d83ef4ffe'))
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

        <button type="button" className={styles.advisorGenerateButton} disabled={generating || loading} onClick={generateSnapshot}>
          <RefreshCw size={15} className={generating ? styles.advisorSpin : ''} />
          {generating ? t('insights.advisor.analyzing') : snapshot ? t('insights.advisor.generateNew') : t('insights.advisor.generate')}
        </button>

        <button type="button" className={styles.advisorSecondaryBtn} ref={planningLauncherRef} onClick={() => openPlanningModal('default')}>
          <Settings2 size={15} /> {t('insights.advisor.planningParams')}
        </button>

        <label className={toggle.control}>
          <input
            type="checkbox"
            checked={includeCalendarUplift}
            onChange={e => setIncludeCalendarUplift(e.target.checked)}
          />
          <span>{t('insights.advisor.includeCalendarUplift')}</span>
        </label>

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
            <h3>{translateLabel('advisorText.text3d1e3677a3')}</h3>
            <p>{translateLabel('advisorText.text7fd59fae1a')}</p>
            <button type="button" disabled={generating} onClick={generateSnapshot}><Sparkles size={15} />{' '}{translateLabel('advisorText.text9aa249500f')}</button>
          </section>
        ) : snapshot ? (
          <div className={styles.advisorInventoryBody}>
            {(Number(period) !== snapshot.periodDays || includeCalendarUplift !== snapshot.includeCalendarUplift) && (
              <div className={styles.advisorSnapshotNotice}>
                <Clock3 size={15} />
                <span>{translateLabel('advisorText.text283cf25c1d')}{' '}{snapshot.periodDays}{' '}{translateLabel('advisorText.text795f25ca75')}{snapshot.includeCalendarUplift ? translateLabel('advisorText.textc51739b3e3') : translateLabel('advisorText.text17e8ddd038')}{translateLabel('advisorText.textcc113f936c')}</span>
              </div>
            )}

            {snapshot.partialHistory && (
              <div className={styles.advisorSnapshotNotice}>
                <Clock3 size={15} />
                <span>{translateLabel('advisorText.textb3daf7e233')}{' '}{snapshot.effectiveDays}{' '}{translateLabel('advisorText.textaf80727b29')}{' '}{snapshot.effectiveDays}{' '}{translateLabel('advisorText.text94fddc0faa')}</span>
              </div>
            )}

            {snapshot.upcomingEvents?.length > 0 && (
              <div className={styles.advisorCampaignBanner}>
                <div>
                  <CalendarDays size={16} />
                  <span>
                    <strong>{snapshot.upcomingEvents.length}{' '}{translateLabel('advisorText.text37c9612998')}</strong>{' '}
                    {snapshot.upcomingEvents.slice(0, 3).map(ev => `${ev.name} (+${decimal(ev.upliftPct)}%)`).join(', ')}
                    {snapshot.upcomingEvents.length > 3 ? translateLabel('advisorText.text6ede8903b4', { v0: snapshot.upcomingEvents.length - 3 }) : ''}.
                  </span>
                </div>
                <Link to="/merchant/insights/sales-calendar">{translateLabel('advisorText.text63e3c2a876')}{' '}<ArrowUpRight size={14} /></Link>
              </div>
            )}

            {snapshot.summary?.unmappedUnits > 0 && (
              <div className={styles.advisorUnmappedNotice} role="status">
                <AlertTriangle size={16} />
                <span>
                  <strong>{number(snapshot.summary.unmappedUnits)}{' '}{translateLabel('advisorText.text48087645f8')}</strong> · {number(snapshot.summary.unmappedOrderLines)}{' '}{translateLabel('advisorText.text6c164b394e')}{' '}</span>
              </div>
            )}

            {priority && (
              <section className={`${styles.advisorPriority} ${styles.advisorPriorityCompact}`}>
                <div className={styles.advisorPriorityMain}>
                  <div className={styles.advisorPriorityTop}>
                    <span className={`${styles.advisorPriorityLabel} ${priority.suggestedReorderQty > 0 ? '' : styles.advisorPriorityBestSeller}`}>
                      {priority.suggestedReorderQty > 0 ? (
                        <><AlertTriangle size={15} />{' '}{translateLabel('advisorText.textee9e3df7cf')}</>
                      ) : (
                        <><TrendingUp size={15} />{' '}{translateLabel('advisorText.text4be5db61c0')}</>
                      )}
                    </span>
                    <span className={priority.suggestedReorderQty > 0 ? styles.advisorRisk : styles.advisorRiskOk}>
                      <i /> {priority.suggestedReorderQty > 0 ? translateLabel('advisorText.text09a4b34748') : translateLabel('advisorText.text30c860f78f')}
                    </span>
                  </div>
                  <h3>{priority.name}</h3>
                  <div className={styles.advisorEvidence}>
                    <span>{priority.skuCode}</span>
                    <span>{translateLabel('advisorText.text2565425a8d')}{' '}{number(priority.available)} sp</span>
                    {priority.coverDays != null && <span>{translateLabel('advisorText.text6e49a38737')}{decimal(priority.coverDays)}{' '}{translateLabel('advisorText.text8ccdd04078')}</span>}
                  </div>
                </div>
                <div className={styles.advisorPriorityStat}>
                  <span>{translateLabel('advisorText.textfdbc69599c')}</span>
                  <strong className={styles.advisorMetric} data-tone={priority.suggestedReorderQty > 0 ? 'today' : 'success'}>{number(priority.suggestedReorderQty)} <small>sp</small></strong>
                  <button type="button" style={{ fontSize: 12.5 }} onClick={() => setDrawerSkuId(priority.skuId)}>{' '}{translateLabel('advisorText.texte30c937169')}{' '}<ArrowUpRight size={14} />
                  </button>
                </div>
              </section>
            )}

            <section className={styles.fcCard} data-testid="ai-forecast-quality-card">
              <div className={styles.fcHead}>
                <div className={styles.fcHeadTitle}>
                  <Sparkles size={16} aria-hidden="true" />
                  <h3>{t('insights.forecast.cardTitle')}</h3>
                  {forecastSummary?.hasActiveModel && (
                    <>
                      <span className={styles.fcVersionCode}>{forecastSummary.versionNumber}</span>
                      <StatusBadge tone={forecastSummary.stale ? 'warning' : 'success'}>
                        {forecastSummary.stale ? t('insights.forecast.staleBadge') : t('insights.forecast.activeBadge')}
                      </StatusBadge>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  className={styles.advisorSecondaryBtn}
                  disabled={retrainingForecast || generating}
                  onClick={runForecastRetrain}
                >
                  <RefreshCw size={14} className={retrainingForecast ? styles.advisorSpin : ''} />
                  {retrainingForecast ? t('insights.forecast.retraining') : t('insights.forecast.retrainBtn')}
                </button>
              </div>

              {retrainNotice && <p className={styles.fcNotice} role="status">{retrainNotice}</p>}
              {retrainError && <p className={styles.fcError} role="alert">{retrainError}</p>}

              {forecastSummary?.hasActiveModel ? (
                <>
                  {forecastSummary.stale && (
                    <p className={styles.fcNotice} role="status">
                      {t('insights.forecast.staleDesc', { days: forecastSummary.staleThresholdDays ?? 14 })}
                    </p>
                  )}
                  <div className={styles.fcMetrics}>
                    <div className={styles.fcMetric}>
                      <span>{t('insights.forecast.accuracyLabel')}</span>
                      <strong>{forecastSummary.accuracyPct != null ? `${decimal(forecastSummary.accuracyPct)}%` : '—'}</strong>
                      <small>WAPE {forecastSummary.wape != null ? `${decimal(forecastSummary.wape)}%` : '—'}</small>
                    </div>
                    <div className={styles.fcMetric}>
                      <span>{t('insights.forecast.rmseLabel')}</span>
                      <strong>{forecastSummary.rmse != null ? Number(forecastSummary.rmse).toFixed(2) : '—'}</strong>
                      <small>
                        Baseline {forecastSummary.baselineRmse != null ? Number(forecastSummary.baselineRmse).toFixed(2) : '—'}
                        {forecastSummary.rmseImprovementPct != null && Number(forecastSummary.rmseImprovementPct) > 0
                          ? ` · ${t('insights.forecast.improvementBetter', { pct: decimal(forecastSummary.rmseImprovementPct) })}`
                          : ''}
                      </small>
                    </div>
                    <div className={styles.fcMetric}>
                      <span>{t('insights.forecast.maeLabel')}</span>
                      <strong>{forecastSummary.mae != null ? Number(forecastSummary.mae).toFixed(2) : '—'}</strong>
                      <small>{t('insights.forecast.maeUnit')}</small>
                    </div>
                    <div className={styles.fcMetric}>
                      <span>{t('insights.forecast.coverageLabel')}</span>
                      <strong>{number(forecastSummary.skuCount || 0)} SKU</strong>
                      <small>{t('insights.forecast.coverageDetail', { skus: number(forecastSummary.skuCount || 0), days: number(forecastSummary.historyDays || 0) })}</small>
                    </div>
                  </div>

                  {(forecastSummary.backtestSeries?.length > 0 || forecastSummary.featureImportance?.length > 0) && (
                    <div className={styles.fcVisualGrid}>
                      {forecastSummary.backtestSeries?.length > 0 && (
                        <div className={styles.fcSubPanel}>
                          <h4>{t('insights.forecast.backtestTitle')}</h4>
                          <BacktestLineChart
                            series={forecastSummary.backtestSeries}
                            legendActual={t('insights.forecast.legendActual')}
                            legendPredicted={t('insights.forecast.legendPredicted')}
                            legendBaseline={t('insights.forecast.legendBaseline')}
                            ariaLabel={t('insights.forecast.backtestTitle')}
                          />
                        </div>
                      )}
                      {forecastSummary.featureImportance?.length > 0 && (
                        <div className={styles.fcSubPanel}>
                          <h4>{t('insights.forecast.featureImportanceTitle')}</h4>
                          <FeatureImportanceBars items={forecastSummary.featureImportance} locale={locale} />
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className={styles.fcFallbackStrip}>
                  <div>
                    <strong>{t('insights.forecast.noModelTitle')}</strong>
                    <span>{t('insights.forecast.noModelDesc')}</span>
                  </div>
                </div>
              )}
            </section>

            <section className={styles.advCard}>
              <div className={styles.advCardHead}>
                <div>
                  <h3>{translateLabel('advisorText.text722680f054')}{' '}<span className={styles.advisorInventoryCount}>({number(filteredInventoryProducts.length)} SKU)</span></h3>
                  <details className={styles.advisorInventoryGuide}>
                    <summary>{pick('Hướng dẫn', 'Guide')}</summary>
                    <p>{translateLabel('advisorText.text6a0514b78a')}</p>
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
                    aria-label={translateLabel('advisorText.texteebdbc8008')}
                    placeholder={translateLabel('advisorText.texta18ba0e0c0')}
                    value={inventorySearch}
                    onChange={e => { setInventorySearch(e.target.value); setInventoryPage(1) }}
                  />
                </div>
                <div className={styles.advPills}>
                  {[
                    ['ALL', translateLabel('advisorText.texta8f9312756', { v0: products.length })],
                    ['URGENT', translateLabel('advisorText.text260953d78c', { v0: urgentProducts.length })],
                    ['WARNING', translateLabel('advisorText.text884378466f', { v0: warningProducts.length })],
                    ['OK', translateLabel('advisorText.textdb1b1355eb', { v0: products.length - warningProducts.length })],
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
                      <th>{translateLabel('advisorText.text6b82bd6916')}</th>
                      <th className={styles.advNum}>{translateLabel('advisorText.textf180c9a89e')}</th>
                      <th className={styles.advNum}>{translateLabel('advisorText.text70f048432c')}</th>
                      <th className={styles.advNum}>{translateLabel('advisorText.textfad002eea6')}</th>
                      <th className={styles.advNum}>{translateLabel('advisorText.text2fa3b9fc35')}</th>
                      <th className={styles.advNum}>{translateLabel('advisorText.textfdbc69599c')}</th>
                      <th>{translateLabel('advisorText.texte03c1401e3')}</th>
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
                                {product.skuCode}{' '}{translateLabel('advisorText.textb340badfc7')}{' '}{number(product.unitsSold)} sp (SP {number(product.shopeeUnits)} · TT {number(product.tiktokUnits)})
                                {product.appliedEventNames?.length ? ` · +${decimal((product.eventMultiplier - 1) * 100)}% sale` : ''}
                                {product.forecastSource && (
                                  <span
                                    className={`${styles.fcSourceTag} ${product.forecastSource === 'ML_ACTIVE' ? styles.fcSourceMl : styles.fcSourceFallback}`}
                                    title={formatForecastSourceLabel(product)}
                                  >
                                    {product.forecastSource === 'ML_ACTIVE' ? t('insights.forecast.activeBadge') : t('insights.forecast.fallbackBadge')}
                                  </span>
                                )}
                              </span>
                            </div>
                          </td>
                          <td className={styles.advNum}><strong>{number(product.available)}</strong> sp</td>
                          <td className={styles.advNum}>{decimal(product.effectiveVelocity)} sp</td>
                          <td className={styles.advNum} style={{ color: isUrgent ? '#b91c1c' : undefined, fontWeight: isUrgent ? 700 : 500 }}>
                            {product.coverDays != null ? translateLabel('advisorText.text9037f8ff70', { v0: decimal(product.coverDays) }) : '—'}
                          </td>
                          <td className={styles.advNum}>{number(product.reorderPoint)} sp</td>
                          <td className={styles.advNum}>
                            <strong>{needsReorder ? `${number(product.suggestedReorderQty)} sp` : '—'}</strong>
                          </td>
                          <td>
                            {isUrgent ? (
                              <StatusBadge tone="error">{translateLabel('advisorText.text826498ebe1')}{' '}{decimal(Math.abs(product.daysPastLeadTime))}{' '}{translateLabel('advisorText.text8ccdd04078')}</StatusBadge>
                            ) : needsReorder ? (
                              <StatusBadge tone="warning">{translateLabel('advisorText.textb4689e6e32')}</StatusBadge>
                            ) : (
                              <StatusBadge tone="success">{translateLabel('advisorText.texta3b55fa01e')}</StatusBadge>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                    {!filteredInventoryProducts.length && (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: 28, color: 'var(--color-muted-foreground)' }}>{' '}{translateLabel('advisorText.text7595f6b5d1')}{' '}</td>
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
              <h3>{translateLabel('advisorText.text0b137dcf84')}</h3>
              <details className={styles.advisorInventoryGuide}>
                <summary>{pick('Hướng dẫn', 'Guide')}</summary>
                <p>{translateLabel('advisorText.text782bfe10a9')}</p>
              </details>
            </div>
            <div className={styles.advMarginActions}>
              <WorkspaceFilter
                label={translateLabel('advisorText.text7b5499f70b')}
                value={marginPlatform}
                onChange={value => { setMarginPlatform(value); setMarginPage(1) }}
                options={[
                  { value: 'ALL', label: translateLabel('advisorText.textbc9e055e2a'), icon: <><MarketplaceLogo marketplace="shopee" size={16} decorative /><MarketplaceLogo marketplace="tiktok" size={16} decorative /></> },
                  { value: 'SHOPEE', label: 'Shopee', icon: <MarketplaceLogo marketplace="shopee" size={16} decorative /> },
                  { value: 'TIKTOK_SHOP', label: 'TikTok Shop', icon: <MarketplaceLogo marketplace="tiktok" size={16} decorative /> },
                ]}
              />
              <button
                type="button"
                className={styles.advisorSecondaryBtn}
                onClick={() => openChat(translateLabel('advisorText.text1d79458600', { v0: marginDiscount, v1: platformLabel(marginPlatform) }))}
              >
                <MessageCircle size={14} />{' '}{translateLabel('advisorText.text70eeccb499')}{' '}</button>
            </div>
          </div>

          <div className={styles.advDiscountPanel}>
            <div className={styles.advDiscountRow}>
              <div className={styles.advSliderWrap}>
                <span style={{ fontWeight: 700, color: 'var(--color-foreground)', whiteSpace: 'nowrap' }}>{translateLabel('advisorText.text5697d24312')}</span>
                <input
                  aria-label={translateLabel('advisorText.text7e7ece9494')}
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
                    {p === 0 ? translateLabel('advisorText.text70f6ecdea1') : `-${p}%`}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.advFeeStrip}>
              <span className={styles.advFeeChip}>
                <MarketplaceLogo marketplace="shopee" size={14} decorative />{' '}{translateLabel('advisorText.text4ee22ee37a')}{' '}{marginResult ? `${decimal(marginResult.shopeeFeeRatePct)}%` : '—'}
                {marginResult?.shopeeFeeRateSource === 'FINANCE_SNAPSHOTS' ? translateLabel('advisorText.text653373b539') : translateLabel('advisorText.textabb648673a')}
              </span>
              <span className={styles.advFeeChip}>
                <MarketplaceLogo marketplace="tiktok" size={14} decorative />{' '}{translateLabel('advisorText.textb8c846edef')}{' '}{marginResult ? `${decimal(marginResult.tiktokFeeRatePct)}%` : '—'}
                {marginResult?.tiktokFeeRateSource === 'FINANCE_SNAPSHOTS' ? translateLabel('advisorText.text653373b539') : translateLabel('advisorText.textabb648673a')}
              </span>
              <label className={styles.advCustomFee}>
                <span>{translateLabel('advisorText.textb5799e16c5')}</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  placeholder={translateLabel('advisorText.text31dcad619d')}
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
                aria-label={translateLabel('advisorText.texta5de526ae2')}
                placeholder={translateLabel('advisorText.textbd6e3d682e')}
                value={marginSearch}
                onChange={e => { setMarginSearch(e.target.value); setMarginPage(1) }}
              />
            </div>
            <WorkspaceFilter
              label={translateLabel('advisorText.text0647ad4f37')}
              value={marginStatusFilter}
              onChange={value => { setMarginStatusFilter(value); setMarginPage(1) }}
              options={[
                { value: 'ALL', label: translateLabel('advisorText.textf57cf309e9', { v0: marginResult?.items?.length || 0 }) },
                { value: 'LOSS_RISK', label: translateLabel('advisorText.text836dc9fc02', { v0: marginResult?.lossRiskCount || 0 }) },
                { value: 'LOW_MARGIN', label: translateLabel('advisorText.text2e83c08ca2', { v0: marginResult?.lowMarginCount || 0 }) },
                { value: 'SAFE', label: translateLabel('advisorText.textc873a178a5', { v0: marginResult?.safeCount || 0 }) },
                { value: 'MISSING_COST_PRICE', label: translateLabel('advisorText.texta34b487df6', { v0: marginResult?.missingCostCount || 0 }) },
              ]}
            />
          </div>

          {marginError && <p className={styles.advisorLookupError} role="alert">{marginError}</p>}

          <div className={styles.advTableWrap}>
            <table className={styles.advTable}>
              <thead>
                <tr>
                  <th>{translateLabel('advisorText.text6b82bd6916')}</th>
                  <th className={styles.advNum}>{translateLabel('advisorText.text178a957a01')}</th>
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
                  <th className={styles.advNum}>{translateLabel('advisorText.text8ea3a8165c')}</th>
                  <th>{translateLabel('advisorText.textd0170783fe')}</th>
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
                            {isUnmappedBoth ? translateLabel('advisorText.text1a988ec83c', { v0: currency(item.basePrice) }) : ''}
                          </span>
                        </div>
                      </td>
                      <td className={styles.advNum}>
                        <div className={styles.advInlineCost}>
                          <input
                            aria-label={translateLabel('advisorText.text0567d48b81', { v0: item.skuCode })}
                            type="number"
                            min={0}
                            step={1000}
                            placeholder={translateLabel('advisorText.textafa2bbfa8c')}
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
                            <span className={styles.advChannelSub}>{' '}{translateLabel('advisorText.text82458d31cf')}{' '}{currency(item.discountedPrice)} → <strong style={{ color: meta.color }}>{item.netProfitPerUnit != null ? `${currency(item.netProfitPerUnit)} (${decimal(item.netMarginPct)}%)` : '—'}</strong>
                            </span>
                          ) : (
                            <ChannelMarginCell detail={item.shopee} />
                          )}
                        </td>
                      )}
                      {(marginPlatform === 'ALL' || marginPlatform === 'TIKTOK_SHOP') && (
                        <td>
                          {isUnmappedBoth && marginPlatform === 'ALL' ? (
                            <StatusBadge tone="warning">{translateLabel('advisorText.textfc7b0380fd')}</StatusBadge>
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
                    <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--color-muted-foreground)' }}>{' '}{translateLabel('advisorText.textf99b5d2e5e')}{' '}</td>
                  </tr>
                )}
                {marginLoading && !marginResult && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--color-muted-foreground)' }}>{' '}{translateLabel('advisorText.text7e04acf114')}{' '}</td>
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
                <span>{translateLabel('advisorText.text4f365c6298')}</span>
                <WorkspaceFilter label={translateLabel('advisorText.text4f365c6298')} value={selectedEventKey || '__CUSTOM__'}
                  onChange={value => applyCalendarEventToSimulator(value === '__CUSTOM__' ? '' : value, false)}
                  options={[
                    { value: '__CUSTOM__', label: translateLabel('advisorText.text30d9714055') },
                    ...calendarEvents.map(ev => ({ value: ev.eventKey, label: `${ev.name} (${platformLabel(ev.platform)} · +${decimal(ev.effectiveUpliftPct ?? ev.prediction?.predictedUpliftPct)}%)` })),
                  ]} />
              </div>
              <div className={styles.advScenarioField}>
                <span>{translateLabel('advisorText.textb6f96ec204')}</span>
                <WorkspaceFilter label={translateLabel('advisorText.textb6f96ec204')} value={whatIfPlatform} onChange={setWhatIfPlatform}
                  options={[
                    { value: 'BOTH', label: translateLabel('advisorText.textde956a1e2b'), icon: <><MarketplaceLogo marketplace="shopee" size={16} decorative /><MarketplaceLogo marketplace="tiktok" size={16} decorative /></> },
                    { value: 'SHOPEE', label: 'Shopee', icon: <MarketplaceLogo marketplace="shopee" size={16} decorative /> },
                    { value: 'TIKTOK_SHOP', label: 'TikTok Shop', icon: <MarketplaceLogo marketplace="tiktok" size={16} decorative /> },
                  ]} />
              </div>
              <div className={styles.advScenarioField}>
                <span>{translateLabel('advisorText.text170c983398')}</span>
                <WorkspaceFilter label={translateLabel('advisorText.text170c983398')} value={whatIfSkuId || '__TOP__'}
                  onChange={value => setWhatIfSkuId(value === '__TOP__' ? '' : value)}
                  options={[
                    { value: '__TOP__', label: translateLabel('advisorText.text481eb16c9a') },
                    ...products.map(product => ({ value: String(product.skuId), label: `${product.skuCode} · ${product.name}` })),
                  ]} />
              </div>
            </div>

            <div className={styles.advScenarioNumbers}>
              <label className={styles.advScenarioField}>{' '}{translateLabel('advisorText.text59a7596aeb')}{' '}<input
                  type="number"
                  min={0}
                  max={500}
                  step={5}
                  value={whatIfUplift}
                  onChange={e => setWhatIfUplift(e.target.value)}
                />
              </label>
              <label className={styles.advScenarioField}>{' '}{translateLabel('advisorText.text861517506a')}{' '}<input
                  type="number"
                  min={1}
                  max={30}
                  value={whatIfDays}
                  onChange={e => setWhatIfDays(e.target.value)}
                />
              </label>
              <label className={styles.advScenarioField}>{' '}{translateLabel('advisorText.text58daf07d0f')}{' '}<input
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
                <Sparkles size={15} /> {whatIfLoading ? translateLabel('advisorText.text9545b8724f') : translateLabel('advisorText.text7a74ee1cb2')}
              </button>
              <button
                type="button"
                className={styles.advisorSecondaryBtn}
                onClick={() => openChat(
                  translateLabel('advisorText.text1528ee18c0', { v0: selectedCalEvent ? `"${selectedCalEvent.name}"` : 'tùy chỉnh', v1: platformLabel(whatIfPlatform), v2: whatIfDays, v3: whatIfUplift, v4: whatIfDiscount })
                )}
              >
                <MessageCircle size={14} />{' '}{translateLabel('advisorText.text91dd521cc1')}{' '}</button>
            </div>

            {selectedCalEvent?.prediction && (
              <p style={{ margin: 0, fontSize: 12, color: 'var(--color-muted-foreground)' }}>{' '}{translateLabel('advisorText.texte3c53a11c4')}{' '}<strong>{selectedCalEvent.name}</strong>: +{decimal(selectedCalEvent.effectiveUpliftPct ?? selectedCalEvent.prediction.predictedUpliftPct)}%
                {selectedCalEvent.prediction.sampleEventCount > 0 ? translateLabel('advisorText.text7be5eff432', { v0: selectedCalEvent.prediction.sampleEventCount }) : ''}.
              </p>
            )}
          </form>

          {whatIfError && <p className={styles.advisorLookupError} role="alert">{whatIfError}</p>}

          {whatIfResult && (
            <div style={{ display: 'grid', gap: 14 }}>
              <div className={styles.advKpiGrid}>
                <article className={`${styles.advKpiCard} ${whatIfResult.stockoutRiskCount > 0 ? styles.advKpiWarn : ''}`}>
                  <span>{translateLabel('advisorText.text088e6918c1')}</span>
                  <strong className={styles.advisorMetric} data-tone={whatIfResult.stockoutRiskCount > 0 ? 'error' : 'success'}>{number(whatIfResult.stockoutRiskCount)} SKU</strong>
                  <small>{platformLabel(whatIfResult.platform)} · {whatIfResult.campaignDays}{' '}{translateLabel('advisorText.text6a5106c352')}{decimal(whatIfResult.upliftPct)}%</small>
                </article>
                <article className={styles.advKpiCard}>
                  <span>{translateLabel('advisorText.text537e2d8aad')}</span>
                  <strong className={styles.advisorMetric} data-tone="today">+{number(whatIfResult.totalExtraReorderUnits)} sp</strong>
                  <small>{whatIfResult.estimatedExtraCapital > 0 ? translateLabel('advisorText.text2497591e8f', { v0: currency(whatIfResult.estimatedExtraCapital) }) : translateLabel('advisorText.text245b33f947')}</small>
                </article>
                <article className={styles.advKpiCard}>
                  <span>{translateLabel('advisorText.textc1bafa96b7')}</span>
                  <strong className={styles.advisorMetric} data-tone="processing">{decimal(whatIfResult.shopeeFeeRatePct)}%</strong>
                  <small>{translateLabel('advisorText.text1e61a2ebf1')}{decimal(whatIfResult.discountPercent)}%</small>
                </article>
                <article className={styles.advKpiCard}>
                  <span>{translateLabel('advisorText.text7cff9fcd2d')}</span>
                  <strong className={styles.advisorMetric} data-tone="processing">{decimal(whatIfResult.tiktokFeeRatePct)}%</strong>
                  <small>{translateLabel('advisorText.text6697906152')}</small>
                </article>
              </div>

              <div className={styles.advTableWrap}>
                <table className={styles.advTable}>
                  <thead>
                    <tr>
                      <th>{translateLabel('advisorText.text6b82bd6916')}</th>
                      <th className={styles.advNum}>{translateLabel('advisorText.text6e12c8c985')}</th>
                      <th className={styles.advNum}>{translateLabel('advisorText.text2da97e9d22')}</th>
                      <th className={styles.advNum}>{translateLabel('advisorText.textdc17dde4a2')}</th>
                      <th className={styles.advNum}>{translateLabel('advisorText.textf53e5f11ee')}</th>
                      <th>{translateLabel('advisorText.texte03c1401e3')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedWhatIfItems.map(item => (
                      <tr key={item.skuId}>
                        <td>
                          <div className={styles.advSkuCell}>
                            <strong>{item.name}</strong>
                            <span>{item.skuCode}{' '}{translateLabel('advisorText.text60c1f47509')}{' '}{number(item.available)} sp ({decimal(item.baselineVelocity)} → {decimal(item.simulatedCampaignVelocity)}{' '}{translateLabel('advisorText.text86da403c9e')}</span>
                          </div>
                        </td>
                        <td className={styles.advNum}><strong>{number(item.projectedCampaignUnits)}</strong> sp</td>
                        <td className={styles.advNum}>
                          {decimal(item.baselineCoverDays)} → <strong>{decimal(item.simulatedCoverDays)}{' '}{translateLabel('advisorText.text8ccdd04078')}</strong>
                          {item.projectedStockoutDate && (
                            <div className={styles.advChannelSub}>{translateLabel('advisorText.textc17fd077de')}{' '}{new Date(`${item.projectedStockoutDate}T00:00:00`).toLocaleDateString('vi-VN')}</div>
                          )}
                        </td>
                        <td className={styles.advNum}><strong>+{number(item.extraReorderUnits)} sp</strong></td>
                        <td className={styles.advNum}>
                          <strong>{currency(item.estimatedCampaignRevenue)}</strong>
                          <div className={styles.advChannelSub} style={{ color: item.estimatedCampaignNetProfit != null && Number(item.estimatedCampaignNetProfit) < 0 ? '#b91c1c' : '#166534' }}>
                            {item.estimatedCampaignNetProfit != null ? translateLabel('advisorText.text6f34cde4f6', { v0: currency(item.estimatedCampaignNetProfit) }) : translateLabel('advisorText.text8bdb4d2543')}
                          </div>
                        </td>
                        <td>
                          <StatusBadge tone={item.willStockoutDuringCampaign ? 'error' : 'success'}>
                            {item.willStockoutDuringCampaign ? translateLabel('advisorText.text8f42300461') : translateLabel('advisorText.text79bdff172a')}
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
          <DialogContent className={`${styles.advDrawer} top-0 right-0 left-auto translate-x-0 translate-y-0`} showCloseButton={false}
            onOpenAutoFocus={() => { drawerFocusRef.current = document.activeElement; drawerTransitionRef.current = false }}
            onCloseAutoFocus={event => { event.preventDefault(); if (!drawerTransitionRef.current) drawerFocusRef.current?.focus() }}>
            <header className={styles.advDrawerHead}>
              <div>
                <span className={styles.advDrawerEyebrow}>{translateLabel('advisorText.text8515b64e4e')}</span>
                <DialogTitle asChild><h2>{drawerSku.name}</h2></DialogTitle>
                <DialogDescription>{drawerSku.skuCode} · {snapshot?.effectiveDays}{' '}{translateLabel('advisorText.text9d34b27c68')}</DialogDescription>
              </div>
              <button type="button" className={styles.advisorCloseButton} aria-label={translateLabel('advisorText.texteb3bf0ae69')} onClick={() => setDrawerSkuId(null)}><X size={18} /></button>
            </header>
            <div className={styles.advDrawerBody}>
              <div className={styles.advDrawerGrid}>
                <div className={styles.advDrawerStat}>
                  <span>{translateLabel('advisorText.textf180c9a89e')}</span>
                  <strong className={styles.advisorMetric} data-tone="today">{number(drawerSku.available)} sp</strong>
                </div>
                <div className={styles.advDrawerStat}>
                  <span>{translateLabel('advisorText.text157f2d07b2')}</span>
                  <strong className={styles.advisorMetric} data-tone="processing">{decimal(drawerSku.effectiveVelocity)}{' '}{translateLabel('advisorText.textb6a6301966')}</strong>
                </div>
                <div className={styles.advDrawerStat}>
                  <span>{translateLabel('advisorText.text9868f824bd')}</span>
                  <strong className={styles.advisorMetric} data-tone={drawerSku.coverDays == null ? undefined : drawerSku.coverDays < drawerSku.leadTimeDays ? 'error' : 'success'}>{decimal(drawerSku.coverDays)}{' '}{translateLabel('advisorText.text8ccdd04078')}</strong>
                </div>
                <div className={styles.advDrawerStat}>
                  <span>{translateLabel('advisorText.textfdbc69599c')}</span>
                  <strong className={styles.advisorMetric} data-tone={drawerSku.suggestedReorderQty > 0 ? 'today' : 'success'}>{number(drawerSku.suggestedReorderQty)} sp</strong>
                </div>
              </div>

              <div className={styles.advDrawerSection}>
                <div className={styles.fcDrawerChartHead}>
                  <h3>{t('insights.forecast.drawerChartTitle')}</h3>
                  <div className={styles.fcHorizonPills} role="group" aria-label={t('insights.forecast.drawerChartTitle')}>
                    {[7, 14, 30, 60].map(d => (
                      <button
                        key={d}
                        type="button"
                        className={`${styles.fcHorizonPill} ${skuForecastDays === d ? styles.fcHorizonPillActive : ''}`}
                        onClick={() => setSkuForecastDays(d)}
                      >
                        {t('insights.forecast.daysShort', { days: d })}
                      </button>
                    ))}
                  </div>
                </div>
                {skuForecastLoading ? (
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--color-muted-foreground)' }}>{t('insights.common.loadingDots')}</p>
                ) : skuForecastPoints.length > 0 ? (
                  <SkuDailyForecastChart
                    points={skuForecastPoints}
                    leadTimeDays={drawerSku.leadTimeDays}
                    ariaLabel={t('insights.forecast.drawerChartTitle')}
                  />
                ) : (
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--color-muted-foreground)' }}>{t('insights.forecast.drawerNoCurve')}</p>
                )}
              </div>

              <div className={styles.advDrawerSection}>
                <h3>{translateLabel('advisorText.text2cd171545b')}</h3>
                <div className={styles.advFormulaList}>
                  <div><span>{t('insights.forecast.drawerSourceLabel')}</span><strong>{formatForecastSourceLabel(drawerSku)}</strong></div>
                  {drawerSku.forecastLeadTimeDemand != null && (
                    <div><span>{t('insights.forecast.drawerLeadDemandLabel', { days: drawerSku.leadTimeDays })}</span><strong>{number(drawerSku.forecastLeadTimeDemand)} sp</strong></div>
                  )}
                  <div><span>{translateLabel('advisorText.text8f02446da9')}</span><strong>{number(drawerSku.onHand)} − {number(drawerSku.reserved)} = {number(drawerSku.available)} sp</strong></div>
                  <div><span className={styles.advDrawerChannels}><MarketplaceLogo marketplace="shopee" size={14} decorative /> Shopee / <MarketplaceLogo marketplace="tiktok" size={14} decorative /> TikTok</span><strong>{number(drawerSku.shopeeUnits)} sp · {number(drawerSku.tiktokUnits)} sp</strong></div>
                  <div><span>{translateLabel('advisorText.text52b1b1159b')}</span><strong>{drawerSku.eventMultiplier > 1.001 ? `${decimal(drawerSku.eventMultiplier)}x (${drawerSku.appliedEventNames?.join(', ')})` : translateLabel('advisorText.textc97f2eaa25')}</strong></div>
                  <div><span>{translateLabel('advisorText.textbfcafdc4e7')}{drawerSku.leadTimeDays}{' '}{translateLabel('advisorText.textf2e5858a8c')}</span><strong>{number(Math.ceil(drawerSku.effectiveVelocity * drawerSku.leadTimeDays))} sp</strong></div>
                  <div><span>{translateLabel('advisorText.text5306ee2859')}</span><strong>{number(drawerSku.resolvedSafetyUnits)} sp</strong></div>
                  <div><span>{translateLabel('advisorText.texte925db533e')}</span><strong>{number(drawerSku.reorderPoint)} sp</strong></div>
                  <div><span>{translateLabel('advisorText.text1c24b74545')}</span><strong>{number(drawerSku.shortage)} sp</strong></div>
                  <div><span>{' '}{translateLabel('advisorText.text157d3fb474')}{' '}</span><strong>{number(drawerSku.moq)} sp</strong></div>
                  <div><span>{translateLabel('advisorText.textb76ed6a7aa')}</span><strong>{translateLabel(CONFIG_SOURCE_LABELS[drawerSku.configSource] || drawerSku.configSource)}</strong></div>
                </div>
              </div>

            </div>
            <footer className={styles.advDrawerActions}>
              <button type="button" className={styles.advisorGenerateButton} onClick={() => { const id = drawerSku.skuId; drawerTransitionRef.current = true; setDrawerSkuId(null); openPlanningModal(id) }}>
                <Settings2 size={14} />{' '}{translateLabel('advisorText.texta4e267e0da')}{' '}</button>
              <button
                type="button"
                className={styles.advisorSecondaryBtn}
                onClick={() => {
                  const code = drawerSku.skuCode
                  const name = drawerSku.name
                  drawerTransitionRef.current = true
                  setDrawerSkuId(null)
                  openChat(translateLabel('advisorText.text9a9e9edcdf', { v0: code, v1: name }))
                }}
              >
                <MessageCircle size={14} />{' '}{translateLabel('advisorText.text91dd521cc1')}{' '}</button>
            </footer>
          </DialogContent>
        </Dialog>
      )}

      {/* ==================== PLANNING CONFIG MODAL ==================== */}
      <Dialog open={planningModalOpen} onOpenChange={setPlanningModalOpen}>
        <DialogContent className={`${styles.planningDialog} ${underline.fields}`} showCloseButton={false}
          onCloseAutoFocus={event => { event.preventDefault(); (planningFocusRef.current?.isConnected ? planningFocusRef.current : planningLauncherRef.current)?.focus() }}>
          <header className={styles.planningHeader}>
            <div>
              <DialogTitle asChild><h2>{translateLabel('advisorText.textd32f851d4e')}</h2></DialogTitle>
              <DialogDescription className="sr-only">{translateLabel('advisorText.text7c8b235553')}</DialogDescription>
              <details className={styles.advisorInventoryGuide}>
                <summary>{pick('Hướng dẫn', 'Guide')}</summary>
                <p>{translateLabel('advisorText.textbda6dbdc8f')}</p>
              </details>
            </div>
            <button type="button" className={styles.advisorCloseButton} aria-label={translateLabel('advisorText.text4ad86ea14e')} onClick={() => setPlanningModalOpen(false)}><X size={18} /></button>
          </header>
          <form onSubmit={savePlanningConfig} className={styles.planningForm}>
            <div className={styles.planningFields}>
              <div className={styles.planningField}>
                <span>{translateLabel('advisorText.texte5c43aff29')}</span>
                <WorkspaceFilter label={translateLabel('advisorText.text02509cafb3')} value={configTarget}
                  onChange={value => { setConfigTarget(value); setConfigMessage(''); setConfigError(''); hydrateConfigForm(value, planningConfigs) }}
                  options={[
                    { value: 'default', label: translateLabel('advisorText.texta0e54ad7fb') },
                    ...products.map(product => ({ value: String(product.skuId), label: `${product.skuCode} · ${product.name}` })),
                  ]} />
              </div>
              <div className={styles.planningGrid}>
                <label className={styles.planningField}>{' '}{translateLabel('advisorText.textbabb85bfe4')}{' '}<input type="number" min={0} max={365} required value={configForm.leadTimeDays} onChange={e => setConfigForm(f => ({ ...f, leadTimeDays: e.target.value }))} />
                </label>
                <label className={styles.planningField}>{' '}{translateLabel('advisorText.text04f0e06114')}{' '}<input type="number" min={0} max={365} required value={configForm.safetyStockDays} onChange={e => setConfigForm(f => ({ ...f, safetyStockDays: e.target.value }))} />
                </label>
                <label className={styles.planningField}>
                  <span>{translateLabel('advisorText.textef7f9033e0')}</span>
                  <input type="number" min={0} placeholder={translateLabel('advisorText.textf1e0f5b4e9')} value={configForm.safetyStockUnits} onChange={e => setConfigForm(f => ({ ...f, safetyStockUnits: e.target.value }))} />
                </label>
                <label className={styles.planningField}>{' '}{translateLabel('advisorText.text157d3fb474')}{' '}<input type="number" min={1} max={100000} required value={configForm.moq} onChange={e => setConfigForm(f => ({ ...f, moq: e.target.value }))} />
                </label>
              </div>
              {configTarget !== 'default' && (
                <label className={styles.planningField}>{' '}{translateLabel('advisorText.text8e7a247eee')}{' '}<input type="number" min={0} step={1000} placeholder={translateLabel('advisorText.text8bdb4d2543')} value={configForm.costPrice} onChange={e => setConfigForm(f => ({ ...f, costPrice: e.target.value }))} />
                </label>
              )}
              {configError && <p className={styles.advisorLookupError} role="alert">{configError}</p>}
              {configMessage && <p className={styles.planningSaved} role="status">{configMessage}</p>}
            </div>
            <footer className={styles.planningActions}>
              <button type="submit" className={styles.advisorGenerateButton} disabled={savingConfig}>{savingConfig ? translateLabel('advisorText.text063670e1bf') : translateLabel('advisorText.text998ca3e3bc')}</button>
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
