import { ResourceState } from './ShopeeShared'
import { useState } from 'react'
import { ChevronDown, ChevronRight, Clock, Package, Printer, RefreshCw, Search, Truck, X } from 'lucide-react'
import { Pagination } from '@/shared/ui/pagination'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { DropdownMenu } from 'radix-ui'
import { Button } from '@/shared/ui/button'
import { ChannelSelect } from '@/shared/ui/channel-select'
import { StatusBadge } from '@/shared/ui/status-badge'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { useI18n } from '@/shared/i18n'
import { dateTime, money } from './apiHelpers'
import css from './OrderHubWorkspace.module.css'
import WorkspaceFilter from './WorkspaceFilter'

const stageKeys = ['to_prepare', 'ready_pickup', 'stuck', 'cancel_request', 'shipping', 'completed', 'cancelled', 'returned', 'all']
const slaCards = ['OVERDUE', 'CRITICAL', 'TODAY', 'STUCK', 'ALL']
const slaFilters = ['ALL', 'OVERDUE', 'CRITICAL', 'TODAY', 'UNKNOWN']


function OrderActionsMenu({ actions, onAction, order, busy }) {
  const { t } = useI18n()
  const labels = { support: 'reportSupport', review: 'reviewCancellation', cancel: 'cancelOrder', escrow: 'viewEscrow' }
  if (!actions.length) return null
  return <DropdownMenu.Root><DropdownMenu.Trigger asChild><Button variant="outline" disabled={busy}>
    {t('orders.workspace.moreActions')}<ChevronDown size={14} /></Button></DropdownMenu.Trigger><DropdownMenu.Portal>
    <DropdownMenu.Content className={css.popup} align="start" sideOffset={6} collisionPadding={16}>
      {actions.map(type => <DropdownMenu.Item className={css.option} data-destructive={type === 'cancel'} key={type}
        onSelect={() => onAction(type, order)}>{t('orders.hub.actions.' + labels[type])}</DropdownMenu.Item>)}
    </DropdownMenu.Content></DropdownMenu.Portal>
  </DropdownMenu.Root>
}

export default function OrderHubWorkspace({ resource, channel, setChannel, orders, resultCount, activeOrder, selectOrder,
  stage, setStage, stageCounts, slaFilter, setSlaFilter, metrics, sortBy, setSortBy, query, setQuery,
  selectedIds, toggleSelect, selectedCount, clearSelection, selectUrgent, pickingCount, onPicking, onBatch,
  onSync, onAction, busy, notices, page, pageCount, onPageChange, pageSize }) {
  const { t } = useI18n()
  const [detailOpen, setDetailOpen] = useState(false)
  const unavailable = resource.loading || Boolean(resource.error)
  const changeFilter = (setter, value) => { setter(value); clearSelection(); setDetailOpen(false) }
  const showOrder = order => {
    selectOrder(order.id)
    setDetailOpen(true)
  }
  const runAction = (type, order) => { setDetailOpen(false); onAction(type, order) }
  const selectSla = id => {
    clearSelection()
    setStage(id === 'STUCK' ? 'stuck' : 'to_prepare')
    setSlaFilter(id === 'STUCK' || (slaFilter === id && stage === 'to_prepare') ? 'ALL' : id)
    setDetailOpen(false)
  }
  const extraActions = activeOrder ? [
    ...(activeOrder.stuck ? ['support'] : []),
    ...(activeOrder.meta.isCancelReq ? ['review'] : []),
    ...(activeOrder.meta.canCancel ? ['cancel'] : []),
    ...(channel === 'TIKTOK' && activeOrder.rawStatus === 'UNPAID' ? [] : ['escrow']),
  ] : []
  const slaDeadline = activeOrder?.meta.isCancelReq ? activeOrder.cancelRespondBy : activeOrder?.deadlineAt

  return <section className={css.workspace} aria-label={t('orders.workspace.title')}>
    <header className={css.header}>
      <h1>{t('orders.workspace.title')}</h1>
      <div className={css.actions}>
        {stage === 'to_prepare' && <DropdownMenu.Root><DropdownMenu.Trigger asChild><Button variant="outline" aria-label={t('orders.workspace.preparation')} disabled={unavailable}>
          <Package size={15} /><span className={css.desktopCopy}>{t('orders.workspace.preparation')}</span><span className={css.mobileCopy}>{t('orders.workspace.preparationShort')}</span><ChevronDown size={14} /></Button></DropdownMenu.Trigger>
          <DropdownMenu.Portal><DropdownMenu.Content className={css.popup} align="end" sideOffset={6} collisionPadding={16}>
            <DropdownMenu.Item className={css.option} disabled={!pickingCount} onSelect={onPicking}>{t('orders.hub.actions.pickingListCount', { count: pickingCount })}</DropdownMenu.Item>
            <DropdownMenu.Item className={css.option} disabled={!metrics.OVERDUE && !metrics.CRITICAL} onSelect={selectUrgent}>{t('orders.hub.actions.selectUrgent')}</DropdownMenu.Item>
          </DropdownMenu.Content></DropdownMenu.Portal>
        </DropdownMenu.Root>}
        <Button variant="outline" aria-label={t('orders.hub.actions.refreshList')} onClick={resource.reload} disabled={unavailable || busy}><RefreshCw size={15} /><span className={css.desktopCopy}>{t('orders.hub.actions.refreshList')}</span></Button>
        <DropdownMenu.Root><DropdownMenu.Trigger asChild><Button variant="outline" aria-label={t('orders.workspace.sync')} disabled={busy}>
          <RefreshCw size={15} /><span className={css.desktopCopy}>{t('orders.workspace.sync')}</span><span className={css.mobileCopy}>{t('orders.workspace.syncShort')}</span><ChevronDown size={14} />
        </Button></DropdownMenu.Trigger><DropdownMenu.Portal><DropdownMenu.Content className={css.popup} align="end" sideOffset={6} collisionPadding={16}>
          {['SHOPEE', 'TIKTOK'].map(source => <DropdownMenu.Item className={css.option} key={source} onSelect={() => onSync(source)}>
            <MarketplaceLogo marketplace={source === 'SHOPEE' ? 'shopee' : 'tiktok'} size={18} decorative />
            {t(source === 'SHOPEE' ? 'orders.hub.actions.syncShopee' : 'orders.hub.actions.syncTiktok')}
          </DropdownMenu.Item>)}
        </DropdownMenu.Content></DropdownMenu.Portal></DropdownMenu.Root>
      </div>
    </header>

    <section className={css.slaOverview} aria-label={t('orders.workspace.slaTitle')}>
      <div className={css.slaHeading}><h2><Clock size={16} />{t('orders.workspace.slaTitle')}</h2></div>
      <div className={css.metrics}>{slaCards.map(id => <div className={css.metric} key={id}>
        <button type="button" className={css.metricLabel} data-liquid-glass-tab=""
          data-gradient-rim={(id === 'STUCK' ? stage === 'stuck' : stage === 'to_prepare' && slaFilter === id) ? '' : undefined}
          aria-pressed={id === 'STUCK' ? stage === 'stuck' : stage === 'to_prepare' && slaFilter === id}
          disabled={unavailable || (['OVERDUE', 'CRITICAL', 'TODAY'].includes(id) && metrics.ALL > 0 && metrics.UNKNOWN === metrics.ALL)} onClick={() => selectSla(id)}>{t('orders.workspace.sla.' + id)}</button>
        <strong className={css.metricValue} data-tone={{ OVERDUE: 'error', CRITICAL: 'warning', TODAY: 'today', STUCK: 'processing' }[id]}>{unavailable || (['OVERDUE', 'CRITICAL', 'TODAY'].includes(id) && metrics.ALL > 0 && metrics.UNKNOWN === metrics.ALL) ? '—' : metrics[id]}</strong>
        <span>{t('orders.workspace.slaHints.' + id)}</span>
      </div>)}</div>
      {!unavailable && metrics.UNKNOWN > 0 && <p className={css.slaMissing}>{t('orders.workspace.missingDeadlines', { count: metrics.UNKNOWN })}</p>}
    </section>

    <div className={css.toolbar}>
      <div className={css.search}><Search size={16} /><input type="search" aria-label={t('orders.hub.filters.quickSearch')}
        value={query} onChange={event => changeFilter(setQuery, event.target.value)} placeholder={t('orders.hub.filters.quickSearchPlaceholder')} />
        {query && <Button variant="ghost" size="icon-sm" aria-label={t('orders.workspace.clearSearch')} onClick={() => changeFilter(setQuery, '')}><X size={14} /></Button>}
      </div>
      <WorkspaceFilter label={t('orders.workspace.stageFilter')} value={stage} onChange={value => { changeFilter(setStage, value); setSlaFilter('ALL'); clearSelection() }}
        options={stageKeys.map(id => ({ value: id, label: `${t('orders.hub.stages.' + id)} (${stageCounts[id] ?? 0})` }))} />
      <WorkspaceFilter label={t('orders.workspace.slaFilter')} value={slaFilter} onChange={value => { changeFilter(setSlaFilter, value); if (value !== 'ALL') setStage('to_prepare') }}
        options={slaFilters.map(id => ({ value: id, label: t(id === 'ALL' ? 'orders.workspace.allSla' : 'orders.workspace.sla.' + id) }))} />
      <WorkspaceFilter label={t('orders.hub.filters.sortBy')} value={sortBy} onChange={setSortBy} options={[
        { value: 'SLA_ASC', label: t('orders.workspace.sortSla') },
        { value: 'NEWEST', label: t('orders.hub.filters.sortNewest') },
        { value: 'AMOUNT_DESC', label: t('orders.hub.filters.sortAmountDesc') },
      ]} />
      <div className={css.channel}><ChannelSelect value={channel === 'SHOPEE' ? 'shopee' : 'tiktok-shop'}
        onValueChange={value => setChannel(value === 'shopee' ? 'SHOPEE' : 'TIKTOK')} label={t('orders.hub.filters.orderSource')} /></div>
    </div>

    {stage === 'to_prepare' && selectedCount > 0 && !unavailable && <div className={css.batchTools}>
      <span>{t('orders.workspace.selection', { count: selectedCount })}</span>
      <div className={css.actions}>
        <Button variant="outline" size="sm" onClick={onPicking}>{t('orders.hub.actions.pickingList')}</Button>
        <Button size="sm" disabled={busy} onClick={onBatch}><Truck size={14} />{t('orders.hub.actions.arrangeBatchCount', { count: selectedCount })}</Button>
        <Button variant="ghost" size="sm" onClick={clearSelection}>{t('orders.hub.actions.clearSelection')}</Button>
      </div>
    </div>}
    <div className={css.feedback}>{notices}</div>

    {resource.loading || resource.error ? <ResourceState resource={resource} marketplace={channel === 'shopee' ? 'shopee' : 'tiktok-shop'} /> : !orders.length ? <div className={css.empty}><Package size={26} /><h2>{t('orders.common.noOrdersMatch')}</h2>
      <Button variant="outline" onClick={() => { setQuery(''); setSlaFilter('ALL'); setStage('all') }}>{t('orders.workspace.resetFilters')}</Button>
    </div> : <div className={css.list} role="list" aria-label={t('orders.workspace.orderList')}>
        {orders.map(order => <div className={css.listRow} role="listitem" key={order.id} data-active={detailOpen && activeOrder?.id === order.id}>
          {stage === 'to_prepare' && <label className={css.check}><input type="checkbox" aria-label={t('orders.hub.table.selectOrderAria', { id: order.id })}
            checked={selectedIds.has(order.id)} onChange={() => toggleSelect(order.id)} /></label>}
          <button className={css.orderSelect} type="button" aria-expanded={detailOpen && activeOrder?.id === order.id} onClick={() => showOrder(order)}>
            <span className={css.orderIdentity}><strong>{order.id}</strong><small>{dateTime(order.createdAt)}</small></span>
            <span className={css.orderBuyer}><strong>{order.buyerName}</strong><small>{t('orders.workspace.itemCount', { count: order.items.reduce((sum, item) => sum + item.qty, 0) })}</small></span>
            <span className={css.orderStatus}><StatusBadge status={order.rawStatus} tone={order.meta.tone}>{order.meta.label}</StatusBadge>
              <small className={css.rowDeadline} data-tone={order.sla?.bucket}>{order.sla?.label || order.stuck?.badge || (order.packed ? t('orders.hub.table.packed') : '')}</small></span>
            <strong className={css.orderAmount}>{money(order.totalAmount)}</strong>
            <ChevronRight className={css.orderChevron} size={18} aria-hidden="true" />
          </button>
        </div>)}
    </div>}
    {activeOrder && <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
      <DialogContent placement="right" showCloseButton={false} className={css.drawer}>
      <section className={css.detail} aria-label={t('orders.workspace.orderDetail')}>
        <header className={css.detailHeader}>
          <div><DialogTitle>{t('orders.common.orderTitle', { id: activeOrder.id })}</DialogTitle>
            <DialogDescription>{channel === 'SHOPEE' ? 'Shopee' : 'TikTok Shop'} · {dateTime(activeOrder.createdAt)}</DialogDescription>
          </div><div className={css.detailHeaderMeta}><StatusBadge status={activeOrder.rawStatus} tone={activeOrder.meta.tone}>{activeOrder.meta.label}</StatusBadge>
            <DialogClose asChild><Button variant="ghost" size="icon-sm" aria-label={t('orders.workspace.backToList')}><X size={18} aria-hidden="true" /></Button></DialogClose></div>
        </header>
        <div className={css.detailBody}>
          <dl className={css.details}>
            <div><dt>{t('orders.hub.detail.recipient')}</dt><dd><strong>{activeOrder.buyerName}</strong><span>{activeOrder.buyerPhone || '—'}</span></dd></div>
            <div><dt>{t('orders.hub.detail.deliveryAddressMasked')}</dt><dd>{activeOrder.shippingAddress || '—'}</dd></div>
            <div><dt>{t('orders.hub.detail.shipping')}</dt><dd>{activeOrder.carrier}<span>{activeOrder.trackingNumber || t('orders.hub.detail.noTrackingYet')}</span></dd></div>
          </dl>
          {(slaDeadline || activeOrder.meta.canPrepare) && <p className={css.slaNotice} data-tone={activeOrder.sla?.bucket || 'unknown'}><Clock size={15} />
            <span>{activeOrder.sla?.label || (slaDeadline ? t('orders.hub.detail.shipBy') : t('orders.workspace.noSla'))}
              {slaDeadline && <span className={css.deadlineDate}> · {dateTime(slaDeadline)}</span>}</span>
          </p>}
          {activeOrder.stuck && <p className={css.slaNotice} data-tone="overdue">{activeOrder.stuck.reason}</p>}
          {activeOrder.buyerNote && <p className={css.note}>{activeOrder.buyerNote}</p>}
          {activeOrder.items.length ? <div className={css.tableWrap}><table className={css.items} aria-label={t('orders.hub.detail.itemsTableLabel')}>
            <thead><tr><th>{t('orders.hub.detail.colSkuItem')}</th><th>{t('orders.hub.detail.colQty')}</th><th>{t('orders.hub.detail.colUnitPrice')}</th><th>{t('orders.hub.detail.colAmount')}</th></tr></thead>
            <tbody>{activeOrder.items.map((item, i) => <tr key={i}><td><strong>{item.name}</strong><p>{item.sku} · {item.variant}</p></td>
              <td>{item.qty}</td><td>{money(item.price)}</td><td>{money(item.price * item.qty)}</td></tr>)}</tbody>
          </table></div> : <p className={css.note}>{t('orders.hub.detail.noItems')}</p>}
          <div className={css.total}><span>{t('orders.workspace.total')}</span><strong>{money(activeOrder.totalAmount)}</strong></div>
        </div>
        <footer className={css.detailActions}>
          {(activeOrder.meta.hasLabel || activeOrder.trackingNumber) && <Button variant="outline" disabled={busy} onClick={() => runAction('print', activeOrder)}><Printer size={14} />{t('orders.hub.actions.printLabel')}</Button>}
          <OrderActionsMenu actions={extraActions} onAction={runAction} order={activeOrder} busy={busy} />
          {activeOrder.meta.canPrepare && <Button disabled={busy} onClick={() => runAction('prepare', activeOrder)}><Truck size={14} />{t('orders.hub.actions.prepareOrder')}</Button>}
          {activeOrder.meta.canHandover && <Button disabled={busy} onClick={() => runAction('handover', activeOrder)}><Truck size={14} />{t('orders.hub.actions.handOver')}</Button>}
        </footer>
      </section>
      </DialogContent>
    </Dialog>}
    <footer className={css.footer}><span>{t('orders.workspace.pageScope', { start: unavailable ? '—' : resultCount ? (page - 1) * pageSize + 1 : 0, end: unavailable ? '—' : Math.min(page * pageSize, resultCount), total: unavailable ? '—' : resultCount })}</span>
      <Pagination page={page} pageCount={pageCount} disabled={unavailable} label={t('orders.common.pagination')} previousLabel={t('orders.common.previousPage')} nextLabel={t('orders.common.nextPage')}
        pageLabel={number => t('orders.common.pageNumber', { page: number })} onPageChange={number => { setDetailOpen(false); onPageChange(number) }} />
      <span className={css.footerBalance} aria-hidden="true" />
    </footer>
  </section>
}
