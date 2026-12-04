import { useEffect, useId, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useI18n } from '@/shared/i18n'
import css from './InsightsWorkspace.module.css'

export default function SalesSectionCarousel({ label, children }) {
  const { t, pick } = useI18n()
  const id = useId()
  const track = useRef(null)
  const [index, setIndex] = useState(0)
  const [height, setHeight] = useState(null)
  const selected = useRef(0)
  const viewportWidth = useRef(0)
  useEffect(() => {
    const node = track.current
    viewportWidth.current = node.clientWidth
    const observer = new ResizeObserver(() => {
      if (viewportWidth.current !== node.clientWidth) {
        viewportWidth.current = node.clientWidth
        node.scrollTo({ left: selected.current * node.clientWidth, behavior: 'instant' })
      }
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const labels = [pick('Tổng quan', 'Overview'), t('insights.sales.ordersPlaced'), t('insights.sales.receivedEstimate'), t('insights.sales.topProducts')]
  const short = [pick('Tổng quan', 'Overview'), pick('Đơn đặt', 'Orders'), pick('Thực nhận', 'Net payout'), pick('Bán chạy', 'Best sellers')]
  useEffect(() => {
    const panel = track.current.children[index]
    const observer = new ResizeObserver(() => setHeight(panel.getBoundingClientRect().height))
    observer.observe(panel)
    return () => observer.disconnect()
  }, [index])
  function select(next, focus = false) {
    const target = Math.max(0, Math.min(3, next))
    selected.current = target
    setIndex(target)
    track.current.scrollTo({ left: track.current.clientWidth * target, behavior: 'instant' })
    if (focus) document.getElementById(`${id}-tab-${target}`)?.focus()
  }
  return <>
    <div className={css.salesSections} role="tablist" aria-label={`${label} ${pick('các phần doanh thu', 'sales sections')}`}>
      {labels.map((name, step) => <button key={name} type="button" role="tab" id={`${id}-tab-${step}`} aria-controls={`${id}-panel-${step}`} aria-label={name} title={name} aria-selected={index === step} tabIndex={index === step ? 0 : -1} onClick={() => select(step)} onKeyDown={event => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { event.preventDefault(); select(index + (event.key === 'ArrowRight' ? 1 : -1), true) }
        if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); select(event.key === 'Home' ? 0 : 3, true) }
      }}>{short[step]}</button>)}
    </div>
    <div className={css.salesSlider} ref={track} style={height != null ? { height } : undefined} onScroll={event => {
      const node = event.currentTarget
      if (node.clientWidth !== viewportWidth.current) return
      selected.current = Math.max(0, Math.min(3, Math.round(node.scrollLeft / node.clientWidth)))
      setIndex(selected.current)
    }}>
      {children.map((child, step) => <div className={css.salesPanel} data-section={step === 3 ? 'products' : 'summary'} key={labels[step]} role="tabpanel" id={`${id}-panel-${step}`} aria-labelledby={`${id}-tab-${step}`} aria-hidden={step !== index}>{child}</div>)}
    </div>
    <div className={css.salesNavigation}>
      <button type="button" disabled={index === 0} aria-label={pick(`Phần trước của ${label}`, `${label} previous section`)} onClick={() => select(index - 1)}><ChevronLeft size={18} aria-hidden="true" /></button>
      <span aria-live="polite">{index + 1} / 4</span>
      <button type="button" disabled={index === 3} aria-label={pick(`Phần tiếp theo của ${label}`, `${label} next section`)} onClick={() => select(index + 1)}><ChevronRight size={18} aria-hidden="true" /></button>
    </div>
  </>
}
