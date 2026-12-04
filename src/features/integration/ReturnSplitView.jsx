import { StatusBadge } from '@/shared/ui/status-badge'
import { money } from './apiHelpers'
import demo from './ReturnHubDemo.module.css'

export default function ReturnSplitView({ rows, activeId, onSelect, labels, typeLabel, inspection, renderStatusDetails, renderActions }) {
  const active = rows.find(row => row.id === activeId) || rows[0]
  if (!active) return <p className={demo.splitEmpty}>{labels.empty}</p>
  return <div className={demo.returnSplit}>
    <div className={demo.returnList} aria-label={labels.list}>
      {rows.map(row => <button type="button" key={row.id} className={demo.returnListRow}
        aria-current={row.id === active.id ? 'true' : undefined} onClick={() => onSelect(row.id)}>
        <span className={demo.returnListTop}><strong>{row.id}</strong><b>{money(row.refundAmount)}</b></span>
        <span className={demo.returnListOrder}>{labels.order(row.orderId)}</span>
        <span className={demo.returnListBottom}><StatusBadge status={row.rawStatus}>{row.meta.label}</StatusBadge><span>{row.items.length} SKU</span></span>
      </button>)}
    </div>
    <section className={demo.returnDetail} aria-label={active.id} key={active.id}>
      <div className={demo.returnDetailHeader}>
        <div><h3>{active.id}</h3><p>{labels.order(active.orderId)} · {typeLabel(active)}</p></div>
        <StatusBadge status={active.rawStatus}>{active.meta.label}</StatusBadge>
      </div>
      <div className={demo.returnDetailFacts}>
        <div><small>{labels.refund}</small><strong>{money(active.refundAmount)}</strong></div>
        <div><small>{labels.inspection}</small><strong>{inspection(active)}</strong></div>
        <div><small>{labels.tracking}</small><strong>{active.trackingNumber || '—'}</strong></div>
      </div>
      {renderStatusDetails(active)}
      {(active.reasonText || active.reason) && <p className={demo.returnReason}><small>{labels.reason}</small><span>{active.reasonText || active.reason}</span></p>}
      <table className={demo.returnDetailItems}>
        <thead><tr><th>{labels.item}</th><th>{labels.quantity}</th></tr></thead>
        <tbody>{active.items.map((item, index) => <tr key={`${item.sku}-${index}`}>
          <td><strong>{item.name}</strong><span>{[item.sku, item.variant].filter(Boolean).join(' · ')}</span></td>
          <td>{item.qty}</td>
        </tr>)}</tbody>
      </table>
      <div className={demo.returnDetailActions}>{renderActions(active)}</div>
    </section>
  </div>
}
