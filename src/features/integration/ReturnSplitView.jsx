import { useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useI18n } from '@/shared/i18n'
import css from './OrderHubWorkspace.module.css'
import { StatusBadge } from '@/shared/ui/status-badge'
import { money } from './apiHelpers'
import demo from './ReturnHubDemo.module.css'

export default function ReturnSplitView({ rows, activeId, onSelect, labels, typeLabel, inspection, renderStatusDetails, renderActions }) {
  const { t } = useI18n()
  const [mobileDetailId, setMobileDetailId] = useState(null)
  const heading = useRef(null)
  const list = useRef(null)
  const active = rows.find(row => row.id === activeId) || rows[0]
  if (!active) return <p className={demo.splitEmpty}>{labels.empty}</p>
  return <div className={css.split} data-detail-open={active.id === mobileDetailId}>
    <div ref={list} className={css.list} role="list" aria-label={labels.list}>
      {rows.map(row => <div role="listitem" key={row.id} className={css.listRow} data-active={row.id === active.id}><button type="button" className={css.orderSelect}
        aria-current={row.id === active.id ? 'true' : undefined} onClick={() => { onSelect(row.id); setMobileDetailId(row.id); if (window.matchMedia('(max-width: 800px)').matches) requestAnimationFrame(() => heading.current?.focus()) }}>
        <span className={css.rowLine}><strong>{row.id}</strong><span>{money(row.refundAmount)}</span></span>
        <span className={css.rowMeta}>{labels.order(row.orderId)}</span>
        <span className={css.rowLine}><StatusBadge status={row.rawStatus}>{row.meta.label}</StatusBadge><span>{row.items.length} SKU</span></span>
      </button></div>)}
    </div>
    <section className={css.detail} aria-label={active.id} key={active.id}>
      <header className={css.detailHeader}>
        <div><button type="button" className={css.back} onClick={() => { setMobileDetailId(null); requestAnimationFrame(() => list.current?.querySelector('[aria-current="true"]')?.focus()) }}><ArrowLeft size={16} />{t('returns.common.backToList')}</button><h2 ref={heading} tabIndex={-1}>{active.id}</h2><p>{labels.order(active.orderId)} · {typeLabel(active)}</p></div>
        <StatusBadge status={active.rawStatus}>{active.meta.label}</StatusBadge>
      </header>
      <div className={css.detailBody}>
      <div className={`${css.details} ${demo.returnDetailFacts}`}>
        <div><small>{labels.refund}</small><strong>{money(active.refundAmount)}</strong></div>
        <div><small>{labels.inspection}</small><strong>{inspection(active)}</strong></div>
        <div><small>{labels.tracking}</small><strong>{active.trackingNumber || '—'}</strong></div>
      </div>
      {renderStatusDetails(active)}
      {(active.reasonText || active.reason) && <p className={demo.returnReason}><small>{labels.reason}</small><span>{active.reasonText || active.reason}</span></p>}
      <div className={css.tableWrap}><table className={css.items}>
        <thead><tr><th>{labels.item}</th><th>{labels.quantity}</th></tr></thead>
        <tbody>{active.items.map((item, index) => <tr key={`${item.sku}-${index}`}>
          <td><strong>{item.name}</strong><p>{[item.sku, item.variant].filter(Boolean).join(' · ')}</p></td>
          <td>{item.qty}</td>
        </tr>)}</tbody>
      </table></div>
      </div>
      <footer className={css.detailActions}>{renderActions(active)}</footer>
    </section>
  </div>
}
