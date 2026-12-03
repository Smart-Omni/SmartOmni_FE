import { useRef, useState } from 'react'
import { ArrowLeft, Check, ChevronDown, Clock, Package, Printer, RefreshCw, Search, Truck, X } from 'lucide-react'
import { DropdownMenu, Select } from 'radix-ui'
import { Button } from '@/shared/ui/button'
import { ChannelSelect } from '@/shared/ui/channel-select'
import { StatusBadge } from '@/shared/ui/status-badge'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { useI18n } from '@/shared/i18n'
import { dateTime, money } from './apiHelpers'
import { TiktokDetailTools } from './TiktokOrderDialogs'
import css from './OrderHubWorkspace.module.css'

const stageKeys = ['to_prepare', 'ready_pickup', 'stuck', 'cancel_request', 'shipping', 'completed', 'cancelled', 'returned', 'all']
const slaCards = ['OVERDUE', 'CRITICAL', 'TODAY', 'STUCK', 'ALL']
const slaFilters = ['ALL', 'OVERDUE', 'CRITICAL', 'TODAY', 'UNKNOWN']

function Filter({ label, value, onChange, options }) {
  return <Select.Root value={value} onValueChange={onChange}>
    <Select.Trigger className={css.filter} aria-label={label}><Select.Value /><ChevronDown size={14} /></Select.Trigger>
    <Select.Portal><Select.Content className={css.popup} position="popper" sideOffset={6} collisionPadding={16}>
      <Select.Viewport>{options.map(option => <Select.Item className={css.option} value={option.value} key={option.value}>
        <Select.ItemText>{option.label}</Select.ItemText><Select.ItemIndicator><Check size={14} /></Select.ItemIndicator>
      </Select.Item>)}</Select.Viewport>
    </Select.Content></Select.Portal>
  </Select.Root>
}

function OrderActionsMenu({ actions, onAction, order, busy, tiktokTools }) {
  const { t } = useI18n()
  const labels = { support: 'reportSupport', review: 'reviewCancellation', cancel: 'cancelOrder', escrow: 'viewEscrow' }
  if (!actions.length && !tiktokTools) return null
  return <DropdownMenu.Root><DropdownMenu.Trigger asChild><Button variant="outline" disabled={busy}>
    {t('orders.workspace.moreActions')}<ChevronDown size={14} /></Button></DropdownMenu.Trigger><DropdownMenu.Portal>
    <DropdownMenu.Content className={css.popup} align="start" sideOffset={6} collisionPadding={16}>
      {actions.map(type => <DropdownMenu.Item className={css.option} data-destructive={type === 'cancel'} key={type}
        onSelect={() => onAction(type, order)}>{t('orders.hub.actions.' + labels[type])}</DropdownMenu.Item>)}
      {tiktokTools && <>
        {actions.length > 0 && <DropdownMenu.Separator className={css.menuSeparator} />}
        {tiktokTools.stockItems.map(item => <DropdownMenu.Item className={css.option} key={`${item.skuId}:${item.price}`}
          onSelect={() => tiktokTools.openStock(item)}>{t('orders.tiktok.dialogs.updateStockBtn', { sku: item.sku })}</DropdownMenu.Item>)}
        <DropdownMenu.Item className={css.option} onSelect={tiktokTools.openEligibility}>{t('orders.common.checkAfterSalesEligibility')}</DropdownMenu.Item>
      </>}
    </DropdownMenu.Content></DropdownMenu.Portal>
  </DropdownMenu.Root>
}

export default function OrderHubWorkspace({ resource, channel, setChannel, orders, loadedCount, activeOrder, selectOrder,
  stage, setStage, stageCounts, slaFilter, setSlaFilter, metrics, sortBy, setSortBy, query, setQuery,
  selectedIds, toggleSelect, selectedCount, clearSelection, selectUrgent, pickingCount, onPicking, onBatch,
  onSync, onAction, busy, notices, disconnected, onConnect, page, nextPage, previousPage, hasNext, totalCount }) {
  const { t } = useI18n()
  const [mobileDetail, setMobileDetail] = useState(false)
  const heading = useRef(null)
  const listElement = useRef(null)
  const unavailable = resource.loading || Boolean(resource.error)
  const changeFilter = (setter, value) => { setter(value); clearSelection(); setMobileDetail(false) }
  const showOrder = order => {
    selectOrder(order.id)
    setMobileDetail(true)
    if (window.matchMedia('(max-width: 800px)').matches) requestAnimationFrame(() => heading.current?.focus())
  }
  const selectSla = id => {
    clearSelection()
    setStage(id === 'STUCK' ? 'stuck' : 'to_prepare')
    setSlaFilter(id === 'STUCK' || (slaFilter === id && stage === 'to_prepare') ? 'ALL' : id)
    setMobileDetail(false)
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
        <button type="button" className={css.metricLabel} aria-pressed={id === 'STUCK' ? stage === 'stuck' : stage === 'to_prepare' && slaFilter === id}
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
      <Filter label={t('orders.workspace.stageFilter')} value={stage} onChange={value => { changeFilter(setStage, value); setSlaFilter('ALL'); clearSelection() }}
        options={stageKeys.map(id => ({ value: id, label: `${t('orders.hub.stages.' + id)} (${stageCounts[id] ?? 0})` }))} />
      <Filter label={t('orders.workspace.slaFilter')} value={slaFilter} onChange={value => { changeFilter(setSlaFilter, value); if (value !== 'ALL') setStage('to_prepare') }}
        options={slaFilters.map(id => ({ value: id, label: t(id === 'ALL' ? 'orders.workspace.allSla' : 'orders.workspace.sla.' + id) }))} />
      <Filter label={t('orders.hub.filters.sortBy')} value={sortBy} onChange={setSortBy} options={[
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

    {resource.loading ? <div className={css.loading} role="status" aria-label={t('channels.resourceState.loading')}>
      {Array.from({ length: 4 }, (_, i) => <div className={css.skeleton} key={i} />)}
    </div> : resource.error ? <div className={css.empty}>
      <Package size={26} /><h2>{t('orders.workspace.loadError')}</h2><p role="alert">{resource.error}</p>
      <Button variant="outline" onClick={disconnected ? onConnect : resource.reload}>{t(disconnected ? 'orders.hub.actions.connectTiktok' : 'channels.resourceState.tryAgain')}</Button>
    </div> : !orders.length ? <div className={css.empty}><Package size={26} /><h2>{t('orders.common.noOrdersMatch')}</h2>
      <Button variant="outline" onClick={() => { setQuery(''); setSlaFilter('ALL'); setStage('all') }}>{t('orders.workspace.resetFilters')}</Button>
    </div> : <div className={css.split} data-detail-open={mobileDetail}>
      <div ref={listElement} className={css.list} role="list" aria-label={t('orders.workspace.orderList')}>
        {orders.map(order => <div className={css.listRow} role="listitem" key={order.id} data-active={activeOrder?.id === order.id}>
          {stage === 'to_prepare' && <label className={css.check}><input type="checkbox" aria-label={t('orders.hub.table.selectOrderAria', { id: order.id })}
            checked={selectedIds.has(order.id)} onChange={() => toggleSelect(order.id)} /></label>}
          <button className={css.orderSelect} type="button" aria-current={activeOrder?.id === order.id ? 'true' : undefined} onClick={() => showOrder(order)}>
            <span className={css.rowLine}><strong>{order.id}</strong><span>{money(order.totalAmount)}</span></span>
            <span className={css.rowMeta}>{order.buyerName} · {t('orders.workspace.itemCount', { count: order.items.reduce((sum, item) => sum + item.qty, 0) })}</span>
            <span className={css.rowLine}><StatusBadge status={order.rawStatus} tone={order.meta.tone}>{order.meta.label}</StatusBadge>
              <span className={css.rowDeadline} data-tone={order.sla?.bucket}>{order.sla?.label || order.stuck?.badge || (order.packed ? t('orders.hub.table.packed') : '')}</span>
            </span>
          </button>
        </div>)}
      </div>
      {activeOrder && <section className={css.detail} aria-label={t('orders.workspace.orderDetail')}>
        <header className={css.detailHeader}>
          <div><button type="button" className={css.back} onClick={() => { setMobileDetail(false); requestAnimationFrame(() => listElement.current?.querySelector('[aria-current="true"]')?.focus()) }}>
            <ArrowLeft size={16} />{t('orders.workspace.backToList')}</button>
            <h2 ref={heading} tabIndex={-1}>{t('orders.common.orderTitle', { id: activeOrder.id })}</h2>
            <p>{channel === 'SHOPEE' ? 'Shopee' : 'TikTok Shop'} · {dateTime(activeOrder.createdAt)}</p>
          </div><StatusBadge status={activeOrder.rawStatus} tone={activeOrder.meta.tone}>{activeOrder.meta.label}</StatusBadge>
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
          {(activeOrder.meta.hasLabel || activeOrder.trackingNumber) && <Button variant="outline" disabled={busy} onClick={() => onAction('print', activeOrder)}><Printer size={14} />{t('orders.hub.actions.printLabel')}</Button>}
          {channel === 'TIKTOK'
            ? <TiktokDetailTools key={activeOrder.id} orderId={activeOrder.id} items={activeOrder.items}
              renderMenu={tools => <OrderActionsMenu actions={extraActions} onAction={onAction} order={activeOrder} busy={busy} tiktokTools={tools} />} />
            : <OrderActionsMenu actions={extraActions} onAction={onAction} order={activeOrder} busy={busy} />}
          {activeOrder.meta.canPrepare && <Button disabled={busy} onClick={() => onAction('prepare', activeOrder)}><Truck size={14} />{t('orders.hub.actions.prepareOrder')}</Button>}
          {activeOrder.meta.canHandover && <Button disabled={busy} onClick={() => onAction('handover', activeOrder)}><Truck size={14} />{t('orders.hub.actions.handOver')}</Button>}
        </footer>
      </section>}
    </div>}
    <footer className={css.footer}><span>{t('orders.workspace.pageScope', { count: unavailable ? '—' : orders.length, loaded: unavailable ? '—' : loadedCount })}</span>
      <div className={css.pages}><Button variant="ghost" size="icon-sm" aria-label={t('orders.common.previousPage')} disabled={page === 1 || unavailable} onClick={() => { setMobileDetail(false); previousPage() }}><ArrowLeft size={14} /></Button>
        <span>{page}{totalCount != null && <span className={css.totalCount}> · {t('orders.common.ordersCountSuffix', { count: totalCount })}</span>}</span>
        <Button variant="ghost" size="icon-sm" aria-label={t('orders.common.nextPage')} disabled={!hasNext || unavailable} onClick={() => { setMobileDetail(false); nextPage() }}><ArrowLeft size={14} style={{ transform: 'rotate(180deg)' }} /></Button>
      </div>
    </footer>
  </section>
}
