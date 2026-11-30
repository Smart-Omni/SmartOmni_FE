import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowUpRight, Boxes, CalendarDays, Check, ChevronDown, Clock3, History, Lightbulb, Lock, MessageCircle, Plus, RefreshCw, Send, Settings2, ShieldCheck, ShoppingBag, Sparkles, Trash2, TrendingUp, X } from 'lucide-react'
import { insightsApi } from '@/services/api/insights'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import styles from './InsightsDemo.module.css'

const number = value => new Intl.NumberFormat('vi-VN').format(Math.round(Number(value || 0)))
const decimal = value => (value == null ? '—' : Number(value).toFixed(1).replace('.', ','))
const currency = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value || 0))

const CONFIG_SOURCE_LABELS = {
  SKU: 'Riêng SKU',
  TENANT_DEFAULT: 'Mặc định shop',
  SYSTEM_DEFAULT: 'Mặc định hệ thống',
}

function conversationDate(date) {
  return date ? new Date(date).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }) : ''
}

function formatContextMeta(meta) {
  if (!meta || typeof meta !== 'object') return ''
  const parts = []
  if (meta.snapshotPeriodDays) parts.push(`Snapshot ${meta.snapshotPeriodDays} ngày`)
  if (meta.upcomingEventCount > 0) parts.push(`${meta.upcomingEventCount} sự kiện sắp tới`)
  if (meta.model) parts.push(meta.model)
  return parts.join(' · ')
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

export default function ApiInsights() {
  const [snapshot, setSnapshot] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [proRequired, setProRequired] = useState(false)
  const [period, setPeriod] = useState('7')
  const [includeCalendarUplift, setIncludeCalendarUplift] = useState(true)
  const [historyError, setHistoryError] = useState(null)
  const [expandedSku, setExpandedSku] = useState('')
  const [skuQuery, setSkuQuery] = useState('')
  const [skuLookup, setSkuLookup] = useState(null)
  const [skuLookupError, setSkuLookupError] = useState('')
  const [generating, setGenerating] = useState(false)

  // Planning config modal state
  const [planningModalOpen, setPlanningModalOpen] = useState(false)
  const [planningConfigs, setPlanningConfigs] = useState(null)
  const [configTarget, setConfigTarget] = useState('default') // 'default' or skuId string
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

  // Pre-sale margin guardrail state (Phase 2)
  const [marginSkuId, setMarginSkuId] = useState('')
  const [marginDiscount, setMarginDiscount] = useState('15')
  const [marginLoading, setMarginLoading] = useState(false)
  const [marginError, setMarginError] = useState('')
  const [marginResult, setMarginResult] = useState(null)

  // Interactive "What-If" campaign simulator state
  const [whatIfSkuId, setWhatIfSkuId] = useState('')
  const [whatIfUplift, setWhatIfUplift] = useState('80')
  const [whatIfDays, setWhatIfDays] = useState('3')
  const [whatIfDiscount, setWhatIfDiscount] = useState('15')
  const [whatIfLoading, setWhatIfLoading] = useState(false)
  const [whatIfError, setWhatIfError] = useState('')
  const [whatIfResult, setWhatIfResult] = useState(null)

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

  const products = useMemo(() => snapshot?.products || [], [snapshot])
  const priority = products[0] || null
  const warningProducts = useMemo(() => products.filter(product => product.suggestedReorderQty > 0), [products])
  const riskCount = warningProducts.length

  useEffect(() => {
    if (chatOpen) chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [chatMessages, chatOpen, sendingChat])

  const loadInitialData = useCallback(async (signal) => {
    setLoading(true)
    setLoadError('')
    try {
      const [latest, configs] = await Promise.all([
        insightsApi.advisor.latestSnapshot(signal),
        insightsApi.advisor.planningConfigs(signal),
      ])
      setProRequired(false)
      setPlanningConfigs(configs)
      if (latest) {
        setSnapshot(latest)
        setPeriod(String(latest.periodDays || 7))
        setIncludeCalendarUplift(Boolean(latest.includeCalendarUplift))
        setExpandedSku(latest.products?.[0]?.skuCode || '')
      } else {
        setSnapshot(null)
      }
    } catch (error) {
      if (isCanceled(error)) return
      if (isProGateError(error)) {
        setProRequired(true)
      } else {
        setLoadError(error?.message || 'Không thể tải dữ liệu AI Advisor.')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    loadInitialData(controller.signal)
    return () => controller.abort()
  }, [loadInitialData])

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
        setExpandedSku(result.products?.[0]?.skuCode || '')
        setSkuLookup(null)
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

  function hydrateConfigForm(target, configsData) {
    const data = configsData || planningConfigs
    if (target === 'default') {
      const def = data?.tenantDefault
      setConfigForm({
        leadTimeDays: String(def?.leadTimeDays ?? 7),
        safetyStockDays: String(def?.safetyStockDays ?? 3),
        safetyStockUnits: def?.safetyStockUnits != null ? String(def.safetyStockUnits) : '',
        moq: String(def?.moq ?? 1),
        costPrice: def?.costPrice != null ? String(def.costPrice) : '',
      })
    } else {
      const skuId = Number(target)
      const override = data?.skuOverrides?.find(c => c.skuId === skuId)
      const skuRow = products.find(p => p.skuId === skuId)
      const fallback = override || skuRow || data?.tenantDefault
      setConfigForm({
        leadTimeDays: String(fallback?.leadTimeDays ?? 7),
        safetyStockDays: String(fallback?.safetyStockDays ?? 3),
        safetyStockUnits: fallback?.safetyStockUnits != null ? String(fallback.safetyStockUnits) : '',
        moq: String(fallback?.moq ?? 1),
        costPrice: fallback?.costPrice != null ? String(fallback.costPrice) : '',
      })
    }
  }

  function openPlanningModal(target = 'default') {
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
        costPrice: configForm.costPrice.trim() === '' ? null : Number(configForm.costPrice),
      }
      if (configTarget === 'default') {
        await insightsApi.advisor.updateDefaultPlanningConfig(payload)
      } else {
        await insightsApi.advisor.updateSkuPlanningConfig(Number(configTarget), payload)
      }
      const refreshed = await insightsApi.advisor.planningConfigs()
      setPlanningConfigs(refreshed)
      setConfigMessage('Đã lưu tham số nhập hàng. Tạo phân tích mới để áp dụng ngay vào đề xuất.')
    } catch (error) {
      setConfigError(error?.message || 'Không thể lưu tham số nhập hàng.')
    } finally {
      setSavingConfig(false)
    }
  }

  function findSku(event) {
    event.preventDefault()
    const query = skuQuery.trim().toLocaleLowerCase('vi')
    const result = products.find(product => product.skuCode.toLocaleLowerCase('vi') === query)
      || products.find(product => product.skuCode.toLocaleLowerCase('vi').includes(query) || product.name.toLocaleLowerCase('vi').includes(query))
    setSkuLookup(result || null)
    setSkuLookupError(result ? '' : `Không tìm thấy SKU hoặc sản phẩm phù hợp với “${skuQuery.trim()}”.`)
  }

  async function runMarginCheck(event) {
    event.preventDefault()
    setMarginLoading(true)
    setMarginError('')
    try {
      const res = await insightsApi.advisor.marginCheck({
        skuId: marginSkuId ? Number(marginSkuId) : null,
        discountPercent: Number(marginDiscount || 0),
      })
      setMarginResult(res)
    } catch (error) {
      setMarginError(error?.message || 'Không thể kiểm tra biên lợi nhuận.')
    } finally {
      setMarginLoading(false)
    }
  }

  async function runWhatIfSimulation(event) {
    event.preventDefault()
    setWhatIfLoading(true)
    setWhatIfError('')
    try {
      const res = await insightsApi.advisor.whatIf({
        skuId: whatIfSkuId ? Number(whatIfSkuId) : null,
        periodDays: Number(snapshot?.periodDays || period || 7),
        upliftPct: Number(whatIfUplift || 0),
        campaignDays: Number(whatIfDays || 1),
        discountPercent: Number(whatIfDiscount || 0),
      })
      setWhatIfResult(res)
    } catch (error) {
      setWhatIfError(error?.message || 'Không thể chạy giả lập kịch bản sale.')
    } finally {
      setWhatIfLoading(false)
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

  async function openChat() {
    setChatOpen(true)
    setChatError('')
    setLoadingConversations(true)
    try {
      const list = await insightsApi.advisor.listConversations()
      const items = Array.isArray(list) ? list : []
      setConversations(items)
      if (items.length > 0) {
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
        setChatError('AI Advisor chưa được cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập khóa Gemini API và thử lại.')
      } else if (error?.status === 429 || error?.code === 'AI_LLM_RATE_LIMITED') {
        setChatError('AI Advisor tạm thời chạm giới hạn tốc độ Gemini. Vui lòng chờ ít phút rồi gửi lại.')
      } else {
        setChatError(error?.message || 'Không thể gửi tin nhắn tới AI Advisor.')
      }
    } finally {
      setSendingChat(false)
    }
  }

  if (proRequired) {
    return (
      <div className={`${styles.page} ${styles.advisorPage}`}>
        <div className={styles.pageHeading}>
          <div>
            <span className={styles.eyebrow}><Sparkles size={14} /> AI ADVISOR</span>
            <h2>Ưu tiên đúng sản phẩm, đúng thời điểm.</h2>
            <p>Phân tích tồn kho đa sàn, tác động Lịch sale và trợ lý AI Advisor dành riêng cho gói SmartOmni Pro.</p>
          </div>
        </div>
        <section className={styles.advisorProGate} role="region" aria-label="Yêu cầu gói SmartOmni Pro">
          <span><Lock size={24} /></span>
          <h3>Tính năng dành cho gói SmartOmni Pro</h3>
          <p>Nâng cấp lên SmartOmni Pro để mở khóa phân tích tốc độ bán theo kỳ, cảnh báo cạn hàng theo Lịch sale và trò chuyện trực tiếp cùng AI Advisor.</p>
          <Link to="/merchant/billing">Nâng cấp gói SmartOmni Pro <ArrowUpRight size={16} /></Link>
        </section>
      </div>
    )
  }

  return <div className={`${styles.page} ${styles.advisorPage}`}>
    <div className={styles.pageHeading}>
      <div>
        <span className={styles.eyebrow}><Sparkles size={14} /> AI ADVISOR</span>
        <h2>Ưu tiên đúng sản phẩm, đúng thời điểm.</h2>
        <p>Tạo báo cáo từ đơn hàng và tồn kho dùng chung SmartOmni; lần mở sau sẽ hiển thị bản phân tích đã lưu gần nhất.</p>
      </div>
    </div>

    <div className={styles.advisorToolbar}>
      <label className={styles.advisorSelect}>
        <span>Kỳ tính tốc độ bán</span>
        <select aria-label="Kỳ tính tốc độ bán" value={period} onChange={event => { setPeriod(event.target.value); setHistoryError(null) }}>
          <optgroup label="Ngắn hạn">
            <option value="7">7 ngày gần nhất</option>
            <option value="30">30 ngày gần nhất</option>
          </optgroup>
          <optgroup label="Trung hạn">
            <option value="60">60 ngày gần nhất</option>
            <option value="90">90 ngày gần nhất</option>
            <option value="180">180 ngày gần nhất</option>
          </optgroup>
          <optgroup label="Theo mùa & xu hướng dài hạn">
            <option value="365">365 ngày · 1 năm</option>
            <option value="730">730 ngày · 2 năm</option>
            <option value="1095">1.095 ngày · 3 năm</option>
          </optgroup>
        </select>
        <ChevronDown size={15} />
      </label>

      <label className={styles.advisorUpliftToggle}>
        <input
          type="checkbox"
          checked={includeCalendarUplift}
          onChange={event => setIncludeCalendarUplift(event.target.checked)}
        />
        <span>Tính cả tác động Lịch sale sắp tới</span>
      </label>

      <button type="button" className={styles.advisorGenerateButton} disabled={generating || loading} onClick={generateSnapshot}>
        <RefreshCw size={15} className={generating ? styles.advisorSpin : ''} />
        {generating ? 'Đang phân tích...' : snapshot ? 'Tạo phân tích mới' : 'Tạo phân tích'}
      </button>

      <button type="button" className={styles.advisorSecondaryBtn} onClick={() => openPlanningModal('default')}>
        <Settings2 size={15} /> Tham số nhập hàng
      </button>

      {snapshot
        ? <span className={styles.advisorUpdated}><Clock3 size={14} /> Đã lưu · {new Date(snapshot.generatedAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}</span>
        : <span className={styles.advisorUpdated}>{loading ? 'Đang tải bản phân tích...' : 'Chưa có bản phân tích được lưu'}</span>}
    </div>

    {loadError && <div className={styles.advisorHistoryError} role="alert"><AlertTriangle size={19} /><div><strong>Không thể tải dữ liệu AI Advisor</strong><p>{loadError}</p></div></div>}

    {historyError && (
      <div className={styles.advisorHistoryError} role="alert">
        <AlertTriangle size={19} />
        <div>
          <strong>Không đủ dữ liệu đơn hàng cho kỳ {number(historyError.periodDays)} ngày</strong>
          <p>Gian hàng hiện có {number(historyError.availableHistoryDays)} ngày lịch sử đơn hàng hợp lệ. Hãy chọn kỳ ngắn hơn hoặc đồng bộ thêm đơn hàng trước khi tính tốc độ bán cho kỳ này.</p>
          <code>{historyError.code}</code>
        </div>
      </div>
    )}

    {!loading && !snapshot ? (
      <section className={styles.advisorSnapshotEmpty}>
        <span><Sparkles size={22} /></span>
        <h3>Chưa có báo cáo phân tích</h3>
        <p>Chọn kỳ dữ liệu phía trên rồi tạo phân tích. Báo cáo sẽ được lưu vào cơ sở dữ liệu SmartOmni để bạn xem lại khi quay lại trang.</p>
        <button type="button" disabled={generating} onClick={generateSnapshot}><Sparkles size={15} /> Tạo phân tích đầu tiên</button>
      </section>
    ) : snapshot ? <>
      {(Number(period) !== snapshot.periodDays || includeCalendarUplift !== snapshot.includeCalendarUplift) && (
        <div className={styles.advisorSnapshotNotice}>
          <Clock3 size={15} />
          <span>Đang xem bản đã lưu cho {snapshot.periodDays} ngày ({snapshot.includeCalendarUplift ? 'có tính Lịch sale' : 'không tính Lịch sale'}). Chọn “Tạo phân tích mới” để cập nhật theo bộ lọc mới.</span>
        </div>
      )}

      {snapshot.partialHistory && (
        <div className={styles.advisorSnapshotNotice}>
          <Clock3 size={15} />
          <span>Gian hàng hiện có {snapshot.effectiveDays} ngày lịch sử đơn hàng, nên tốc độ bán được tính trên thực tế {snapshot.effectiveDays} ngày thay vì {snapshot.periodDays} ngày.</span>
        </div>
      )}

      {snapshot.upcomingEvents?.length > 0 && (
        <div className={styles.advisorCampaignBanner}>
          <div>
            <CalendarDays size={16} />
            <span>
              <strong>{snapshot.upcomingEvents.length} sự kiện sắp diễn ra trong chu kỳ nhập hàng:</strong>{' '}
              {snapshot.upcomingEvents.slice(0, 3).map(ev => `${ev.name} (+${decimal(ev.upliftPct)}%)`).join(', ')}
              {snapshot.upcomingEvents.length > 3 ? ` và ${snapshot.upcomingEvents.length - 3} sự kiện khác` : ''}.
            </span>
          </div>
          <Link to="/merchant/insights/sales-calendar">Xem Lịch sale & sự kiện <ArrowUpRight size={14} /></Link>
        </div>
      )}

      {snapshot.summary?.unmappedUnits > 0 && (
        <div className={styles.advisorUnmappedNotice} role="status">
          <AlertTriangle size={16} />
          <span>
            Có <strong>{number(snapshot.summary.unmappedUnits)} sản phẩm</strong> ({number(snapshot.summary.unmappedOrderLines)} dòng đơn hàng) chưa đối chiếu với SKU SmartOmni trong kỳ nên chưa tính vào tốc độ bán theo SKU.
          </span>
        </div>
      )}

      {priority && (
        <section className={styles.advisorPriority}>
          <div className={styles.advisorPriorityMain}>
            <div className={styles.advisorPriorityTop}>
              <span className={styles.advisorPriorityLabel}><Lightbulb size={15} /> ƯU TIÊN HÔM NAY · SKU #1</span>
              <span className={priority.suggestedReorderQty > 0 ? styles.advisorRisk : styles.advisorRiskOk}>
                <i /> {priority.suggestedReorderQty > 0 ? 'Cần xem xét nhập' : 'Tồn kho ổn định'}
              </span>
            </div>
            <h3>
              {priority.suggestedReorderQty > 0
                ? `${priority.name} có thể cạn trước thời gian nhập hàng.`
                : `${priority.name} đang dẫn đầu tốc độ bán và vẫn đủ tồn kho.`}
            </h3>
            <p>
              {priority.skuCode} bán khoảng {decimal(priority.effectiveVelocity)} sản phẩm/ngày
              {priority.eventMultiplier > 1.001 ? ` (gốc ${decimal(priority.baselineVelocity)}/ngày × hệ số Lịch sale ${decimal(priority.eventMultiplier)}x)` : ''};
              {' '}tồn khả dụng còn {number(priority.available)} sản phẩm{priority.coverDays != null ? `, tương đương ${decimal(priority.coverDays)} ngày` : ''}.
              {' '}Thời gian giao hàng cấu hình là {priority.leadTimeDays} ngày ({CONFIG_SOURCE_LABELS[priority.configSource] || priority.configSource}).
            </p>
            <div className={styles.advisorEvidence}>
              <span><Boxes size={14} />{priority.skuCode}</span>
              <span><TrendingUp size={14} />{number(priority.unitsSold)} sản phẩm / {snapshot.effectiveDays} ngày (Shopee {number(priority.shopeeUnits)} · TikTok {number(priority.tiktokUnits)})</span>
              <span><CalendarDays size={14} />Còn đủ khoảng {decimal(priority.coverDays)} ngày</span>
            </div>
          </div>
          <div className={styles.advisorPriorityStat}>
            <span>Lượng nhập tham khảo</span>
            <strong>{number(priority.suggestedReorderQty)} <small>sp</small></strong>
            <span>Đã làm tròn theo lô tối thiểu {number(priority.moq)} sp</span>
            <button type="button" onClick={() => setExpandedSku(expandedSku === priority.skuCode ? '' : priority.skuCode)} aria-expanded={expandedSku === priority.skuCode}>
              {expandedSku === priority.skuCode ? 'Ẩn cách tính' : 'Xem cách tính'} <ArrowUpRight size={14} />
            </button>
          </div>
        </section>
      )}

      <div className={styles.advisorSharedStockNote}>
        <span className={styles.advisorSharedIcon}><Boxes size={17} /></span>
        <div>
          <strong>Một tồn kho SmartOmni dùng chung cho hai sàn</strong>
          <p>Tồn khả dụng được tính từ tồn hiện có trừ hàng giữ chỗ. Không cộng tồn Shopee và TikTok với nhau để tránh đếm trùng.</p>
        </div>
        <div className={styles.advisorMarketplaceMarks}>
          <MarketplaceLogo marketplace="shopee" size={19} decorative />
          <MarketplaceLogo marketplace="tiktok" size={19} decorative />
        </div>
      </div>

      <section className={styles.advisorPanel}>
        <div className={styles.advisorSectionHeading}>
          <div>
            <span className={styles.eyebrow}><AlertTriangle size={14} /> DANH SÁCH CẦN THEO DÕI</span>
            <h3>Tất cả SKU cần cảnh báo</h3>
            <p>
              Hiển thị mọi SKU có lượng nhập tham khảo lớn hơn 0, xếp theo mức độ gấp.
              {snapshot.summary?.estimatedReorderCost > 0 ? ` Ước tính vốn nhập: ${currency(snapshot.summary.estimatedReorderCost)}.` : ''}
            </p>
          </div>
          <span className={styles.advisorTableCount}>{riskCount} SKU cần xem</span>
        </div>

        <div className={styles.advisorRiskList}>
          {warningProducts.map((product, index) => (
            <article className={`${styles.advisorRiskRow} ${priority && product.skuCode === priority.skuCode ? styles.advisorRiskRowPriority : ''}`} key={product.skuId}>
              <span className={`${styles.advisorRank} ${product.suggestedReorderQty > 0 ? styles.advisorRankRisk : ''}`}>{index + 1}</span>
              <div className={styles.advisorRiskProduct}>
                <strong>{product.name}</strong>
                <span>
                  {product.skuCode} · Bán {number(product.unitsSold)} sp trong {snapshot.effectiveDays} ngày
                  {product.appliedEventNames?.length ? ` · +${decimal((product.eventMultiplier - 1) * 100)}% Lịch sale` : ''}
                </span>
              </div>
              <div className={styles.advisorRiskMetric}><span>Tồn khả dụng · dùng chung</span><strong>{number(product.available)} <small>sp</small></strong></div>
              <div className={styles.advisorRiskMetric}><span>Bán trung bình / ngày</span><strong>{decimal(product.effectiveVelocity)} <small>sp</small></strong></div>
              <div className={styles.advisorRiskCover}>
                <span>Dự kiến còn đủ</span>
                <strong className={product.daysPastLeadTime != null && product.daysPastLeadTime < 0 ? styles.advisorUrgentText : ''}>
                  {decimal(product.coverDays)} <small>ngày</small>
                </strong>
                <em>
                  {product.daysPastLeadTime != null && product.daysPastLeadTime < 0
                    ? `Gấp hơn thời gian nhập ${decimal(Math.abs(product.daysPastLeadTime))} ngày`
                    : 'Còn trong thời gian nhập'}
                </em>
              </div>
              <div className={styles.advisorRiskSuggestion}>
                <span>Nhập tham khảo</span>
                <strong>{product.suggestedReorderQty ? `${number(product.suggestedReorderQty)} sp` : 'Chưa cần'}</strong>
                <button type="button" onClick={() => setExpandedSku(expandedSku === product.skuCode ? '' : product.skuCode)} aria-expanded={expandedSku === product.skuCode}>
                  {expandedSku === product.skuCode ? 'Ẩn' : 'Cách tính'}
                </button>
              </div>
              {expandedSku === product.skuCode && (
                <div className={styles.advisorRiskFormula}>
                  <div>
                    <span>Nhu cầu trong thời gian nhập</span>
                    <strong>{decimal(product.effectiveVelocity)} × {product.leadTimeDays} ngày = {number(Math.ceil(product.effectiveVelocity * product.leadTimeDays))} sp</strong>
                  </div>
                  <div>
                    <span>Điểm đặt hàng lại</span>
                    <strong>{number(Math.ceil(product.effectiveVelocity * product.leadTimeDays))} + {number(product.resolvedSafetyUnits)} dự trữ = {number(product.reorderPoint)} sp</strong>
                  </div>
                  <div>
                    <span>Thiếu hụt trước điểm đặt lại</span>
                    <strong>{number(product.shortage)} sp · tồn hiện tại {number(product.available)} sp (tồn kho {number(product.onHand)} − giữ chỗ {number(product.reserved)})</strong>
                  </div>
                  <div>
                    <span>Làm tròn theo lô tối thiểu & nguồn tham số</span>
                    <strong>
                      {product.suggestedReorderQty ? `${number(product.suggestedReorderQty)} sp · MOQ ${number(product.moq)}` : 'Chưa phát sinh nhu cầu nhập'}{' '}
                      <span className={`${styles.advisorConfigBadge} ${product.configSource === 'SYSTEM_DEFAULT' ? styles.advisorConfigBadgeSystem : ''}`}>
                        {CONFIG_SOURCE_LABELS[product.configSource] || product.configSource}
                      </span>{' '}
                      <button type="button" className={styles.salesCalendarDayAdd} onClick={() => openPlanningModal(product.skuId)}>
                        Chỉnh tham số SKU
                      </button>
                    </strong>
                  </div>
                </div>
              )}
            </article>
          ))}
          {!warningProducts.length && (
            <div className={styles.advisorNoWarnings}>
              <Check size={18} />
              <p>Chưa có SKU nào vượt ngưỡng cảnh báo trong kỳ đã chọn.</p>
            </div>
          )}
        </div>
        <div className={styles.advisorFormulaNote}>
          <ShieldCheck size={15} />
          <p><strong>Cách tính:</strong> số ngày còn hàng = tồn khả dụng ÷ tốc độ bán hiệu dụng; điểm đặt lại = tốc độ bán × thời gian nhập + dự trữ an toàn; lượng nhập = phần thiếu, làm tròn lên theo MOQ. Bạn có thể tùy chỉnh thời gian nhập, tồn an toàn, MOQ và giá vốn theo shop hoặc từng SKU ở nút “Tham số nhập hàng”.</p>
        </div>
      </section>

      <section className={styles.advisorLookup}>
        <div className={styles.advisorSectionHeading}>
          <div>
            <span className={styles.eyebrow}><Boxes size={14} /> PHÂN TÍCH RIÊNG</span>
            <h3>Tìm một SKU bất kỳ</h3>
            <p>Tra cứu SKU để xem tốc độ bán, số ngày tồn còn đủ và điểm đặt hàng lại.</p>
          </div>
        </div>
        <form className={styles.advisorLookupForm} onSubmit={findSku}>
          <input aria-label="Tìm SKU hoặc tên sản phẩm" placeholder="Nhập SKU hoặc tên sản phẩm" value={skuQuery} onChange={event => { setSkuQuery(event.target.value); setSkuLookupError('') }} />
          <button type="submit" disabled={!skuQuery.trim()}><ShoppingBag size={15} /> Phân tích SKU</button>
        </form>
        {skuLookupError && <p className={styles.advisorLookupError} role="status">{skuLookupError}</p>}
        {skuLookup && (
          <article className={styles.advisorLookupResult}>
            <div className={styles.advisorLookupTitle}>
              <div><strong>{skuLookup.name}</strong><span>{skuLookup.skuCode} · dữ liệu {snapshot.effectiveDays} ngày</span></div>
              <span className={skuLookup.suggestedReorderQty > 0 ? styles.advisorLookupRisk : styles.advisorLookupOk}>
                {skuLookup.suggestedReorderQty > 0 ? 'Cần xem xét nhập' : 'Chưa cần nhập'}
              </span>
            </div>
            <div className={styles.advisorLookupMetrics}>
              <div><span>Đã bán</span><strong>{number(skuLookup.unitsSold)} <small>sp</small></strong></div>
              <div><span>Bán trung bình/ngày</span><strong>{decimal(skuLookup.effectiveVelocity)} <small>sp</small></strong></div>
              <div><span>Tồn khả dụng dùng chung</span><strong>{number(skuLookup.available)} <small>sp</small></strong></div>
              <div><span>Tồn còn đủ khoảng</span><strong>{decimal(skuLookup.coverDays)} <small>ngày</small></strong></div>
              <div><span>Điểm đặt hàng lại</span><strong>{number(skuLookup.reorderPoint)} <small>sp</small></strong></div>
              <div><span>Lượng nhập tham khảo</span><strong>{number(skuLookup.suggestedReorderQty)} <small>sp</small></strong></div>
            </div>
            <p className={styles.advisorLookupFormula}>
              Tốc độ bán gốc = {number(skuLookup.unitsSold)} ÷ {snapshot.effectiveDays} ngày
              {skuLookup.eventMultiplier > 1.001 ? ` × hệ số Lịch sale ${decimal(skuLookup.eventMultiplier)}x` : ''}.
              {' '}Điểm đặt lại = tốc độ bán × {skuLookup.leadTimeDays} ngày giao hàng + {number(skuLookup.resolvedSafetyUnits)} sp dự trữ an toàn.
            </p>
          </article>
        )}
      </section>

      <section className={styles.advisorLookup}>
        <div className={styles.advisorSectionHeading}>
          <div>
            <span className={styles.eyebrow}><ShieldCheck size={14} /> KIỂM TRA BIÊN LỢI NHUẬN TRƯỚC SALE</span>
            <h3>Ước tính lợi nhuận sau giảm giá &amp; phí sàn</h3>
            <p>Đối chiếu giá vốn đã cấu hình và tỷ lệ phí sàn trung bình để cảnh báo SKU có nguy cơ lỗ trước khi chạy khuyến mãi.</p>
          </div>
        </div>
        <form className={styles.advisorLookupForm} onSubmit={runMarginCheck} style={{ flexWrap: 'wrap' }}>
          <select
            aria-label="Chọn SKU kiểm tra biên lợi nhuận"
            value={marginSkuId}
            onChange={e => setMarginSkuId(e.target.value)}
            style={{ height: 42, padding: '0 10px', border: '1px solid #dce7e1', borderRadius: 9, color: '#3f594d', background: '#fff', fontSize: 13 }}
          >
            <option value="">Tất cả SKU đang bán</option>
            {products.map(p => (
              <option key={p.skuId} value={String(p.skuId)}>{p.skuCode} · {p.name}</option>
            ))}
          </select>
          <input
            aria-label="Mức giảm giá dự kiến (%)"
            type="number"
            min="0"
            max="100"
            step="1"
            value={marginDiscount}
            onChange={e => setMarginDiscount(e.target.value)}
            style={{ maxWidth: 140 }}
            placeholder="% giảm giá"
          />
          <button type="submit" disabled={marginLoading}>
            <ShieldCheck size={15} /> {marginLoading ? 'Đang tính...' : 'Kiểm tra biên lợi nhuận'}
          </button>
        </form>
        {marginError && <p className={styles.advisorLookupError} role="alert">{marginError}</p>}
        {marginResult && (
          <div className={styles.advisorLookupResult}>
            <div className={styles.advisorLookupTitle}>
              <div>
                <strong>Giảm giá dự kiến {decimal(marginResult.discountPercent)}% · Phí sàn ước tính {decimal(marginResult.avgPlatformFeeRatePct)}%</strong>
                <span>
                  {marginResult.feeRateSource === 'FINANCE_SNAPSHOTS' ? 'Từ lịch sử đối soát tài chính thực tế' : 'Mức phí sàn ước tính mặc định'}
                  {marginResult.lossRiskCount > 0 ? ` · ${marginResult.lossRiskCount} SKU nguy cơ lỗ` : ''}
                  {marginResult.lowMarginCount > 0 ? ` · ${marginResult.lowMarginCount} SKU biên mỏng (<10%)` : ''}
                </span>
              </div>
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              {marginResult.items?.slice(0, 8).map(item => (
                <div key={item.skuId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '8px 10px', borderRadius: 8, border: '1px solid #e6eee9', background: '#fff', fontSize: 13 }}>
                  <div>
                    <strong>{item.skuCode}</strong> · {item.name}
                    <div style={{ fontSize: 12, color: '#6b7e75' }}>
                      Giá sau giảm: {currency(item.discountedPrice)} · Phí sàn: {currency(item.estimatedFeeAmount)}
                      {item.costPrice != null ? ` · Giá vốn: ${currency(item.costPrice)}` : ' · Chưa cấu hình giá vốn'}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    {item.status === 'MISSING_COST_PRICE' ? (
                      <span className={styles.advisorConfigBadgeSystem}>Chưa nhập giá vốn</span>
                    ) : (
                      <>
                        <strong style={{ color: item.status === 'LOSS_RISK' ? '#b91c1c' : item.status === 'LOW_MARGIN' ? '#a16207' : '#15803d', display: 'block' }}>
                          {currency(item.netProfitPerUnit)} ({decimal(item.netMarginPct)}%)
                        </strong>
                        <span className={item.status === 'LOSS_RISK' ? styles.advisorLookupRisk : styles.advisorLookupOk}>
                          {item.status === 'LOSS_RISK' ? 'Nguy cơ lỗ' : item.status === 'LOW_MARGIN' ? 'Biên mỏng' : 'An toàn'}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className={styles.advisorLookup}>
        <div className={styles.advisorSectionHeading}>
          <div>
            <span className={styles.eyebrow}><Sparkles size={14} /> GIẢ LẬP KỊCH BẢN SALE (WHAT-IF)</span>
            <h3>Mô phỏng tồn kho &amp; lượng nhập trước chiến dịch</h3>
            <p>Thử nghiệm mức tăng nhu cầu, số ngày sale và mức giảm giá để xem trước nguy cơ hết hàng, ngày cạn kho và lượng cần nhập thêm.</p>
          </div>
        </div>
        <form className={styles.advisorLookupForm} onSubmit={runWhatIfSimulation} style={{ flexWrap: 'wrap' }}>
          <select
            aria-label="Chọn SKU giả lập What-If"
            value={whatIfSkuId}
            onChange={e => setWhatIfSkuId(e.target.value)}
            style={{ height: 42, padding: '0 10px', border: '1px solid #dce7e1', borderRadius: 9, color: '#3f594d', background: '#fff', fontSize: 13 }}
          >
            <option value="">Top 10 SKU đang bán</option>
            {products.map(p => (
              <option key={p.skuId} value={String(p.skuId)}>{p.skuCode} · {p.name}</option>
            ))}
          </select>
          <input
            aria-label="Mức tăng nhu cầu giả định (%)"
            type="number"
            min="0"
            max="500"
            step="5"
            value={whatIfUplift}
            onChange={e => setWhatIfUplift(e.target.value)}
            style={{ maxWidth: 130 }}
            placeholder="+% nhu cầu"
          />
          <input
            aria-label="Số ngày chiến dịch"
            type="number"
            min="1"
            max="30"
            value={whatIfDays}
            onChange={e => setWhatIfDays(e.target.value)}
            style={{ maxWidth: 110 }}
            placeholder="Số ngày"
          />
          <input
            aria-label="Giảm giá giả lập (%)"
            type="number"
            min="0"
            max="100"
            step="1"
            value={whatIfDiscount}
            onChange={e => setWhatIfDiscount(e.target.value)}
            style={{ maxWidth: 120 }}
            placeholder="% giảm giá"
          />
          <button type="submit" disabled={whatIfLoading}>
            <Sparkles size={15} /> {whatIfLoading ? 'Đang giả lập...' : 'Chạy giả lập What-If'}
          </button>
        </form>
        {whatIfError && <p className={styles.advisorLookupError} role="alert">{whatIfError}</p>}
        {whatIfResult && (
          <div className={styles.advisorLookupResult}>
            <div className={styles.advisorLookupTitle}>
              <div>
                <strong>
                  Kịch bản +{decimal(whatIfResult.upliftPct)}% nhu cầu trong {whatIfResult.campaignDays} ngày · Giảm giá {decimal(whatIfResult.discountPercent)}%
                </strong>
                <span>
                  {whatIfResult.stockoutRiskCount} SKU có nguy cơ hết hàng trong đợt sale · Cần nhập thêm {number(whatIfResult.totalExtraReorderUnits)} sp
                  {whatIfResult.estimatedExtraCapital > 0 ? ` (vốn thêm ~${currency(whatIfResult.estimatedExtraCapital)})` : ''}
                </span>
              </div>
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              {whatIfResult.items?.map(item => (
                <div key={item.skuId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '9px 11px', borderRadius: 8, border: '1px solid #e6eee9', background: '#fff', fontSize: 13 }}>
                  <div>
                    <strong>{item.skuCode}</strong> · {item.name}
                    <div style={{ fontSize: 12, color: '#6b7e75' }}>
                      Dự kiến bán {number(item.projectedCampaignUnits)} sp ({decimal(item.simulatedCampaignVelocity)}/ngày vs gốc {decimal(item.baselineVelocity)}/ngày) · Tồn hiện tại {number(item.available)} sp
                    </div>
                    <div style={{ fontSize: 12, color: '#6b7e75' }}>
                      Đủ tồn: {decimal(item.baselineCoverDays)} → <strong>{decimal(item.simulatedCoverDays)} ngày</strong>
                      {item.projectedStockoutDate ? ` (dự kiến cạn ngày ${new Date(`${item.projectedStockoutDate}T00:00:00`).toLocaleDateString('vi-VN')})` : ''}
                      {' · '}Doanh thu đợt sale ~{currency(item.estimatedCampaignRevenue)}
                      {item.estimatedCampaignNetProfit != null ? ` · Lãi ròng ~${currency(item.estimatedCampaignNetProfit)}` : ''}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <span className={item.willStockoutDuringCampaign ? styles.advisorLookupRisk : styles.advisorLookupOk}>
                      {item.willStockoutDuringCampaign ? 'Hết hàng trong sale' : 'Đủ hàng đợt sale'}
                    </span>
                    <div style={{ fontSize: 12, marginTop: 4, color: '#334155' }}>
                      Nhập thêm: <strong>+{number(item.extraReorderUnits)} sp</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {priority?.trendPct != null && (
        <section className={styles.advisorStrategyGrid}>
          <article className={styles.advisorStrategyCard}>
            <span><TrendingUp size={16} /></span>
            <div>
              <strong>Đà bán thay đổi theo kỳ</strong>
              <p>{priority.name}: {priority.trendPct >= 0 ? `tăng ${decimal(priority.trendPct)}%` : `giảm ${decimal(Math.abs(priority.trendPct))}%`} so với kỳ trước. Ưu tiên kiểm tra nguồn hàng trước khi đẩy thêm khuyến mãi.</p>
            </div>
          </article>
        </section>
      )}
    </> : null}

    {planningModalOpen && (
      <div className={styles.salesCalendarBackdrop} onMouseDown={event => { if (event.target === event.currentTarget) setPlanningModalOpen(false) }}>
        <section className={styles.salesCalendarModal} role="dialog" aria-modal="true" aria-labelledby="planning-config-title">
          <div className={styles.salesCalendarModalHeading}>
            <div>
              <span className={styles.eyebrow}><Settings2 size={14} /> THAM SỐ NHẬP HÀNG</span>
              <h3 id="planning-config-title">Cấu hình tồn an toàn & MOQ</h3>
            </div>
            <button type="button" aria-label="Đóng cửa sổ tham số" onClick={() => setPlanningModalOpen(false)}><X size={18} /></button>
          </div>
          <form onSubmit={savePlanningConfig}>
            <label>
              Áp dụng cho
              <select
                aria-label="Phạm vi tham số nhập hàng"
                value={configTarget}
                onChange={event => {
                  setConfigTarget(event.target.value)
                  setConfigMessage('')
                  setConfigError('')
                  hydrateConfigForm(event.target.value, planningConfigs)
                }}
              >
                <option value="default">Mặc định toàn gian hàng</option>
                {products.map(p => (
                  <option key={p.skuId} value={String(p.skuId)}>{p.skuCode} · {p.name}</option>
                ))}
              </select>
            </label>
            <div className={styles.salesCalendarFormGrid}>
              <label>
                Thời gian nhập hàng (ngày)
                <input type="number" min={0} max={365} required value={configForm.leadTimeDays} onChange={e => setConfigForm(f => ({ ...f, leadTimeDays: e.target.value }))} />
              </label>
              <label>
                Số ngày tồn an toàn
                <input type="number" min={0} max={365} required value={configForm.safetyStockDays} onChange={e => setConfigForm(f => ({ ...f, safetyStockDays: e.target.value }))} />
              </label>
              <label>
                Tồn an toàn cố định (sp) <span>(tùy chọn)</span>
                <input type="number" min={0} placeholder="Để trống để tính theo ngày" value={configForm.safetyStockUnits} onChange={e => setConfigForm(f => ({ ...f, safetyStockUnits: e.target.value }))} />
              </label>
              <label>
                Lô nhập tối thiểu (MOQ)
                <input type="number" min={1} max={100000} required value={configForm.moq} onChange={e => setConfigForm(f => ({ ...f, moq: e.target.value }))} />
              </label>
            </div>
            <label>
              Giá vốn ước tính (VND / sp) <span>(tùy chọn)</span>
              <input type="number" min={0} placeholder="Ví dụ: 85000" value={configForm.costPrice} onChange={e => setConfigForm(f => ({ ...f, costPrice: e.target.value }))} />
            </label>
            {configError && <p className={styles.advisorLookupError} role="alert">{configError}</p>}
            {configMessage && <p className={styles.salesCalendarModalNote} role="status">{configMessage}</p>}
            <div className={styles.salesCalendarModalActions}>
              <button type="button" onClick={() => setPlanningModalOpen(false)}>Đóng</button>
              <button type="submit" disabled={savingConfig}>{savingConfig ? 'Đang lưu...' : 'Lưu tham số'}</button>
            </div>
          </form>
        </section>
      </div>
    )}

    <button type="button" className={styles.advisorChatLauncher} onClick={openChat}><MessageCircle size={20} /><span>Chat với AI Advisor</span></button>
    {chatOpen && <div className={styles.advisorChatBackdrop} onMouseDown={event => { if (event.target === event.currentTarget) setChatOpen(false) }}><section className={styles.advisorChatModal} role="dialog" aria-modal="true" aria-labelledby="advisor-chat-title">
      <header className={styles.advisorChatHeader}>
        <span><MessageCircle size={19} /></span>
        <div>
          <strong id="advisor-chat-title">Trò chuyện với AI Advisor</strong>
          <small>Gemini AI · Ngữ cảnh tồn kho, doanh thu, sức khỏe shop &amp; Lịch sale</small>
        </div>
        <button type="button" aria-label="Đóng khung chat" onClick={() => setChatOpen(false)}><X size={19} /></button>
      </header>
      <div className={styles.advisorChatBody}>
        <aside className={styles.advisorChatSidebar} aria-label="Lịch sử chat">
          <div className={styles.advisorChatSidebarHead}>
            <strong><History size={15} /> Lịch sử</strong>
            <button type="button" onClick={startNewChat} disabled={sendingChat}><Plus size={15} /> Cuộc trò chuyện mới</button>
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
                  <small>{conversation.messageCount ? `${conversationDate(conversation.updatedAt)} · ${Math.ceil(conversation.messageCount / 2)} lượt` : 'Chưa có tin nhắn'}</small>
                </button>
                <button
                  type="button"
                  className={styles.advisorChatDeleteBtn}
                  aria-label={`Xóa cuộc trò chuyện ${conversation.title}`}
                  onClick={e => removeConversation(e, conversation.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
          {!loadingConversations && !conversations.length && (
            <p className={styles.advisorChatSidebarEmpty}>Các cuộc trò chuyện của bạn sẽ xuất hiện ở đây.</p>
          )}
        </aside>
        <main className={styles.advisorChatMain}>
          {chatError && <div className={styles.advisorChatError} role="alert">{chatError}</div>}
          <div className={styles.advisorChatHistory} aria-live="polite">
            {loadingMessages && <p className={styles.advisorChatSidebarEmpty}>Đang tải tin nhắn...</p>}
            {!loadingMessages && !chatMessages.length && (
              <div className={styles.advisorChatWelcome}>
                <span><Sparkles size={20} /></span>
                <strong>Bạn muốn tìm hiểu điều gì?</strong>
                <p>Hỏi về SKU có nguy cơ hết hàng, tốc độ bán, sức khỏe shop hoặc tác động Lịch sale sắp tới.</p>
                <div>
                  {[
                    'SKU nào cần nhập trước?',
                    priority ? `Phân tích ${priority.skuCode}` : 'Cần tạo snapshot trước không?',
                    'Có sự kiện sale nào sắp tới cần chuẩn bị tồn kho?',
                  ].map(prompt => (
                    <button key={prompt} type="button" onClick={() => setChatDraft(prompt)}>{prompt}</button>
                  ))}
                </div>
              </div>
            )}
            {chatMessages.map(message => {
              const metaLabel = message.role === 'assistant' ? formatContextMeta(message.contextMeta) : ''
              return (
                <div className={`${styles.advisorChatMessage} ${message.role === 'user' ? styles.advisorChatUser : styles.advisorChatAssistant}`} key={message.id}>
                  <span>{message.role === 'user' ? 'Bạn' : 'AI Advisor'}</span>
                  {message.role === 'assistant'
                    ? <FormattedChatContent content={message.content} />
                    : <p style={{ whiteSpace: 'pre-wrap' }}>{message.content}</p>}
                  {metaLabel && <span className={styles.advisorChatMeta}>{metaLabel}</span>}
                </div>
              )
            })}
            {sendingChat && (
              <div className={`${styles.advisorChatMessage} ${styles.advisorChatAssistant}`}>
                <span>AI Advisor</span>
                <p>Đang phân tích dữ liệu shop với Gemini...</p>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
          <form className={styles.advisorChatComposer} onSubmit={sendChatMessage}>
            <textarea
              aria-label="Tin nhắn cho AI Advisor"
              rows={2}
              maxLength={1500}
              disabled={sendingChat}
              placeholder="Nhập câu hỏi của bạn..."
              value={chatDraft}
              onChange={event => setChatDraft(event.target.value)}
              onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form.requestSubmit() } }}
            />
            <button type="submit" aria-label="Gửi tin nhắn" disabled={!chatDraft.trim() || sendingChat}><Send size={17} /></button>
          </form>
        </main>
      </div>
    </section></div>}
  </div>
}
