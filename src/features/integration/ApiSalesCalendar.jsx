import underline from '@/shared/ui/underline-fields.module.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Popover } from 'radix-ui'
import { ArrowUpRight, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, MessageCircle, Pencil, Plus, RefreshCw, SlidersHorizontal, Sparkles, Trash2, TrendingUp, X } from 'lucide-react'
import { insightsApi } from '@/services/api/insights'
import { inventoryApi } from '@/services/api/operations'
import { useI18n } from '@/shared/i18n'
import styles from './InsightsDemo.module.css'
import WorkspaceFilter from './WorkspaceFilter'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { Dialog, DialogContent, DialogTitle } from '@/shared/ui/dialog'
import { LoadingState } from '@/shared/ui/loading-state'
import { StatusBadge } from '@/shared/ui/status-badge'

const MONTHS_VI = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12']
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS_VI = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật']
const WEEKDAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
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

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function CalendarModal({ children, onClose, fallbackFocus, compact = false }) {
  const previousFocus = useRef(null)
  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent className={`${styles.salesCalendarModal} ${styles.calendarDialog} ${underline.fields} ${compact ? styles.calendarEventDialog : ''}`} showCloseButton={false} aria-describedby={undefined} data-calendar-dialog
      onOpenAutoFocus={() => { previousFocus.current = document.activeElement }}
      onCloseAutoFocus={event => {
        event.preventDefault()
        requestAnimationFrame(() => {
          if (!document.querySelector('[data-calendar-dialog][data-state="open"]')) {
            (previousFocus.current?.isConnected ? previousFocus.current : fallbackFocus.current)?.focus()
          }
        })
      }}>
      {children}
    </DialogContent>
  </Dialog>
}

export default function ApiSalesCalendar() {
  const { t, locale, lang, pick } = useI18n()
  const addEventRef = useRef(null)
  const months = lang === 'vi' ? MONTHS_VI : lang === 'en' ? MONTHS_EN : Array.from({ length: 12 }, (_, month) => new Intl.DateTimeFormat(locale, { month: 'long' }).format(new Date(2026, month, 1)))
  const weekdays = lang === 'vi' ? WEEKDAYS_VI : lang === 'en' ? WEEKDAYS_EN : Array.from({ length: 7 }, (_, day) => new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(2026, 10, 2 + day)))
  const money = value => new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value || 0))
  const number = value => new Intl.NumberFormat(locale).format(Number(value || 0))
  const decimal = value => {
    if (value == null) return '—'
    const fixed = Number(value).toFixed(1)
    return lang === 'vi' ? fixed.replace('.', ',') : fixed
  }
  const platformLabel = platform => {
    if (platform === 'SHOPEE') return 'Shopee'
    if (platform === 'TIKTOK_SHOP') return 'TikTok Shop'
    return t('insights.common.bothPlatforms')
  }
  const formatDate = date => {
    if (!date) return '—'
    return new Date(`${date}T00:00:00`).toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' })
  }
  const dateRange = (start, end) => (start === end ? formatDate(start) : `${formatDate(start)} – ${formatDate(end)}`)
  const confidenceMeta = confidence => {
    if (confidence === 'HIGH') return { label: t('insights.calendar.confidenceHigh'), tone: 'success' }
    if (confidence === 'MEDIUM') return { label: t('insights.calendar.confidenceMedium'), tone: 'warning' }
    return { label: t('insights.calendar.confidenceLow'), tone: 'confirmation' }
  }
  const predictionBasisText = prediction => {
    if (!prediction) return t('insights.calendar.basisFallback')
    if (prediction.source === 'HISTORICAL_SAME_TYPE') {
      const names = prediction.sampleEventNames?.length ? ` (${prediction.sampleEventNames.join(', ')})` : ''
      return t('insights.calendar.basisSameType', { count: prediction.sampleEventCount, names })
    }
    if (prediction.source === 'STORE_PEAK_PROFILE') {
      return t('insights.calendar.basisPeakProfile')
    }
    return t('insights.calendar.basisBenchmark')
  }
  const buildAskAiEventPrompt = event => {
    const plat = platformLabel(event.platform)
    return pick(
      `Shop có nên tham gia sự kiện "${event.name}" (${dateRange(event.startDate, event.endDate)}, ${plat}) không? Dựa trên tồn kho, giá vốn và phí từng sàn, nên đẩy SKU nào và giảm tối đa bao nhiêu % để không bị lỗ?`,
      `Should our store join "${event.name}" (${dateRange(event.startDate, event.endDate)}, ${plat})? Based on inventory, cost prices, and marketplace fees, which SKUs should we push and what is the max safe discount %?`
    )
  }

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
  const [summaryPeriod, setSummaryPeriod] = useState('MONTH')
  const [summaryPlatform, setSummaryPlatform] = useState('ALL')
  const [summaryWeek, setSummaryWeek] = useState('')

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
          setCalendarState(prev => ({ ...prev, loading: false, error: err?.message || t('insights.calendar.loadError') }))
        }
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [shownYear, shownMonth, reloadTick, t])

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
          setImpactState({ loading: false, error: err?.message || t('insights.calendar.impactLoadError'), data: null })
        }
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [selectedEvent, t])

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
      setReloadTick(tick => tick + 1)
    } catch (err) {
      setActionError(err?.message || t('insights.calendar.saveDecisionError'))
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
      setReloadTick(tick => tick + 1)
    } catch (err) {
      setActionError(err?.message || t('insights.calendar.saveEventError'))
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
      setReloadTick(tick => tick + 1)
    } catch (err) {
      setActionError(err?.message || t('insights.calendar.deleteEventError'))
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

  const monthStart = dateKey(new Date(shownYear, shownMonth, 1))
  const monthEnd = dateKey(new Date(shownYear, shownMonth + 1, 0))
  const shortDate = date => new Date(`${date}T00:00:00`).toLocaleDateString(locale, { day: '2-digit', month: '2-digit' })
  const weeks = []
  const weekCursor = new Date(shownYear, shownMonth, 1)
  weekCursor.setDate(weekCursor.getDate() - (weekCursor.getDay() + 6) % 7)
  while (dateKey(weekCursor) <= monthEnd) {
    const start = dateKey(weekCursor)
    const endDate = new Date(weekCursor)
    endDate.setDate(endDate.getDate() + 6)
    weeks.push({ start: start < monthStart ? monthStart : start, end: dateKey(endDate) > monthEnd ? monthEnd : dateKey(endDate) })
    weekCursor.setDate(weekCursor.getDate() + 7)
  }
  const activeWeek = weeks.find(week => week.start === summaryWeek)
    || weeks.find(week => week.start <= dateKey(now) && week.end >= dateKey(now))
    || weeks[0]
  const summaryStart = summaryPeriod === 'WEEK' ? activeWeek.start : monthStart
  const summaryEnd = summaryPeriod === 'WEEK' ? activeWeek.end : monthEnd
  const periodEvents = [...new Map(events.filter(event => event.startDate <= summaryEnd && event.endDate >= summaryStart).map(event => [event.eventKey, event])).values()]
  const includesPlatform = (event, platform) => event.platform === 'BOTH' || event.platform === platform
  const summaryEvents = periodEvents.filter(event => summaryPlatform === 'ALL' || includesPlatform(event, summaryPlatform))
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name, lang))
  const summaryUnavailable = calendarState.loading || Boolean(calendarState.error)

  const selectedDayEvents = selectedDate ? eventsByDate.get(selectedDate) || [] : []

  return <div className={`${styles.salesCalendar} ${styles.salesCalendarWorkspace}`}>
    <header className={styles.salesCalendarHero}>
      <div><h1>{pick('Lịch bán hàng & sự kiện', 'Sales calendar & events')}</h1></div>
      <div className={styles.salesCalendarHeroActions}>
        <Popover.Root>
          <Popover.Trigger asChild><button type="button" className={styles.calendarHelpButton} aria-label={pick('Hướng dẫn', 'Guide')}><CircleHelp size={16} /><span>{pick('Hướng dẫn', 'Guide')}</span></button></Popover.Trigger>
          <Popover.Portal><Popover.Content className={styles.calendarHelpContent} align="end" sideOffset={8} collisionPadding={16}>
            <p>{t('insights.calendar.subtitle')}</p>
            <p><strong>{t('insights.calendar.noticeBold')}</strong> {t('insights.calendar.noticeRest')}</p>
            <p><strong>{t('insights.calendar.overlapBold')}</strong> {t('insights.calendar.overlapRest')}</p>
            <p><strong>{t('insights.calendar.aiNoteBold')}</strong> {t('insights.calendar.aiNoteRest')}</p>
          </Popover.Content></Popover.Portal>
        </Popover.Root>
        <button type="button" className={styles.salesCalendarRefresh} aria-label={t('insights.common.refresh')} title={t('insights.common.refresh')} disabled={calendarState.loading} onClick={() => setReloadTick(tick => tick + 1)}><RefreshCw size={14} className={calendarState.loading ? styles.advisorSpin : ''} /></button>
        <button type="button" className={styles.salesCalendarAdd} aria-label={t('insights.calendar.addEvent')} ref={addEventRef} onClick={() => openCreateForm()}><Plus size={16} /> {pick('Thêm sự kiện', 'Add event')}</button>
      </div>
    </header>

    {calendarState.error && <div className={styles.advisorHistoryError} role="alert"><div><strong>{t('insights.calendar.errorTitle')}</strong><p>{calendarState.error}</p></div></div>}

    <div className={styles.calendarSplit}>
    <section className={styles.salesCalendarPlanner} aria-labelledby="sales-calendar-title">
      <div className={styles.salesCalendarPlannerHead}>
        <h2 id="sales-calendar-title" className="sr-only">{months[shownMonth]} {shownYear}</h2>
        <div className={styles.salesCalendarMonthControls}>
          <button type="button" aria-label={t('insights.calendar.prevMonth')} onClick={() => changeMonth(-1)}><ChevronLeft size={17} /></button>
          <WorkspaceFilter label={t('insights.calendar.selectMonth')} value={String(shownMonth)} onChange={value => setShownMonth(Number(value))} options={months.map((month, index) => ({ value: String(index), label: month }))} />
          <WorkspaceFilter label={t('insights.calendar.selectYear')} value={String(shownYear)} onChange={value => setShownYear(Number(value))} options={[shownYear - 1, shownYear, shownYear + 1].map(year => ({ value: String(year), label: String(year) }))} />
          <button type="button" aria-label={t('insights.calendar.nextMonth')} onClick={() => changeMonth(1)}><ChevronRight size={17} /></button>
        </div>
        <div className={styles.calendarToolbarMeta}>
          <div className={styles.salesCalendarLegend}><span><MarketplaceLogo marketplace="shopee" size={16} decorative /> Shopee</span><span><MarketplaceLogo marketplace="tiktok" size={16} decorative /> TikTok Shop</span><span><i className={styles.salesCalendarLegendBoth} /> {t('insights.common.bothPlatforms')}</span><span><i className={styles.salesCalendarLegendShop} /> {t('insights.calendar.shopEventLegend')}</span></div>
          {seasonNotes.length > 0 && <Popover.Root>
            <Popover.Trigger asChild><button type="button" className={styles.calendarSeasonTrigger}><Sparkles size={14} />{t('insights.calendar.seasonNotesLabel')} ({seasonNotes.length})<ChevronDown size={13} /></button></Popover.Trigger>
            <Popover.Portal><Popover.Content className={styles.calendarHelpContent} align="end" sideOffset={8} collisionPadding={16} onCloseAutoFocus={event => event.preventDefault()}>
              <div className={styles.calendarSeasonList}>{seasonNotes.map(note => <Popover.Close asChild key={note.eventKey}>
                <button type="button" className={styles.calendarSeasonItem} onClick={() => setSelectedEvent({ ...note, source: 'platform', isPast: false, isOngoing: true })}>{note.name}<small>{platformLabel(note.platform)}</small></button>
              </Popover.Close>)}</div>
            </Popover.Content></Popover.Portal>
          </Popover.Root>}
        </div>
      </div>

      {calendarState.loading ? <LoadingState title={t('insights.common.loadingDots')} /> : <div className={styles.calendarGridScroll} role="region" aria-label={t('insights.calendar.plannerTitle')} tabIndex={0}><div className={styles.salesCalendarGrid}>
        {weekdays.map((day, index) => <div className={styles.salesCalendarWeekday} data-sunday={index === 6 || undefined} key={day}>{day}</div>)}
        {calendarDays.map(cell => {
          if (cell.blank) return <div className={styles.salesCalendarBlank} key={cell.key} />
          const dayEvents = eventsByDate.get(cell.date) || []
          const visible = dayEvents.slice(0, 2)
          const isToday = cell.date === dateKey(now)
          const isSunday = new Date(`${cell.date}T00:00:00`).getDay() === 0
          return <div className={`${styles.salesCalendarDay} ${isToday ? styles.salesCalendarToday : ''}`} data-sunday={isSunday || undefined} key={cell.key}>
            <span className={styles.salesCalendarDayNumber}>{String(cell.day).padStart(2, '0')}</span>
            <div className={styles.salesCalendarDayEvents}>{visible.map(event => <button type="button" title={`${event.name} · ${platformLabel(event.platform)}`} className={`${styles.salesCalendarChip} ${event.source === 'shop' ? styles.salesCalendarChipShop : event.platform === 'SHOPEE' ? styles.salesCalendarChipShopee : event.platform === 'TIKTOK_SHOP' ? styles.salesCalendarChipTikTok : styles.salesCalendarChipBoth}`} onClick={() => { setActionError(''); setSelectedEvent(event) }} key={event.eventKey}><span>{event.name}</span>{event.source === 'platform' && event.decision && <i>{event.decision === 'JOIN' ? t('insights.calendar.joinLabel') : t('insights.calendar.skipLabel')}</i>}{event.source === 'marketplace_live' && <i>{t('insights.calendar.liveOnPlatform')}</i>}</button>)}</div>
            {dayEvents.length > 2 && <button type="button" className={styles.salesCalendarMore} onClick={() => setSelectedDate(cell.date)}>{t('insights.calendar.moreEvents', { count: dayEvents.length - 2 })}</button>}
          </div>
        })}
      </div>

      </div>}
      <p className={styles.calendarScrollHint}>{pick('Vuốt ngang để xem đầy đủ tuần.', 'Swipe horizontally to see the full week.')}</p>
    </section>



    <aside className={styles.calendarSummary} aria-label={pick('Thống kê sự kiện', 'Event summary')}>
      <header className={styles.calendarSummaryHeader}>
        <h2>{pick('Thống kê sự kiện', 'Event summary')}</h2>
        <span>{shortDate(summaryStart)} – {shortDate(summaryEnd)} · {shownYear}</span>
      </header>
      <div className={styles.calendarSummaryFilters}>
        <WorkspaceFilter label={pick('Kỳ thống kê', 'Summary period')} value={summaryPeriod} onChange={setSummaryPeriod} options={[
          { value: 'MONTH', label: pick('Theo tháng', 'Monthly') },
          { value: 'WEEK', label: pick('Theo tuần', 'Weekly') },
        ]} />
        <WorkspaceFilter label={pick('Sàn thống kê', 'Summary marketplace')} value={summaryPlatform} onChange={setSummaryPlatform} options={[
          { value: 'ALL', label: pick('Tất cả sàn', 'All marketplaces') },
          { value: 'SHOPEE', label: 'Shopee', icon: <MarketplaceLogo marketplace="shopee" size={16} decorative /> },
          { value: 'TIKTOK_SHOP', label: 'TikTok Shop', icon: <MarketplaceLogo marketplace="tiktok" size={16} decorative /> },
        ]} />
        {summaryPeriod === 'WEEK' && <WorkspaceFilter label={pick('Tuần thống kê', 'Summary week')} value={activeWeek.start} onChange={setSummaryWeek}
          options={weeks.map((week, index) => ({ value: week.start, label: `${pick('Tuần', 'Week')} ${index + 1} · ${shortDate(week.start)}–${shortDate(week.end)}` }))} />}
      </div>
      <div className={styles.calendarSummaryTotal}>
        <span>{pick('Tổng sự kiện', 'Total events')}</span>
        <output aria-label={pick('Tổng sự kiện trong kỳ', 'Total events in period')}>{summaryUnavailable ? '—' : number(summaryEvents.length)}</output>
      </div>
      <table className={styles.calendarSummaryTable} aria-label={pick('Số sự kiện theo sàn', 'Event count by marketplace')}>
        <thead><tr><th>{pick('Sàn', 'Marketplace')}</th><th>{pick('Sự kiện', 'Events')}</th></tr></thead>
        <tbody>
          {[
            ['SHOPEE', 'shopee', 'Shopee'],
            ['TIKTOK_SHOP', 'tiktok', 'TikTok Shop'],
          ].filter(([key]) => summaryPlatform === 'ALL' || summaryPlatform === key).map(([key, logo, label]) => <tr key={key}>
            <td><span><MarketplaceLogo marketplace={logo} size={16} decorative />{label}</span></td>
            <td>{summaryUnavailable ? '—' : number(summaryEvents.filter(event => includesPlatform(event, key)).length)}</td>
          </tr>)}
        </tbody>
      </table>
      <section className={styles.calendarSummaryEvents} aria-label={pick('Sự kiện trong kỳ', 'Events in period')}>
        <h3>{pick('Sự kiện trong kỳ', 'Events in period')}</h3>
        <div className={styles.calendarSummaryList}>
          {summaryUnavailable ? <p>{calendarState.loading ? t('insights.common.loadingDots') : pick('Chưa có dữ liệu thống kê.', 'Summary data is unavailable.')}</p>
            : summaryEvents.length ? summaryEvents.map(event => <button type="button" className={styles.calendarSummaryEvent} key={event.eventKey} onClick={() => { setActionError(''); setSelectedEvent(event) }}>
              <span>{event.name}</span>
              <small>
                {event.platform !== 'TIKTOK_SHOP' && <MarketplaceLogo marketplace="shopee" size={12} decorative />}
                {event.platform !== 'SHOPEE' && <MarketplaceLogo marketplace="tiktok" size={12} decorative />}
                {shortDate(event.startDate)}{event.startDate !== event.endDate ? ` – ${shortDate(event.endDate)}` : ''}
              </small>
            </button>)
              : <p>{pick('Không có sự kiện trong kỳ.', 'No events in this period.')}</p>}
        </div>
      </section>
    </aside>
    </div>

    {showForm && <CalendarModal onClose={() => setShowForm(false)} fallbackFocus={addEventRef}><div className={styles.salesCalendarModalHeading}><div><span className={styles.eyebrow}><CalendarDays size={14} /> {t('insights.calendar.modalEyebrow')}</span><DialogTitle asChild><h3>{form.id ? t('insights.calendar.editEventTitle') : t('insights.calendar.createEventTitle')}</h3></DialogTitle></div><button type="button" className={styles.advisorCloseButton} aria-label={t('insights.common.close')} onClick={() => setShowForm(false)}><X size={18} /></button></div>
      {actionError && <p role="alert" style={{ color: '#b91c1c', fontSize: 13, margin: '0 0 10px' }}>{actionError}</p>}
      <form onSubmit={saveEvent}>
        <label>{t('insights.calendar.eventNameLabel')}<input required maxLength={100} placeholder={t('insights.calendar.eventNamePlaceholder')} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label>
        <div className={styles.salesCalendarFormGrid}>
          <label>{t('insights.calendar.platformLabel')}<select value={form.platform} onChange={event => setForm({ ...form, platform: event.target.value })}><option value="BOTH">{t('insights.common.bothPlatforms')}</option><option value="SHOPEE">Shopee</option><option value="TIKTOK_SHOP">TikTok Shop</option></select></label>
          <label>{t('insights.calendar.eventTypeLabel')}<select value={form.eventType} onChange={event => setForm({ ...form, eventType: event.target.value })}><option value="Livestream">Livestream</option><option value="Khuyến mãi riêng">{pick('Khuyến mãi riêng', 'Shop promotion')}</option><option value="Chiến dịch sàn">{pick('Chiến dịch sàn', 'Marketplace campaign')}</option><option value="Ra mắt sản phẩm">{pick('Ra mắt sản phẩm', 'Product launch')}</option><option value="Khác">{pick('Khác', 'Other')}</option></select></label>
        </div>
        <div className={styles.salesCalendarFormGrid}>
          <label>{t('insights.calendar.startDateLabel')}<input required type="date" value={form.startDate} onChange={event => setForm({ ...form, startDate: event.target.value })} /></label>
          <label>{t('insights.calendar.endDateLabel')}<input type="date" min={form.startDate || undefined} value={form.endDate} onChange={event => setForm({ ...form, endDate: event.target.value })} /></label>
        </div>
        <div className={styles.salesCalendarFormGrid}>
          <label><span className={styles.calendarFieldLabel}>{t('insights.calendar.discountLabel')} <small>{t('insights.calendar.optional')}</small></span><input type="number" min="0" max="100" step="1" placeholder={t('insights.calendar.discountPlaceholder')} value={form.discountPercent} onChange={event => setForm({ ...form, discountPercent: event.target.value })} /></label>
          <label>{t('insights.calendar.scopeLabel')}
            <select value={form.appliesTo} onChange={event => setForm({ ...form, appliesTo: event.target.value, skuIds: event.target.value === 'ALL' ? [] : form.skuIds })}>
              <option value="ALL">{t('insights.calendar.scopeAll')}</option>
              <option value="SKU">{t('insights.calendar.scopeSku')}</option>
            </select>
          </label>
        </div>
        {form.appliesTo === 'SKU' && <div style={{ maxHeight: 140, overflowY: 'auto', border: '1px solid #dce8e1', borderRadius: 8, padding: 8, marginBottom: 10 }}>
          {skuOptions.length === 0 ? <small style={{ color: 'var(--color-muted-foreground)' }}>{t('insights.calendar.noSkusInWarehouse')}</small> : skuOptions.map(item => (
            <label key={item.skuId} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, padding: '3px 0', cursor: 'pointer' }}>
              <input type="checkbox" checked={form.skuIds.includes(item.skuId)} onChange={() => toggleSku(item.skuId)} style={{ width: 'auto' }} />
              <span><strong>{item.skuCode}</strong> · {item.productName}</span>
            </label>
          ))}
        </div>}
        <label><span className={styles.calendarFieldLabel}>{t('insights.calendar.notesLabel')} <small>{t('insights.calendar.optional')}</small></span><textarea maxLength={300} rows={2} placeholder={t('insights.calendar.notesPlaceholder')} value={form.details} onChange={event => setForm({ ...form, details: event.target.value })} /></label>

        <div className={styles.calendarAdvanced}>
          <button
            type="button"
            onClick={() => setShowFormManualUplift(prev => !prev)}
            style={{ all: 'unset', display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)' }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><SlidersHorizontal size={13} /> {t('insights.calendar.manualUpliftToggle')}</span>
            <ChevronDown size={14} style={{ transform: showFormManualUplift ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
          </button>
          {showFormManualUplift && (
            <div style={{ marginTop: 8 }}>
              <label style={{ fontSize: 12, margin: 0 }}>
                {t('insights.calendar.manualUpliftLabel')} <span>{t('insights.calendar.manualUpliftHint')}</span>
                <input type="number" min="0" max="500" step="5" placeholder={t('insights.calendar.manualUpliftPlaceholder')} value={form.expectedUpliftPct} onChange={event => setForm({ ...form, expectedUpliftPct: event.target.value })} />
              </label>
            </div>
          )}
        </div>

        <details className={styles.calendarGuide}><summary>{pick('Hướng dẫn', 'Guide')}</summary><p>{t('insights.calendar.formFootnote')}</p></details>
        <div className={styles.salesCalendarModalActions}><button type="submit" disabled={saving}><Check size={15} /> {saving ? t('insights.common.saving') : (form.id ? t('insights.common.saveChanges') : t('insights.calendar.addToCalendar'))}</button></div>
      </form>
    </CalendarModal>}

    {selectedEvent && <CalendarModal compact onClose={() => setSelectedEvent(null)} fallbackFocus={addEventRef}><div className={styles.salesCalendarModalHeading}><div><DialogTitle asChild><h3>{selectedEvent.name}</h3></DialogTitle></div><button type="button" className={styles.advisorCloseButton} aria-label={t('insights.common.close')} onClick={() => setSelectedEvent(null)}><X size={18} /></button></div>
      {actionError && <p role="alert" style={{ color: '#b91c1c', fontSize: 13, margin: '0 0 10px' }}>{actionError}</p>}
      <div className={styles.calendarEventMeta}>
        <span>
          {selectedEvent.platform !== 'TIKTOK_SHOP' && <MarketplaceLogo marketplace="shopee" size={14} decorative />}
          {selectedEvent.platform !== 'SHOPEE' && <MarketplaceLogo marketplace="tiktok" size={14} decorative />}
          {platformLabel(selectedEvent.platform)}
        </span>
        <span><CalendarDays size={14} />{dateRange(selectedEvent.startDate, selectedEvent.endDate)}</span>
      </div>
      {(selectedEvent.eventType || selectedEvent.discountPercent != null || selectedEvent.appliesTo === 'SKU' || selectedEvent.details) && <details className={styles.calendarGuide}>
        <summary>{pick('Thông tin bổ sung', 'Additional information')}</summary>
        <div className={styles.salesCalendarSaleDetails}>
          {selectedEvent.eventType && <p><span>{t('insights.calendar.detailType')}</span><strong>{selectedEvent.eventType}</strong></p>}
          {selectedEvent.discountPercent != null && <p><span>{t('insights.calendar.detailDiscount')}</span><strong>{selectedEvent.discountPercent}%</strong></p>}
          {selectedEvent.appliesTo === 'SKU' && <p><span>{t('insights.calendar.detailScope')}</span><strong>{t('insights.calendar.selectedSkuCount', { count: selectedEvent.skuIds?.length || 0 })}</strong></p>}
          {selectedEvent.details && <p><span>{t('insights.calendar.notesLabel')}</span><strong>{selectedEvent.details}</strong></p>}
        </div>
      </details>}
      {selectedEvent.source === 'marketplace_live' && <p className={styles.calendarReadonly}>{t('insights.calendar.liveReadonlyNote')}</p>}

      {!selectedEvent.isPast && selectedEvent.source !== 'marketplace_live' && (() => {
        const pred = selectedEvent.prediction
        const effectivePct = selectedEvent.effectiveUpliftPct ?? selectedEvent.expectedUpliftPct ?? pred?.predictedUpliftPct
        const isManual = selectedEvent.expectedUpliftPct != null
        const conf = confidenceMeta(pred?.confidence)
        return (
          <div className={styles.calendarForecast}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--color-muted-foreground)', fontWeight: 700, fontSize: 13 }}>
                <Sparkles size={15} /> {isManual ? pick('Dự báo tùy chỉnh', 'Custom forecast') : pick('Dự báo nhu cầu', 'Demand forecast')}
              </span>
              {!isManual && (
                <StatusBadge tone={conf.tone}>{conf.label}</StatusBadge>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: effectivePct != null ? 22 : 13, color: effectivePct != null ? '#7043a5' : 'var(--color-muted-foreground)', fontVariantNumeric: 'tabular-nums' }}>
                {effectivePct != null ? `+${decimal(effectivePct)}%` : pick('Chưa đủ dữ liệu', 'Not enough data')}
              </strong>
              <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>{effectivePct != null ? pick('nhu cầu sản phẩm', 'product demand') : ''}</span>
            </div>
            <details className={styles.calendarGuide}>
              <summary>{pick('Cơ sở dự báo', 'Forecast basis')}</summary>
            <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)', lineHeight: 1.5 }}>
              {isManual && pred
                ? t('insights.calendar.manualOverrideNote', { pct: decimal(pred.predictedUpliftPct) })
                : predictionBasisText(pred)}
            </p>
            {pred?.baselineDailyUnits != null && (
              <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>
                {t('insights.calendar.baselineVsEstimated', { base: decimal(pred.baselineDailyUnits), est: decimal(pred.estimatedDailyUnits) })}
              </p>
            )}
            </details>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              <Link
                aria-label={t('insights.calendar.simulateCta')}
                to={`/merchant/forecasts?tab=simulator&eventKey=${encodeURIComponent(selectedEvent.eventKey)}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 11px', borderRadius: 999, background: 'var(--color-foreground)', color: '#fff', fontSize: 12, fontWeight: 600, textDecoration: 'none' }}
              >
                {pick('Mô phỏng', 'Simulate')} <ArrowUpRight size={14} />
              </Link>
              <Link
                aria-label={t('insights.calendar.askAiCta')}
                to={`/merchant/forecasts?askAi=${encodeURIComponent(buildAskAiEventPrompt(selectedEvent))}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 11px', borderRadius: 999, border: '1px solid var(--color-border)', background: '#fff', color: 'var(--color-foreground)', fontSize: 12, fontWeight: 600, textDecoration: 'none' }}
              >
                <MessageCircle size={14} /> {pick('Hỏi OmniKat', 'Ask OmniKat')}
              </Link>
            </div>
          </div>
        )
      })()}

      {(selectedEvent.isPast || selectedEvent.isOngoing) && selectedEvent.source !== 'marketplace_live' && <div className={styles.calendarForecast}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, color: 'var(--color-muted-foreground)', fontWeight: 700, fontSize: 12 }}><TrendingUp size={15} /> {t('insights.calendar.actualImpactTitle')}</div>
        {impactState.loading && <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: 0 }}>{t('insights.calendar.actualImpactLoading')}</p>}
        {impactState.error && <p style={{ fontSize: 12, color: '#b91c1c', margin: 0 }}>{impactState.error}</p>}
        {impactState.data && impactState.data.state === 'AVAILABLE' && <div style={{ display: 'grid', gap: 6, fontSize: 12 }}>
          <div className={styles.calendarImpactGrid}>
            <div><span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>{t('insights.calendar.eventRevenue')}</span><strong>{money(impactState.data.eventRevenue)}</strong></div>
            <div><span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>{t('insights.calendar.validOrders')}</span><strong>{t('insights.calendar.validOrdersValue', { orders: number(impactState.data.eventOrders), units: number(impactState.data.eventUnits) })}</strong></div>
            <div><span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>{t('insights.calendar.vsNormalDay')}</span><strong style={{ color: Number(impactState.data.revenueUpliftPct || 0) >= 0 ? '#276749' : '#b42332' }}>{impactState.data.revenueUpliftPct == null ? '—' : `${Number(impactState.data.revenueUpliftPct) >= 0 ? '+' : ''}${impactState.data.revenueUpliftPct}%`}</strong></div>
          </div>
          <details className={styles.calendarGuide}>
            <summary>{pick('Chi tiết hiệu quả', 'Performance details')}</summary>
          <small style={{ color: 'var(--color-muted-foreground)' }}>
            {t('insights.calendar.dailyRevenueCompare', {
              event: money(impactState.data.eventDailyRevenue),
              days: impactState.data.baselineDays,
              base: money(impactState.data.baselineDailyRevenue),
              partial: impactState.data.baselineQuality === 'PARTIAL' ? t('insights.calendar.partialBaselineSuffix') : '',
            })}
          </small>
          {impactState.data.topSkus?.length > 0 && <div style={{ marginTop: 4 }}><span style={{ color: 'var(--color-muted-foreground)', fontSize: 11, fontWeight: 600 }}>{t('insights.calendar.topEventSkus')}</span>{impactState.data.topSkus.map(s => <div key={`${s.skuId ?? s.skuCode}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginTop: 2 }}><span>{s.skuCode} · {s.name}</span><strong>{number(s.units)} {pick('sp', 'units')}</strong></div>)}</div>}
          </details>
        </div>}
        {impactState.data && impactState.data.state === 'INSUFFICIENT_BASELINE' && <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: 0 }}>{t('insights.calendar.insufficientBaseline')}</p>}
      </div>}

      {selectedEvent.source === 'platform' && selectedEvent.templateKey && <div className={styles.salesCalendarJoinPrompt}>
        <strong>{pick('Kế hoạch tham gia', 'Participation plan')}</strong>
        <div>
          <button type="button" disabled={saving} className={`${styles.calendarJoinButton} ${selectedEvent.decision === 'JOIN' ? styles.salesCalendarJoinActive : ''}`} onClick={() => updateDecision(selectedEvent, 'JOIN')}><Check size={15} /> {t('insights.calendar.joinLabel')}</button>
          <button type="button" disabled={saving} className={`${styles.calendarSkipButton} ${selectedEvent.decision === 'SKIP' ? styles.salesCalendarSkipActive : ''}`} onClick={() => updateDecision(selectedEvent, 'SKIP')}><X size={15} /> {t('insights.calendar.skipLabel')}</button>
          {selectedEvent.decision && <button type="button" disabled={saving} onClick={() => updateDecision(selectedEvent, 'CLEAR')}>{t('insights.calendar.clearDecision')}</button>}
        </div>

        <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px dashed var(--color-border)' }}>
          <button
            type="button"
            onClick={() => setShowDecisionManualUplift(prev => !prev)}
            style={{ all: 'unset', display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)' }}
          >
            <SlidersHorizontal size={13} />
            {t('insights.calendar.manualAdvancedToggle')}{selectedEvent.expectedUpliftPct != null ? t('insights.calendar.manualCurrentSuffix', { pct: decimal(selectedEvent.expectedUpliftPct) }) : ''}
            <ChevronDown size={14} style={{ transform: showDecisionManualUplift ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
          </button>
          {showDecisionManualUplift && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              <input
                type="number"
                min="0"
                max="500"
                step="5"
                placeholder={selectedEvent.prediction ? t('insights.calendar.autoPlaceholder', { pct: selectedEvent.prediction.predictedUpliftPct }) : t('insights.calendar.autoWord')}
                value={decisionUplift}
                onChange={e => setDecisionUplift(e.target.value)}
                style={{ width: 145, padding: '6px 9px', borderRadius: 7, border: '1px solid var(--color-border)', fontSize: 12 }}
              />
              <button type="button" disabled={saving} onClick={() => updateDecision(selectedEvent, selectedEvent.decision || 'JOIN', decisionUplift)} style={{ fontSize: 12, padding: '6px 10px' }}>
                {t('insights.calendar.saveCustomUplift')}
              </button>
              {selectedEvent.expectedUpliftPct != null && (
                <button type="button" disabled={saving} onClick={() => { setDecisionUplift(''); updateDecision(selectedEvent, selectedEvent.decision || 'JOIN', '') }} style={{ fontSize: 12, padding: '6px 10px' }}>
                  {t('insights.calendar.resetAutoForecast')}
                </button>
              )}
            </div>
          )}
        </div>
      </div>}

      {selectedEvent.source === 'platform' && <details className={styles.calendarGuide}>
        <summary>{pick('Lưu ý', 'Notes')}</summary>
        <p>{t('insights.calendar.platformRefNote')}</p>
        {selectedEvent.templateKey && <p>{t('insights.calendar.joinPromptSubtitle')}</p>}
      </details>}

      {selectedEvent.source === 'shop' && selectedEvent.id && <div className={styles.salesCalendarModalActions} style={{ marginTop: 16 }}>
        <button type="button" disabled={saving} onClick={() => deleteEvent(selectedEvent)} style={{ color: '#b91c1c' }}><Trash2 size={14} /> {t('insights.calendar.deleteEvent')}</button>
        <button type="button" disabled={saving} onClick={() => openEditForm(selectedEvent)}><Pencil size={14} /> {t('insights.calendar.editEvent')}</button>
      </div>}
    </CalendarModal>}

    {selectedDate && <CalendarModal onClose={() => setSelectedDate(null)} fallbackFocus={addEventRef}><div className={styles.salesCalendarModalHeading}><div><span className={styles.eyebrow}>{t('insights.calendar.sameDayEyebrow')}</span><DialogTitle asChild><h3>{t('insights.calendar.dayTitle', { date: formatDate(selectedDate) })}</h3></DialogTitle></div><button type="button" className={styles.advisorCloseButton} aria-label={t('insights.common.close')} onClick={() => setSelectedDate(null)}><X size={18} /></button></div><div className={styles.salesCalendarDayList}>{selectedDayEvents.map(event => <button type="button" key={event.eventKey} onClick={() => { setSelectedDate(null); setSelectedEvent(event) }}><span>{event.name}<small>{platformLabel(event.platform)} · {event.source === 'shop' ? t('insights.calendar.shopCreated') : event.kind}</small></span><ChevronRight size={16} /></button>)}</div><button type="button" className={styles.salesCalendarDayAdd} onClick={() => { const date = selectedDate; setSelectedDate(null); openCreateForm(date) }}><Plus size={15} /> {t('insights.calendar.addSameDayEvent')}</button></CalendarModal>}
  </div>
}
