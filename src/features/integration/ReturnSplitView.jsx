import { useState } from 'react'
import { ChevronRight, X } from 'lucide-react'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { Button } from '@/shared/ui/button'
import { useI18n } from '@/shared/i18n'
import { StatusBadge } from '@/shared/ui/status-badge'
import { dateTime, money } from './apiHelpers'
import css from './OrderHubWorkspace.module.css'
import demo from './ReturnHubDemo.module.css'

export default function ReturnSplitView({ rows, activeId, onSelect, labels, typeLabel, inspection, renderStatusDetails, renderActions }) {
  const { t } = useI18n()
  const [detailOpen, setDetailOpen] = useState(false)
  const active = rows.find(row => row.id === activeId) || rows[0]
  if (!active) return <p className={demo.splitEmpty}>{labels.empty}</p>

  return <>
    <div className={css.list} role="list" aria-label={labels.list}>
      {rows.map(row => <div role="listitem" key={row.id} className={css.listRow} data-active={detailOpen && row.id === active.id}>
        <button type="button" className={css.orderSelect} aria-expanded={detailOpen && row.id === active.id}
          onClick={() => { onSelect(row.id); setDetailOpen(true) }}>
          <span className={css.orderIdentity}><strong>{row.id}</strong><small>{labels.order(row.orderId)}</small></span>
          <span className={css.orderBuyer}><strong>{typeLabel(row)}</strong><small>{row.items.length} SKU</small></span>
          <span className={css.orderStatus}><StatusBadge status={row.rawStatus}>{row.meta.label}</StatusBadge><small>{dateTime(row.createdAt)}</small></span>
          <strong className={css.orderAmount}>{money(row.refundAmount)}</strong>
          <ChevronRight className={css.orderChevron} size={18} aria-hidden="true" />
        </button>
      </div>)}
    </div>
    <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
      <DialogContent placement="right" showCloseButton={false} className={css.drawer}>
        <section className={css.detail} aria-label={active.id} key={active.id}>
          <header className={css.detailHeader}>
            <div><DialogTitle>{active.id}</DialogTitle><DialogDescription>{labels.order(active.orderId)} · {typeLabel(active)}</DialogDescription></div>
            <div className={css.detailHeaderMeta}><StatusBadge status={active.rawStatus}>{active.meta.label}</StatusBadge>
              <DialogClose asChild><Button variant="ghost" size="icon-sm" aria-label={t('returns.common.backToList')}><X size={18} aria-hidden="true" /></Button></DialogClose></div>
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
          <footer className={css.detailActions} onClickCapture={() => setDetailOpen(false)}>{renderActions(active)}</footer>
        </section>
      </DialogContent>
    </Dialog>
  </>
}
