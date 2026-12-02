import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, MessageCircle, Pencil, Plus, RefreshCw, SlidersHorizontal, Sparkles, Trash2, TrendingUp, X } from 'lucide-react'
import { insightsApi } from '@/services/api/insights'
import { inventoryApi } from '@/services/api/operations'
import styles from './InsightsDemo.module.css'

const months = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12']
const weekdays = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật']
const emptyForm = {
  id: null,
  name: '',
  platform: 'BOTH',
  eventType: 'Livestream',
  startDate: '',
  endDate: '',
  discountPercent: '',
  expectedUpliftPct: '',
  appliesTo: 'ALL',
  skuIds: [],
  details: '',
}

const money = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value || 0))
const number = value => new Intl.NumberFormat('vi-VN').format(Number(value || 0))
const decimal = value => (value == null ? '—' : Number(value).toFixed(1).replace('.', ','))

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function platformLabel(platform) {
  if (platform === 'SHOPEE') return 'Shopee'
  if (platform === 'TIKTOK_SHOP') return 'TikTok Shop'
  return 'Cả hai sàn'
}

function formatDate(date) {
  if (!date) return '—'
  return new Date(`${date}T00:00:00`).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function dateRange(start, end) {
  return start === end ? formatDate(start) : `${formatDate(start)} – ${formatDate(end)}`
}

function confidenceMeta(confidence) {
  if (confidence === 'HIGH') return { label: 'Độ tin cậy cao', bg: '#dcfce7', color: '#166534' }
  if (confidence === 'MEDIUM') return { label: 'Độ tin cậy trung bình', bg: '#fef3c7', color: '#92400e' }
  return { label: 'Ước tính tham khảo', bg: '#f1f5f9', color: '#475569' }
}

function predictionBasisText(prediction) {
  if (!prediction) return 'Tự động tính từ lịch sử đơn hàng của gian hàng.'
  if (prediction.source === 'HISTORICAL_SAME_TYPE') {
    const names = prediction.sampleEventNames?.length ? ` (${prediction.sampleEventNames.join(', ')})` : ''
    return `Dựa trên ${prediction.sampleEventCount} đợt sale cùng loại gần nhất${names}.`
  }
  if (prediction.source === 'STORE_PEAK_PROFILE') {
    return 'Suy luận từ biên độ tăng đơn những ngày cao điểm gần đây của shop.'
  }
  return 'Chưa đủ lịch sử đơn hàng cùng loại — đang dùng mốc tham khảo thị trường VN.'
}

function buildAskAiEventPrompt(event) {
  const plat = platformLabel(event.platform)
  return `Shop có nên tham gia sự kiện "${event.name}" (${dateRange(event.startDate, event.endDate)}, ${plat}) không? Dựa trên tồn kho, giá vốn và phí từng sàn, nên đẩy SKU nào và giảm tối đa bao nhiêu % để không bị lỗ?`
}

export default function ApiSalesCalendar() {
  const now = new Date()
  const [shownMonth, setShownMonth] = useState(now.getMonth())
  const [shownYear, setShownYear] = useState(now.getFullYear())
  const [reloadTick, setReloadTick] = useState(0)
  const [calendarState, setCalendarState] = useState({ loading: true, error: '', events: [], seasonNotes: [] })
  const [skuOptions, setSkuOptions] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [showFormManualUplift, setShowFormManualUplift] = useState(false)
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState('')
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [decisionUplift, setDecisionUplift] = useState('')
  const [showDecisionManualUplift, setShowDecisionManualUplift] = useState(false)
  const [impactState, setImpactState] = useState({ loading: false, error: '', data: null })
  const [selectedDate, setSelectedDate] = useState(null)
  const [form, setForm] = useState(emptyForm)

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    setCalendarState(prev => ({ ...prev, loading: true, error: '' }))
    insightsApi.calendar.month(shownYear, shownMonth + 1, controller.signal)
      .then(data => {
        if (active) {
          setCalendarState({
            loading: false,
            error: '',
            events: data?.events || [],
            seasonNotes: data?.seasonNotes || [],
          })
        }
      })
      .catch(err => {
        if (active && err?.name !== 'CanceledError' && err?.code !== 'ERR_CANCELED') {
          setCalendarState(prev => ({ ...prev, loading: false, error: err?.message || 'Không thể tải lịch sale & sự kiện.' }))
        }
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [shownYear, shownMonth, reloadTick])

  useEffect(() => {
    if (!showForm || skuOptions.length > 0) return
    const controller = new AbortController()
    inventoryApi.list({ page: 0, size: 200 }, controller.signal)
      .then(page => {
        const items = Array.isArray(page?.content) ? page.content : (Array.isArray(page) ? page : [])
        setSkuOptions(items)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [showForm, skuOptions.length])

  useEffect(() => {
    if (!selectedEvent) {
      setImpactState({ loading: false, error: '', data: null })
      return
    }
    const hasManualOverride = selectedEvent.expectedUpliftPct != null
    setDecisionUplift(hasManualOverride ? String(selectedEvent.expectedUpliftPct) : '')
    setShowDecisionManualUplift(false)
    if ((!selectedEvent.isPast && !selectedEvent.isOngoing) || selectedEvent.source === 'marketplace_live') {
      setImpactState({ loading: false, error: '', data: null })
      return
    }
    const controller = new AbortController()
    let active = true
    setImpactState({ loading: true, error: '', data: null })
    insightsApi.calendar.eventImpact(selectedEvent.eventKey, controller.signal)
      .then(data => {
        if (active) setImpactState({ loading: false, error: '', data })
      })
      .catch(err => {
        if (active && err?.name !== 'CanceledError' && err?.code !== 'ERR_CANCELED') {
          setImpactState({ loading: false, error: err?.message || 'Không tải được hiệu quả thực tế.', data: null })
        }
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [selectedEvent])

  const events = calendarState.events
  const seasonNotes = calendarState.seasonNotes

  const calendarDays = useMemo(() => {
    const firstOffset = (new Date(shownYear, shownMonth, 1).getDay() + 6) % 7
    const daysInMonth = new Date(shownYear, shownMonth + 1, 0).getDate()
    const cells = Array.from({ length: firstOffset }, (_, index) => ({ key: `blank-${index}`, blank: true }))
    for (let day = 1; day <= daysInMonth; day += 1) {
      const key = dateKey(new Date(shownYear, shownMonth, day))
      cells.push({ key, date: key, day })
    }
    while (cells.length % 7) cells.push({ key: `end-${cells.length}`, blank: true })
    return cells
  }, [shownMonth, shownYear])

  const eventsByDate = useMemo(() => {
    const map = new Map()
    const monthStart = dateKey(new Date(shownYear, shownMonth, 1))
    const monthEnd = dateKey(new Date(shownYear, shownMonth + 1, 0))
    events.forEach(event => {
      if (event.endDate < monthStart || event.startDate > monthEnd) return
      const start = event.startDate < monthStart ? monthStart : event.startDate
      const end = event.endDate > monthEnd ? monthEnd : event.endDate
      const cursor = new Date(`${start}T00:00:00`)
      const last = new Date(`${end}T00:00:00`)
      while (cursor <= last) {
        const key = dateKey(cursor)
        map.set(key, [...(map.get(key) || []), event])
        cursor.setDate(cursor.getDate() + 1)
      }
    })
    return map
  }, [events, shownMonth, shownYear])

  const changeMonth = delta => {
    const date = new Date(shownYear, shownMonth + delta, 1)
    setShownYear(date.getFullYear())
    setShownMonth(date.getMonth())
  }

  const openCreateForm = (prefillDate = '') => {
    setActionError('')
    setForm({ ...emptyForm, startDate: prefillDate, endDate: prefillDate })
    setShowFormManualUplift(false)
    setShowForm(true)
  }

  const openEditForm = event => {
    setActionError('')
    setForm({
      id: event.id,
      name: event.name || '',
      platform: event.platform || 'BOTH',
      eventType: event.eventType || 'Khuyến mãi riêng',
      startDate: event.startDate || '',
      endDate: event.endDate || event.startDate || '',
      discountPercent: event.discountPercent != null ? String(event.discountPercent) : '',
      expectedUpliftPct: event.expectedUpliftPct != null ? String(event.expectedUpliftPct) : '',
      appliesTo: event.appliesTo || 'ALL',
      skuIds: Array.isArray(event.skuIds) ? event.skuIds : [],
      details: event.details || '',
    })
    setShowFormManualUplift(event.expectedUpliftPct != null)
    setSelectedEvent(null)
    setShowForm(true)
  }

  const updateDecision = async (event, decision, overrideUplift = decisionUplift) => {
    setSaving(true)
    setActionError('')
    try {
      if (decision === 'CLEAR') {
        await insightsApi.calendar.clearDecision(event.templateKey)
      } else {
        await insightsApi.calendar.setDecision(event.templateKey, {
          decision,
          expectedUpliftPct: overrideUplift !== '' && overrideUplift != null ? Number(overrideUplift) : null,
          notes: event.details || null,
        })
      }
      setSelectedEvent(null)
      setReloadTick(t => t + 1)
    } catch (err) {
      setActionError(err?.message || 'Không thể lưu kế hoạch tham gia.')
    } finally {
      setSaving(false)
    }
  }

  const saveEvent = async e => {
    e.preventDefault()
    setSaving(true)
    setActionError('')
    const payload = {
      name: form.name.trim(),
      platform: form.platform,
      eventType: form.eventType,
      startDate: form.startDate,
      endDate: form.endDate || form.startDate,
      discountPercent: form.discountPercent !== '' ? Number(form.discountPercent) : null,
      expectedUpliftPct: form.expectedUpliftPct !== '' ? Number(form.expectedUpliftPct) : null,
      appliesTo: form.appliesTo,
      skuIds: form.appliesTo === 'SKU' ? form.skuIds : [],
      details: form.details.trim() || null,
    }
    try {
      if (form.id) {
        await insightsApi.calendar.updateEvent(form.id, payload)
      } else {
        await insightsApi.calendar.createEvent(payload)
      }
      const [year, month] = form.startDate.split('-').map(Number)
      setShownYear(year)
      setShownMonth(month - 1)
      setForm(emptyForm)
      setShowForm(false)
      setReloadTick(t => t + 1)
    } catch (err) {
      setActionError(err?.message || 'Không thể lưu sự kiện của shop.')
    } finally {
      setSaving(false)
    }
  }

  const deleteEvent = async event => {
    setSaving(true)
    setActionError('')
    try {
      await insightsApi.calendar.deleteEvent(event.id)
      setSelectedEvent(null)
      setReloadTick(t => t + 1)
    } catch (err) {
      setActionError(err?.message || 'Không thể xóa sự kiện.')
    } finally {
      setSaving(false)
    }
  }

  const toggleSku = skuId => {
    setForm(prev => ({
      ...prev,
      skuIds: prev.skuIds.includes(skuId)
        ? prev.skuIds.filter(id => id !== skuId)
        : [...prev.skuIds, skuId],
    }))
  }

  const selectedDayEvents = selectedDate ? eventsByDate.get(selectedDate) || [] : []

  return <div className={styles.salesCalendar}>
    <header className={styles.salesCalendarHero}>
      <div><span className={styles.eyebrow}><CalendarDays size={15} /> KẾ HOẠCH BÁN HÀNG</span><h2>Lên kế hoạch cho mùa cao điểm</h2><p>SmartOmni tự động dự báo mức tăng trưởng từng đợt sale từ lịch sử đơn hàng; bạn chỉ cần chọn tham gia hoặc thêm chương trình riêng.</p></div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button type="button" className={styles.advisorGenerateButton} style={{ padding: '8px 12px', fontSize: 12 }} disabled={calendarState.loading} onClick={() => setReloadTick(t => t + 1)}><RefreshCw size={14} className={calendarState.loading ? styles.advisorSpin : ''} /> Làm mới</button>
        <button type="button" className={styles.salesCalendarAdd} onClick={() => openCreateForm()}><Plus size={16} /> Thêm đợt sale của shop</button>
      </div>
    </header>

    <div className={styles.salesCalendarNotice}><Clock3 size={17} /><p><strong>Lịch sale sàn là mốc tham khảo.</strong> Xác nhận ngày và điều kiện tham gia trên Seller Center. Lựa chọn tham gia ở đây lưu trong SmartOmni để dự báo nhu cầu và làm ngữ cảnh cho Trợ lý Omni.</p></div>

    {calendarState.error && <div className={styles.advisorHistoryError} role="alert"><div><strong>Không tải được lịch sale</strong><p>{calendarState.error}</p></div></div>}

    <section className={styles.salesCalendarPlanner} aria-labelledby="sales-calendar-title">
      <div className={styles.salesCalendarPlannerHead}>
        <div><span className={styles.eyebrow}>LỊCH CHIẾN DỊCH</span><h3 id="sales-calendar-title">Xem và lên kế hoạch theo tháng</h3></div>
        <div className={styles.salesCalendarMonthControls}>
          <button type="button" aria-label="Tháng trước" onClick={() => changeMonth(-1)}><ChevronLeft size={17} /></button>
          <label><select aria-label="Chọn tháng" value={shownMonth} onChange={event => setShownMonth(Number(event.target.value))}>{months.map((month, index) => <option value={index} key={month}>{month}</option>)}</select><select aria-label="Chọn năm" value={shownYear} onChange={event => setShownYear(Number(event.target.value))}>{[shownYear - 1, shownYear, shownYear + 1].map(year => <option key={year} value={year}>{year}</option>)}</select></label>
          <button type="button" aria-label="Tháng sau" onClick={() => changeMonth(1)}><ChevronRight size={17} /></button>
        </div>
      </div>

      {seasonNotes.length > 0 && <div className={styles.salesCalendarSeasonNotes}><span><Sparkles size={14} /> Mốc theo mùa</span>{seasonNotes.map(note => <button type="button" key={note.eventKey} onClick={() => setSelectedEvent({ ...note, source: 'platform', isPast: false, isOngoing: true })}>{note.name}<small>{platformLabel(note.platform)}</small></button>)}</div>}

      <div className={styles.salesCalendarLegend}><span><i className={styles.salesCalendarLegendShopee} /> Shopee</span><span><i className={styles.salesCalendarLegendTikTok} /> TikTok Shop</span><span><i className={styles.salesCalendarLegendBoth} /> Cả hai sàn</span><span><i className={styles.salesCalendarLegendShop} /> Sự kiện shop</span><small>Chọn một đợt sale để xem dự báo từ lịch sử đơn hàng, xác nhận tham gia hoặc mô phỏng lợi nhuận</small></div>

      <div className={styles.salesCalendarGrid}>
        {weekdays.map(day => <div className={styles.salesCalendarWeekday} key={day}>{day}</div>)}
        {calendarDays.map(cell => {
          if (cell.blank) return <div className={styles.salesCalendarBlank} key={cell.key} />
          const dayEvents = eventsByDate.get(cell.date) || []
          const visible = dayEvents.slice(0, 2)
          const isToday = cell.date === dateKey(now)
          return <div className={`${styles.salesCalendarDay} ${isToday ? styles.salesCalendarToday : ''}`} key={cell.key}>
            <span className={styles.salesCalendarDayNumber}>{cell.day}</span>
            <div className={styles.salesCalendarDayEvents}>{visible.map(event => <button type="button" title={`${event.name} · ${platformLabel(event.platform)}`} className={`${styles.salesCalendarChip} ${event.source === 'shop' ? styles.salesCalendarChipShop : event.platform === 'SHOPEE' ? styles.salesCalendarChipShopee : event.platform === 'TIKTOK_SHOP' ? styles.salesCalendarChipTikTok : styles.salesCalendarChipBoth}`} onClick={() => { setActionError(''); setSelectedEvent(event) }} key={event.eventKey}><span>{event.name}</span>{event.source === 'platform' && event.decision && <i>{event.decision === 'JOIN' ? 'Tham gia' : 'Không tham gia'}</i>}{event.source === 'marketplace_live' && <i>Đang chạy trên sàn</i>}</button>)}</div>
            {dayEvents.length > 2 && <button type="button" className={styles.salesCalendarMore} onClick={() => setSelectedDate(cell.date)}>+{dayEvents.length - 2} đợt sale</button>}
          </div>
        })}
      </div>

      <div className={styles.salesCalendarOverlapNote}><span className={styles.salesCalendarOverlapMark}>+</span><p><strong>Có thể có nhiều đợt sale trùng ngày.</strong> Các đợt được xếp chồng trong cùng ô; bấm “+N đợt sale” để xem toàn bộ lịch của ngày đó.</p></div>
    </section>

    <div className={styles.salesCalendarAiNote}><Sparkles size={16} /><p><strong>Dự báo tự động từ lịch sử đơn hàng.</strong> SmartOmni đối chiếu đơn hàng thực tế các đợt sale trước để dự báo mức tăng nhu cầu cho các mốc sắp tới — bạn không cần tự đoán % tăng trưởng.</p></div>

    {showForm && <div className={styles.salesCalendarBackdrop} onMouseDown={event => { if (event.target === event.currentTarget) setShowForm(false) }}><section className={styles.salesCalendarModal} role="dialog" aria-modal="true" aria-labelledby="sales-event-modal-title"><div className={styles.salesCalendarModalHeading}><div><span className={styles.eyebrow}><CalendarDays size={14} /> SỰ KIỆN CỦA SHOP</span><h3 id="sales-event-modal-title">{form.id ? 'Chỉnh sửa đợt sale' : 'Thêm đợt sale riêng'}</h3></div><button type="button" aria-label="Đóng" onClick={() => setShowForm(false)}><X size={18} /></button></div>
      {actionError && <p role="alert" style={{ color: '#b91c1c', fontSize: 13, margin: '0 0 10px' }}>{actionError}</p>}
      <form onSubmit={saveEvent}>
        <label>Tên đợt sale<input required maxLength={100} placeholder="Ví dụ: Livestream ra mắt bộ sưu tập" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label>
        <div className={styles.salesCalendarFormGrid}>
          <label>Sàn áp dụng<select value={form.platform} onChange={event => setForm({ ...form, platform: event.target.value })}><option value="BOTH">Cả hai sàn</option><option value="SHOPEE">Shopee</option><option value="TIKTOK_SHOP">TikTok Shop</option></select></label>
          <label>Loại sự kiện<select value={form.eventType} onChange={event => setForm({ ...form, eventType: event.target.value })}><option>Livestream</option><option>Khuyến mãi riêng</option><option>Chiến dịch sàn</option><option>Ra mắt sản phẩm</option><option>Khác</option></select></label>
        </div>
        <div className={styles.salesCalendarFormGrid}>
          <label>Ngày bắt đầu<input required type="date" value={form.startDate} onChange={event => setForm({ ...form, startDate: event.target.value })} /></label>
          <label>Ngày kết thúc<input type="date" min={form.startDate || undefined} value={form.endDate} onChange={event => setForm({ ...form, endDate: event.target.value })} /></label>
        </div>
        <div className={styles.salesCalendarFormGrid}>
          <label>Mức giảm giá (%) <span>(tuỳ chọn)</span><input type="number" min="0" max="100" step="1" placeholder="Ví dụ: 15" value={form.discountPercent} onChange={event => setForm({ ...form, discountPercent: event.target.value })} /></label>
          <label>Phạm vi sản phẩm
            <select value={form.appliesTo} onChange={event => setForm({ ...form, appliesTo: event.target.value, skuIds: event.target.value === 'ALL' ? [] : form.skuIds })}>
              <option value="ALL">Tất cả sản phẩm</option>
              <option value="SKU">Chọn SKU cụ thể</option>
            </select>
          </label>
        </div>
        {form.appliesTo === 'SKU' && <div style={{ maxHeight: 140, overflowY: 'auto', border: '1px solid #dce8e1', borderRadius: 8, padding: 8, marginBottom: 10 }}>
          {skuOptions.length === 0 ? <small style={{ color: '#64748b' }}>Chưa có SKU nào trong kho.</small> : skuOptions.map(item => (
            <label key={item.skuId} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, padding: '3px 0', cursor: 'pointer' }}>
              <input type="checkbox" checked={form.skuIds.includes(item.skuId)} onChange={() => toggleSku(item.skuId)} style={{ width: 'auto' }} />
              <span><strong>{item.skuCode}</strong> · {item.productName}</span>
            </label>
          ))}
        </div>}
        <label>Ghi chú <span>(tuỳ chọn)</span><textarea maxLength={300} rows={2} placeholder="Sản phẩm, ưu đãi hoặc mục tiêu doanh số..." value={form.details} onChange={event => setForm({ ...form, details: event.target.value })} /></label>

        <div style={{ margin: '10px 0', padding: '10px 12px', borderRadius: 10, border: '1px solid #e2ece7', background: '#f8fbfa' }}>
          <button
            type="button"
            onClick={() => setShowFormManualUplift(prev => !prev)}
            style={{ all: 'unset', display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: '#3b5c51' }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><SlidersHorizontal size={13} /> Tùy chỉnh thủ công mức tăng trưởng (nâng cao)</span>
            <ChevronDown size={14} style={{ transform: showFormManualUplift ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
          </button>
          {showFormManualUplift && (
            <div style={{ marginTop: 8 }}>
              <label style={{ fontSize: 12, margin: 0 }}>
                Ghi đè mức tăng nhu cầu (%) <span>(để trống để SmartOmni tự dự báo)</span>
                <input type="number" min="0" max="500" step="5" placeholder="Để trống = Dự báo tự động" value={form.expectedUpliftPct} onChange={event => setForm({ ...form, expectedUpliftPct: event.target.value })} />
              </label>
            </div>
          )}
        </div>

        <p className={styles.salesCalendarModalNote}>SmartOmni sẽ tự dự báo nhu cầu từ lịch sử đơn hàng của bạn; bạn cũng có thể nhập ngày trong quá khứ để đối chiếu hiệu quả bán hàng thực tế.</p>
        <div className={styles.salesCalendarModalActions}><button type="button" onClick={() => setShowForm(false)}>Huỷ</button><button type="submit" disabled={saving}><Check size={15} /> {saving ? 'Đang lưu...' : (form.id ? 'Lưu thay đổi' : 'Thêm vào lịch')}</button></div>
      </form>
    </section></div>}

    {selectedEvent && <div className={styles.salesCalendarBackdrop} onMouseDown={event => { if (event.target === event.currentTarget) setSelectedEvent(null) }}><section className={styles.salesCalendarModal} role="dialog" aria-modal="true" aria-labelledby="sale-detail-title"><div className={styles.salesCalendarModalHeading}><div><span className={styles.eyebrow}>{selectedEvent.source === 'shop' ? 'SỰ KIỆN SHOP' : selectedEvent.kind?.toUpperCase()}</span><h3 id="sale-detail-title">{selectedEvent.name}</h3></div><button type="button" aria-label="Đóng" onClick={() => setSelectedEvent(null)}><X size={18} /></button></div>
      {actionError && <p role="alert" style={{ color: '#b91c1c', fontSize: 13, margin: '0 0 10px' }}>{actionError}</p>}
      <div className={styles.salesCalendarSaleDetails}>
        <p><span>Sàn</span><strong>{platformLabel(selectedEvent.platform)}</strong></p>
        <p><span>Thời gian</span><strong>{dateRange(selectedEvent.startDate, selectedEvent.endDate)}</strong></p>
        {selectedEvent.eventType && <p><span>Loại sự kiện</span><strong>{selectedEvent.eventType}</strong></p>}
        {selectedEvent.discountPercent != null && <p><span>Giảm giá</span><strong>{selectedEvent.discountPercent}%</strong></p>}
        {selectedEvent.appliesTo === 'SKU' && <p><span>Phạm vi</span><strong>{selectedEvent.skuIds?.length || 0} SKU đã chọn</strong></p>}
        {selectedEvent.details && <p><span>Ghi chú</span><strong>{selectedEvent.details}</strong></p>}
        {selectedEvent.source === 'marketplace_live' && <p className={styles.salesCalendarSourceNote}>Khuyến mãi đang chạy trên sàn (chỉ đọc · đồng bộ trực tiếp từ Shopee / TikTok Shop). Hãy quản lý hoặc kết thúc trên Seller Center.</p>}
        {selectedEvent.source === 'platform' && <p className={styles.salesCalendarSourceNote}>Mốc tham khảo từ lịch mùa vụ. Hãy kiểm tra và đăng ký trực tiếp trên Seller Center.</p>}
      </div>

      {!selectedEvent.isPast && selectedEvent.source !== 'marketplace_live' && (() => {
        const pred = selectedEvent.prediction
        const effectivePct = selectedEvent.effectiveUpliftPct ?? selectedEvent.expectedUpliftPct ?? pred?.predictedUpliftPct
        const isManual = selectedEvent.expectedUpliftPct != null
        const conf = confidenceMeta(pred?.confidence)
        return (
          <div style={{ marginTop: 12, padding: 14, borderRadius: 12, border: '1px solid #cce3d8', background: 'linear-gradient(120deg, #f1f9f5 0%, #ffffff 100%)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#1d4d3e', fontWeight: 700, fontSize: 13 }}>
                <Sparkles size={15} /> {isManual ? 'Mức tăng đang áp dụng (tùy chỉnh)' : 'Dự báo tự động từ lịch sử đơn hàng'}
              </span>
              {!isManual && (
                <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: conf.bg, color: conf.color }}>
                  {conf.label}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 24, color: '#164236', fontVariantNumeric: 'tabular-nums' }}>
                {effectivePct != null ? `+${decimal(effectivePct)}%` : '—'}
              </strong>
              <span style={{ fontSize: 12, color: '#567067' }}>nhu cầu đơn vị sản phẩm dự kiến</span>
            </div>
            <p style={{ margin: '6px 0 0', fontSize: 12, color: '#526860', lineHeight: 1.5 }}>
              {isManual && pred
                ? `Ghi đè thủ công (SmartOmni dự báo tự động +${decimal(pred.predictedUpliftPct)}%).`
                : predictionBasisText(pred)}
            </p>
            {pred?.baselineDailyUnits != null && (
              <p style={{ margin: '4px 0 0', fontSize: 12, color: '#2b5849', fontWeight: 600 }}>
                Ngày thường ~{decimal(pred.baselineDailyUnits)} sp/ngày → Dự kiến ~{decimal(pred.estimatedDailyUnits)} sp/ngày
              </p>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              <Link
                to={`/merchant/forecasts?tab=simulator&eventKey=${encodeURIComponent(selectedEvent.eventKey)}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 11px', borderRadius: 8, background: '#1f5a49', color: '#fff', fontSize: 12, fontWeight: 600, textDecoration: 'none' }}
              >
                Mô phỏng tồn kho &amp; lợi nhuận <ArrowUpRight size={14} />
              </Link>
              <Link
                to={`/merchant/forecasts?askAi=${encodeURIComponent(buildAskAiEventPrompt(selectedEvent))}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 11px', borderRadius: 8, border: '1px solid #c6ddd2', background: '#fff', color: '#1f5a49', fontSize: 12, fontWeight: 600, textDecoration: 'none' }}
              >
                <MessageCircle size={14} /> Hỏi Trợ lý Omni có nên tham gia?
              </Link>
            </div>
          </div>
        )
      })()}

      {(selectedEvent.isPast || selectedEvent.isOngoing) && selectedEvent.source !== 'marketplace_live' && <div style={{ marginTop: 12, padding: 12, borderRadius: 10, border: '1px solid #dce9e3', background: '#f6fbf8' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, color: '#275948', fontWeight: 700, fontSize: 12 }}><TrendingUp size={15} /> Hiệu quả thực tế so với ngày thường</div>
        {impactState.loading && <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>Đang đối chiếu doanh số thực tế...</p>}
        {impactState.error && <p style={{ fontSize: 12, color: '#b91c1c', margin: 0 }}>{impactState.error}</p>}
        {impactState.data && impactState.data.state === 'AVAILABLE' && <div style={{ display: 'grid', gap: 6, fontSize: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            <div><span style={{ color: '#64748b', display: 'block', fontSize: 11 }}>Doanh số sự kiện</span><strong>{money(impactState.data.eventRevenue)}</strong></div>
            <div><span style={{ color: '#64748b', display: 'block', fontSize: 11 }}>Đơn hợp lệ</span><strong>{number(impactState.data.eventOrders)} đơn ({number(impactState.data.eventUnits)} sp)</strong></div>
            <div><span style={{ color: '#64748b', display: 'block', fontSize: 11 }}>So với ngày thường</span><strong style={{ color: Number(impactState.data.revenueUpliftPct || 0) >= 0 ? '#15803d' : '#b91c1c' }}>{impactState.data.revenueUpliftPct == null ? '—' : `${Number(impactState.data.revenueUpliftPct) >= 0 ? '+' : ''}${impactState.data.revenueUpliftPct}%`}</strong></div>
          </div>
          <small style={{ color: '#64748b' }}>TB ngày sự kiện: {money(impactState.data.eventDailyRevenue)}/ngày vs nền {impactState.data.baselineDays} ngày thường: {money(impactState.data.baselineDailyRevenue)}/ngày{impactState.data.baselineQuality === 'PARTIAL' ? ' (nền tham khảo)' : ''}.</small>
          {impactState.data.topSkus?.length > 0 && <div style={{ marginTop: 4 }}><span style={{ color: '#64748b', fontSize: 11, fontWeight: 600 }}>SKU bán chạy trong sự kiện:</span>{impactState.data.topSkus.map(s => <div key={`${s.skuId ?? s.skuCode}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginTop: 2 }}><span>{s.skuCode} · {s.name}</span><strong>{number(s.units)} sp</strong></div>)}</div>}
        </div>}
        {impactState.data && impactState.data.state === 'INSUFFICIENT_BASELINE' && <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>Chưa có đơn hàng trong khoảng thời gian sự kiện để đối chiếu.</p>}
      </div>}

      {selectedEvent.source === 'platform' && selectedEvent.templateKey && <div className={styles.salesCalendarJoinPrompt}>
        <strong>Shop dự định tham gia đợt sale này?</strong>
        <span>Khi chọn Tham gia, SmartOmni tự áp dụng mức dự báo ở trên vào kế hoạch nhập hàng.</span>
        <div>
          <button type="button" disabled={saving} className={selectedEvent.decision === 'JOIN' ? styles.salesCalendarJoinActive : ''} onClick={() => updateDecision(selectedEvent, 'JOIN')}><Check size={15} /> Tham gia</button>
          <button type="button" disabled={saving} className={selectedEvent.decision === 'SKIP' ? styles.salesCalendarSkipActive : ''} onClick={() => updateDecision(selectedEvent, 'SKIP')}><X size={15} /> Không tham gia</button>
          {selectedEvent.decision && <button type="button" disabled={saving} onClick={() => updateDecision(selectedEvent, 'CLEAR')}>Bỏ chọn</button>}
        </div>

        <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px dashed #d6e4dd' }}>
          <button
            type="button"
            onClick={() => setShowDecisionManualUplift(prev => !prev)}
            style={{ all: 'unset', display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 12, fontWeight: 600, color: '#45685d' }}
          >
            <SlidersHorizontal size={13} />
            Tùy chỉnh thủ công (nâng cao){selectedEvent.expectedUpliftPct != null ? ` · Đang đặt +${decimal(selectedEvent.expectedUpliftPct)}%` : ''}
            <ChevronDown size={14} style={{ transform: showDecisionManualUplift ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
          </button>
          {showDecisionManualUplift && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              <input
                type="number"
                min="0"
                max="500"
                step="5"
                placeholder={selectedEvent.prediction ? `Tự động: +${selectedEvent.prediction.predictedUpliftPct}%` : 'Tự động'}
                value={decisionUplift}
                onChange={e => setDecisionUplift(e.target.value)}
                style={{ width: 145, padding: '6px 9px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 12 }}
              />
              <button type="button" disabled={saving} onClick={() => updateDecision(selectedEvent, selectedEvent.decision || 'JOIN', decisionUplift)} style={{ fontSize: 12, padding: '6px 10px' }}>
                Lưu mức tùy chỉnh
              </button>
              {selectedEvent.expectedUpliftPct != null && (
                <button type="button" disabled={saving} onClick={() => { setDecisionUplift(''); updateDecision(selectedEvent, selectedEvent.decision || 'JOIN', '') }} style={{ fontSize: 12, padding: '6px 10px' }}>
                  Dùng lại dự báo tự động
                </button>
              )}
            </div>
          )}
        </div>
      </div>}

      {selectedEvent.source === 'shop' && selectedEvent.id && <div className={styles.salesCalendarModalActions} style={{ marginTop: 16 }}>
        <button type="button" disabled={saving} onClick={() => deleteEvent(selectedEvent)} style={{ color: '#b91c1c' }}><Trash2 size={14} /> Xóa sự kiện</button>
        <button type="button" disabled={saving} onClick={() => openEditForm(selectedEvent)}><Pencil size={14} /> Chỉnh sửa</button>
      </div>}
    </section></div>}

    {selectedDate && <div className={styles.salesCalendarBackdrop} onMouseDown={event => { if (event.target === event.currentTarget) setSelectedDate(null) }}><section className={styles.salesCalendarModal} role="dialog" aria-modal="true" aria-labelledby="sale-day-title"><div className={styles.salesCalendarModalHeading}><div><span className={styles.eyebrow}>CÁC ĐỢT SALE TRÙNG NGÀY</span><h3 id="sale-day-title">Ngày {formatDate(selectedDate)}</h3></div><button type="button" aria-label="Đóng" onClick={() => setSelectedDate(null)}><X size={18} /></button></div><div className={styles.salesCalendarDayList}>{selectedDayEvents.map(event => <button type="button" key={event.eventKey} onClick={() => { setSelectedDate(null); setSelectedEvent(event) }}><span>{event.name}<small>{platformLabel(event.platform)} · {event.source === 'shop' ? 'Shop tạo' : event.kind}</small></span><ChevronRight size={16} /></button>)}</div><button type="button" className={styles.salesCalendarDayAdd} onClick={() => { const date = selectedDate; setSelectedDate(null); openCreateForm(date) }}><Plus size={15} /> Thêm đợt sale trùng ngày</button></section></div>}
  </div>
}
