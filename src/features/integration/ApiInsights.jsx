import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowUpRight, Boxes, CalendarDays, Check, ChevronDown, Clock3, History, Lightbulb, Lock, MessageCircle, Plus, RefreshCw, Send, Settings2, ShieldCheck, ShoppingBag, Sparkles, TrendingUp, X } from 'lucide-react'
import { insightsApi } from '@/services/api/insights'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import styles from './InsightsDemo.module.css'

const number = value => new Intl.NumberFormat('vi-VN').format(Math.round(Number(value || 0)))
const decimal = value => (value == null ? '—' : Number(value).toFixed(1).replace('.', ','))
const currency = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value || 0))
const chatHistoryKey = 'smartomni-demo-ai-advisor-chat'
const emptyChatMessages = []

const CONFIG_SOURCE_LABELS = {
  SKU: 'Riêng SKU',
  TENANT_DEFAULT: 'Mặc định shop',
  SYSTEM_DEFAULT: 'Mặc định hệ thống',
}

function readChatState() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(chatHistoryKey) || 'null')
    if (Array.isArray(saved?.conversations)) {
      const activeId = saved.conversations.some(item => item.id === saved.activeId) ? saved.activeId : saved.conversations[0]?.id || null
      return { conversations: saved.conversations, activeId }
    }
    return { conversations: [], activeId: null }
  } catch {
    return { conversations: [], activeId: null }
  }
}

function newConversation() {
  const now = new Date().toISOString()
  return { id: `chat-${Date.now()}`, title: 'Cuộc trò chuyện mới', createdAt: now, updatedAt: now, messages: [] }
}

function conversationDate(date) {
  return new Date(date).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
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

  // Chat modal state (wired to Gemini API in Phase 1D)
  const [chatOpen, setChatOpen] = useState(false)
  const [chatDraft, setChatDraft] = useState('')
  const [chatState, setChatState] = useState(readChatState)
  const chatEndRef = useRef(null)

  const products = useMemo(() => snapshot?.products || [], [snapshot])
  const priority = products[0] || null
  const warningProducts = useMemo(() => products.filter(product => product.suggestedReorderQty > 0), [products])
  const riskCount = warningProducts.length
  const activeConversation = chatState.conversations.find(item => item.id === chatState.activeId)
  const chatMessages = activeConversation?.messages || emptyChatMessages

  useEffect(() => {
    window.localStorage.setItem(chatHistoryKey, JSON.stringify(chatState))
  }, [chatState])

  useEffect(() => {
    if (chatOpen) chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [chatMessages, chatOpen])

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

  function sendChatMessage(event) {
    event.preventDefault()
    const text = chatDraft.trim()
    if (!text) return
    const messageTime = new Date().toISOString()
    const userMessage = { id: `user-${Date.now()}`, role: 'user', text, createdAt: messageTime }
    const matchingProduct = products.find(product => text.toLocaleLowerCase('vi').includes(product.skuCode.toLocaleLowerCase('vi')))
    const response = matchingProduct
      ? `${matchingProduct.name} (${matchingProduct.skuCode}) bán trung bình ${decimal(matchingProduct.effectiveVelocity)} sản phẩm/ngày. Tồn khả dụng còn ${number(matchingProduct.available)} sản phẩm, tương đương khoảng ${decimal(matchingProduct.coverDays)} ngày. Điểm đặt hàng lại là ${number(matchingProduct.reorderPoint)} sản phẩm; lượng nhập tham khảo hiện tại là ${number(matchingProduct.suggestedReorderQty)} sản phẩm.`
      : priority
        ? `Theo snapshot ${snapshot.periodDays} ngày đang mở, ${priority.skuCode} cần ưu tiên xem trước: tốc độ bán ${decimal(priority.effectiveVelocity)} sản phẩm/ngày, tồn khả dụng ${number(priority.available)} sản phẩm và còn đủ khoảng ${decimal(priority.coverDays)} ngày.`
        : 'Bạn hãy tạo một bản phân tích trước để mình có dữ liệu snapshot làm ngữ cảnh trả lời.'
    const assistantMessage = { id: `assistant-${Date.now()}`, role: 'assistant', text: response, createdAt: new Date().toISOString() }
    setChatState(current => {
      const currentConversation = current.conversations.find(item => item.id === current.activeId) || newConversation()
      const firstMessage = currentConversation.messages.length === 0
      const title = firstMessage ? text.slice(0, 42) : currentConversation.title
      const updatedConversation = { ...currentConversation, title, updatedAt: assistantMessage.createdAt, messages: [...currentConversation.messages, userMessage, assistantMessage] }
      return { conversations: [updatedConversation, ...current.conversations.filter(item => item.id !== updatedConversation.id)], activeId: updatedConversation.id }
    })
    setChatDraft('')
  }

  function openChat() {
    setChatState(current => {
      if (current.activeId && current.conversations.some(item => item.id === current.activeId)) return current
      const conversation = current.conversations[0] || newConversation()
      return { conversations: current.conversations.length ? current.conversations : [conversation], activeId: conversation.id }
    })
    setChatOpen(true)
  }

  function startNewChat() {
    const conversation = newConversation()
    setChatState(current => ({ conversations: [conversation, ...current.conversations], activeId: conversation.id }))
    setChatDraft('')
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
      <header className={styles.advisorChatHeader}><span><MessageCircle size={19} /></span><div><strong id="advisor-chat-title">Trò chuyện với AI Advisor</strong><small>Ngữ cảnh snapshot tồn kho</small></div><button type="button" aria-label="Đóng khung chat" onClick={() => setChatOpen(false)}><X size={19} /></button></header>
      <div className={styles.advisorChatBody}>
        <aside className={styles.advisorChatSidebar} aria-label="Lịch sử chat">
          <div className={styles.advisorChatSidebarHead}><strong><History size={15} /> Lịch sử</strong><button type="button" onClick={startNewChat}><Plus size={15} /> Cuộc trò chuyện mới</button></div>
          <div className={styles.advisorChatConversationList}>{[...chatState.conversations].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(conversation => <button type="button" key={conversation.id} className={`${styles.advisorChatConversation} ${conversation.id === chatState.activeId ? styles.advisorChatConversationActive : ''}`} aria-current={conversation.id === chatState.activeId ? 'true' : undefined} onClick={() => { setChatState(current => ({ ...current, activeId: conversation.id })); setChatDraft('') }}><span>{conversation.title}</span><small>{conversation.messages.length ? `${conversationDate(conversation.updatedAt)} · ${Math.ceil(conversation.messages.length / 2)} lượt` : 'Chưa có tin nhắn'}</small></button>)}</div>
          {!chatState.conversations.length && <p className={styles.advisorChatSidebarEmpty}>Các cuộc trò chuyện của bạn sẽ xuất hiện ở đây.</p>}
        </aside>
        <main className={styles.advisorChatMain}>
          <div className={styles.advisorChatHistory} aria-live="polite">
            {!chatMessages.length && <div className={styles.advisorChatWelcome}><span><Sparkles size={20} /></span><strong>Bạn muốn tìm hiểu điều gì?</strong><p>Hỏi về SKU có nguy cơ hết hàng, tốc độ bán hoặc lượng nhập tham khảo trong snapshot đang mở.</p><div>{['SKU nào cần nhập trước?', priority ? `Phân tích ${priority.skuCode}` : 'Cần tạo snapshot trước không?'].map(prompt => <button key={prompt} type="button" onClick={() => setChatDraft(prompt)}>{prompt}</button>)}</div></div>}
            {chatMessages.map(message => <div className={`${styles.advisorChatMessage} ${message.role === 'user' ? styles.advisorChatUser : styles.advisorChatAssistant}`} key={message.id}><span>{message.role === 'user' ? 'Bạn' : 'AI Advisor'}</span><p>{message.text}</p></div>)}
            <div ref={chatEndRef} />
          </div>
          <form className={styles.advisorChatComposer} onSubmit={sendChatMessage}><textarea aria-label="Tin nhắn cho AI Advisor" rows={2} maxLength={1500} placeholder="Nhập câu hỏi của bạn..." value={chatDraft} onChange={event => setChatDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form.requestSubmit() } }} /><button type="submit" aria-label="Gửi tin nhắn" disabled={!chatDraft.trim()}><Send size={17} /></button></form>
        </main>
      </div>
    </section></div>}
  </div>
}
