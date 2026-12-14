import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, Printer, QrCode, RefreshCw } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { StatusBadge } from '@/shared/ui/status-badge'
import { useI18n } from '@/shared/i18n'
import { loyaltyApi } from '@/services/api/loyalty'
import { channelLabel, storefrontUrl, tenantDisplayHost } from '@/services/api/storefront'
import { ResourceState } from './ShopeeShared'
import { VoucherFooter, VoucherToolbar, VoucherWorkspace } from './VoucherWorkspace'
import WorkspaceFilter from './WorkspaceFilter'
import { dateTime, money } from './apiHelpers'
import { useApiResource } from './useApiResource'
import { voucherStatusLabel } from './useVoucherTable'
import css from './VoucherWorkspace.module.css'
import own from './ApiMerchantCustomers.module.css'

const platformLabel = platform => ['shopee', 'tiktok_shop'].includes(platform) ? channelLabel(platform) : platform || '—'

/** The shop's customers who earned points. The backend masks email and phone until the customer consents. */
export default function ApiMerchantCustomers({ session }) {
  const [params, setParams] = useSearchParams()
  const customerId = params.get('customer')
  return customerId
    ? <CustomerDetail key={customerId} id={customerId} back={() => setParams({})} />
    : <CustomerList session={session} open={id => setParams({ customer: String(id) })} />
}

function CustomerList({ session, open }) {
  const { pick, locale } = useI18n()
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [scope, setScope] = useState('earned')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [printing, setPrinting] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(query.trim()); setPage(1) }, 300)
    return () => clearTimeout(timer)
  }, [query])

  const load = useCallback(signal => loyaltyApi.customers({
    ...(search ? { q: search } : {}), earned: scope === 'earned', page: page - 1, size: pageSize,
  }, signal), [search, scope, page, pageSize])
  const resource = useApiResource(load)
  const data = resource.data
  const number = value => data ? Number(value || 0).toLocaleString(locale) : '—'
  const table = {
    query, setQuery, page, setPage, pageSize,
    setPageSize: value => { setPageSize(Number(value)); setPage(1) },
    pageCount: Math.max(1, data?.totalPages || 1), filtered: { length: data?.totalElements || 0 },
  }
  return <VoucherWorkspace title={pick('Khách hàng', 'Customers')} actions={<>
    {session.tenantDomain && <Button variant="outline" onClick={() => setPrinting(true)}><QrCode size={16} aria-hidden="true" />{pick('Thẻ QR gói hàng', 'Package QR card')}</Button>}
    <Button className={css.refresh} variant="outline" size="icon-sm" aria-label={pick('Làm mới danh sách', 'Refresh list')} title={pick('Làm mới danh sách', 'Refresh list')} disabled={resource.loading} onClick={resource.reload}><RefreshCw size={16} aria-hidden="true" /></Button>
  </>} metrics={[
    { label: pick('Tổng thành viên', 'Total members'), value: number(data?.summary.members) },
    { label: pick('Đã tích điểm', 'Earned points'), value: number(data?.summary.earned) },
    { label: pick('Đồng ý chia sẻ liên hệ', 'Share contact details'), value: number(data?.summary.consented) },
  ]}>
    <VoucherToolbar table={table} label={pick('Tìm theo tên, mã thành viên, email, SĐT...', 'Search name, member code, email, phone...')}>
      <WorkspaceFilter label={pick('Nhóm khách hàng', 'Customer group')} value={scope} onChange={value => { setScope(value); setPage(1) }} options={[
        { value: 'earned', label: pick('Đã tích điểm', 'Earned points') },
        { value: 'all', label: pick('Tất cả thành viên', 'All members') },
      ]} />
    </VoucherToolbar>
    <div className={css.resource}><ResourceState resource={resource} /></div>
    {data && <>
      <div className={css.tableWrap}><table className={css.table} aria-label={pick('Danh sách khách hàng', 'Customer list')}>
        <thead><tr>{[pick('Khách hàng', 'Customer'), pick('Liên hệ', 'Contact'), pick('Hạng', 'Tier'), pick('Điểm', 'Points'), pick('Số đơn', 'Orders'), pick('Tổng chi tiêu', 'Total spent'), pick('Tích điểm gần nhất', 'Last earned')].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>
          {data.content.map(row => <tr key={row.customerId}>
            <th scope="row"><button type="button" className={own.link} onClick={() => open(row.customerId)}>{row.fullName || row.memberCode}</button><p><code>{row.memberCode}</code></p></th>
            <td>{row.email || '—'}<p>{row.phone || '—'}</p></td>
            <td>{row.tier}</td>
            <td>{number(row.totalPoints)}</td>
            <td>{number(row.claimedOrders)}</td>
            <td>{money(row.totalSpent)}</td>
            <td>{dateTime(row.lastClaimedAt)}</td>
          </tr>)}
          {!data.content.length && <tr><td colSpan={7} className={css.empty}>{search ? pick('Không có khách hàng phù hợp.', 'No matching customers.') : pick('Chưa có khách hàng nào tích điểm. Hãy bỏ thẻ QR vào gói hàng để mời khách.', 'No customer has earned points yet. Put the QR card in your packages to invite them.')}</td></tr>}
        </tbody>
      </table></div>
      <VoucherFooter table={table} label={pick('Phân trang khách hàng', 'Customer pagination')} />
    </>}
    {printing && <PackageQrDialog subdomain={session.tenantDomain} close={() => setPrinting(false)} />}
  </VoucherWorkspace>
}

function CustomerDetail({ id, back }) {
  const { t, pick, locale } = useI18n()
  const load = useCallback(signal => loyaltyApi.customer(id, signal), [id])
  const resource = useApiResource(load)
  const customer = resource.data?.customer
  const number = value => customer ? Number(value || 0).toLocaleString(locale) : '—'
  const facts = customer && [
    [pick('Mã thành viên', 'Member code'), <code key="code">{customer.memberCode}</code>],
    [pick('Hạng', 'Tier'), customer.tier],
    ['Email', <>{customer.email || '—'} <StatusBadge tone={customer.emailVerified ? 'success' : 'warning'}>{customer.emailVerified ? pick('Đã xác minh', 'Verified') : pick('Chưa xác minh', 'Not verified')}</StatusBadge></>],
    [pick('Số điện thoại (tự khai)', 'Phone (self-declared)'), customer.phone || '—'],
    [pick('Ngày tham gia', 'Joined'), dateTime(customer.joinedAt)],
    [pick('Tích điểm gần nhất', 'Last earned'), dateTime(customer.lastClaimedAt)],
  ]
  return <VoucherWorkspace title={customer?.fullName || pick('Chi tiết khách hàng', 'Customer detail')} actions={
    <Button variant="outline" onClick={back}><ArrowLeft size={16} aria-hidden="true" />{pick('Danh sách khách hàng', 'Customer list')}</Button>
  } metrics={[
    { label: pick('Điểm tích lũy', 'Points'), value: number(customer?.totalPoints) },
    { label: pick('Đơn đã tích điểm', 'Claimed orders'), value: number(customer?.claimedOrders) },
    { label: pick('Tổng chi tiêu', 'Total spent'), value: customer ? money(customer.totalSpent) : '—' },
  ]}>
    <div className={css.resource}><ResourceState resource={resource} /></div>
    {customer && <>
      <section className={own.section}>
        <h2>{pick('Thông tin khách hàng', 'Customer information')}</h2>
        {!customer.contactConsent && <p className={own.note} role="note">{pick('Khách chưa đồng ý chia sẻ thông tin liên hệ với cửa hàng nên email và số điện thoại được che.', 'This customer has not agreed to share contact details, so email and phone are masked.')}</p>}
        <dl className={own.facts}>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </section>
      <section className={own.section}>
        <h2>{pick('Chi tiêu theo sàn', 'Spend by marketplace')}</h2>
        {resource.data.spendByPlatform.length ? <dl className={own.facts}>{resource.data.spendByPlatform.map(item => <div key={item.platform}><dt>{platformLabel(item.platform)} · {number(item.orders)} {pick('đơn', 'orders')}</dt><dd>{money(item.amount)}</dd></div>)}</dl>
          : <p className={own.note}>{pick('Chưa có đơn nào.', 'No orders yet.')}</p>}
      </section>
      <DetailTable title={pick('Đơn đã tích điểm', 'Claimed orders')} empty={pick('Khách chưa tích điểm đơn nào.', 'No claimed orders yet.')}
        headings={[pick('Mã đơn', 'Order ID'), pick('Sàn', 'Marketplace'), pick('Giá trị', 'Amount'), pick('Điểm', 'Points'), pick('Thời gian', 'Time')]}
        rows={resource.data.orders.map(order => [order.orderId, [order.platformOrderId, platformLabel(order.platform), money(order.amount), number(order.points), dateTime(order.claimedAt)]])} />
      <DetailTable title={pick('Voucher đã nhận', 'Vouchers')} empty={pick('Khách chưa nhận voucher nào.', 'No vouchers yet.')}
        headings={[pick('Chiến dịch', 'Campaign'), pick('Sàn', 'Marketplace'), pick('Mã voucher', 'Voucher code'), pick('Trạng thái', 'Status'), pick('Thời gian', 'Time')]}
        rows={resource.data.vouchers.map(item => [item.id, [item.campaignName, platformLabel(item.platform), item.code || '—', <StatusBadge key="status" status={item.status}>{voucherStatusLabel(item.status, t)}</StatusBadge>, dateTime(item.requestedAt)]])} />
    </>}
  </VoucherWorkspace>
}

function DetailTable({ title, headings, rows, empty }) {
  return <section className={own.section}>
    <h2>{title}</h2>
    {rows.length ? <div className={own.scroll}><table className={css.table} aria-label={title}>
      <thead><tr>{headings.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{rows.map(([key, [first, ...rest]]) => <tr key={key}><th scope="row">{first}</th>{rest.map((cell, index) => <td key={headings[index + 1]}>{cell}</td>)}</tr>)}</tbody>
    </table></div> : <p className={own.note}>{empty}</p>}
  </section>
}

/** Card the shop puts in marketplace packages. Edits live only while this dialog is open. */
function PackageQrDialog({ subdomain, close }) {
  const { pick } = useI18n()
  const url = storefrontUrl(subdomain, '/auth/register/customer')
  const host = tenantDisplayHost(subdomain)
  const defaults = {
    heading: pick('Quét mã để tích điểm', 'Scan to earn points'),
    steps: pick('Đăng ký, xác minh email rồi nhập mã đơn hàng để nhận điểm đổi voucher.', 'Sign up, verify your email, then enter your order ID to earn points for vouchers.'),
    footer: host,
    content: url,
    template: 'classic',
    season: 'spring',
    shape: 'square',
    foreground: '#171717',
    background: '#ffffff',
  }
  const [card, setCard] = useState(defaults)
  const [qrLibrary, setQrLibrary] = useState(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [printFailed, setPrintFailed] = useState(false)
  const setField = (field, value) => setCard(current => ({ ...current, [field]: value }))

  useEffect(() => {
    let active = true
    import('qrcode').then(module => { if (active) setQrLibrary(module.default || module) }, () => { if (active) setLoadFailed(true) })
    return () => { active = false }
  }, [])

  const image = useMemo(() => {
    if (!qrLibrary || !card.content.trim()) return null
    try {
      return qrImage(qrLibrary.create(card.content.trim(), { errorCorrectionLevel: 'H' }), card)
    } catch {
      return null
    }
  }, [qrLibrary, card])

  function print() {
    if (!printCard({ ...card, image })) setPrintFailed(true)
  }

  return <Dialog open onOpenChange={value => { if (!value) close() }}>
    <DialogContent className={own.dialog}>
      <div className={own.dialogHeader}>
        <DialogTitle>{pick('Thiết kế thẻ QR gói hàng', 'Design package QR card')}</DialogTitle>
        <DialogDescription>{pick('Chỉnh thẻ, xem trước rồi in. Thiết kế chỉ dùng cho lần in này.', 'Edit, preview, and print. This design is used for this print only.')}</DialogDescription>
      </div>
      <div className={own.editorLayout}>
        <div className={own.controls}>
          <section className={own.controlSection}>
            <h3>{pick('Mẫu thẻ', 'Card template')}</h3>
            <fieldset className={own.shapeField}>
              <legend>{pick('Thiết kế', 'Design')}</legend>
              <div className={own.shapeOptions}>{[
                ['classic', pick('Cơ bản', 'Classic')],
                ['tree', pick('Cây', 'Tree')],
              ].map(([value, label]) => <button key={value} type="button" aria-pressed={card.template === value} onClick={() => setField('template', value)}>{label}</button>)}</div>
            </fieldset>
            {card.template === 'tree' && <fieldset className={own.shapeField}>
              <legend>{pick('Màu tán cây', 'Tree foliage')}</legend>
              <div className={own.shapeOptions}>{[
                ['spring', pick('Xuân · hồng', 'Spring · pink')],
                ['summer', pick('Hạ · xanh', 'Summer · green')],
                ['autumn', pick('Thu · vàng', 'Autumn · gold')],
              ].map(([value, label]) => <button key={value} type="button" aria-pressed={card.season === value} onClick={() => setField('season', value)}>{label}</button>)}</div>
            </fieldset>}
          </section>
          <section className={own.controlSection}>
            <h3>{pick('Nội dung thẻ', 'Card content')}</h3>
            <label>{pick('Tiêu đề', 'Heading')}<input maxLength={80} value={card.heading} onChange={event => setField('heading', event.target.value)} /></label>
            <label>{pick('Hướng dẫn', 'Instructions')}<textarea rows={3} maxLength={240} value={card.steps} onChange={event => setField('steps', event.target.value)} /></label>
            <label>{pick('Dòng cuối', 'Footer')}<input maxLength={80} value={card.footer} onChange={event => setField('footer', event.target.value)} /></label>
          </section>
          <section className={own.controlSection}>
            <h3>{pick('Mã QR', 'QR code')}</h3>
            <label>{pick('Nội dung khi quét', 'Scanned content')}<textarea rows={3} maxLength={1000} value={card.content} onChange={event => setField('content', event.target.value)} /></label>
            <p className={own.hint}>{pick('Mặc định là liên kết đăng ký thành viên của cửa hàng. Có thể thay bằng liên kết hoặc văn bản khác.', 'Defaults to your shop’s membership sign-up link. You can enter another link or text.')}</p>
            <fieldset className={own.shapeField}>
              <legend>{pick('Hình dáng', 'Shape')}</legend>
              <div className={own.shapeOptions}>{[
                ['square', pick('Vuông', 'Square')],
                ['rounded', pick('Bo góc', 'Rounded')],
                ['dots', pick('Chấm tròn', 'Dots')],
              ].map(([value, label]) => <button key={value} type="button" aria-pressed={card.shape === value} onClick={() => setField('shape', value)}>{label}</button>)}</div>
            </fieldset>
            <div className={own.colorOptions}>
              <label>{pick('Màu mã', 'Code color')}<span><input type="color" value={card.foreground} onChange={event => setField('foreground', event.target.value)} />{card.foreground}</span></label>
              <label>{pick('Màu nền', 'Background')}<span><input type="color" value={card.background} onChange={event => setField('background', event.target.value)} />{card.background}</span></label>
            </div>
            <p className={own.hint}>{pick('Để dễ quét, nên dùng mã màu tối trên nền sáng.', 'For reliable scanning, use a dark code on a light background.')}</p>
          </section>
        </div>
        <div className={own.previewArea}>
          <span className={own.previewLabel}>{pick('Xem trước bản in', 'Print preview')}</span>
          <div className={`${own.card} ${card.template === 'tree' ? own.treeCard : ''}`}>
            {card.template === 'tree' && <img className={own.treeArt} src={treeArtwork(card.season)} alt="" aria-hidden="true" />}
            <strong>{card.heading}</strong>
            {image ? <img src={image} alt={pick('Mã QR xem trước', 'QR code preview')} /> : <p role="status">{loadFailed ? pick('Không tạo được mã QR.', 'Could not create QR code.') : card.content.trim() ? pick('Đang tạo mã QR…', 'Creating QR code…') : pick('Nhập nội dung để tạo mã QR.', 'Enter content to create a QR code.')}</p>}
            <p>{card.steps}</p>
            <b>{card.footer}</b>
          </div>
          {printFailed && <p role="alert" className={own.note}>{pick('Không mở được bản in. Hãy cho phép cửa sổ bật lên rồi thử lại.', 'Could not open the print view. Allow pop-ups and try again.')}</p>}
          <div className={own.actions}>
            <Button variant="outline" onClick={() => setCard(defaults)}>{pick('Đặt lại', 'Reset')}</Button>
            <Button onClick={print} disabled={!image}><Printer size={16} aria-hidden="true" />{pick('In thẻ QR', 'Print QR card')}</Button>
          </div>
        </div>
      </div>
    </DialogContent>
  </Dialog>
}

function qrImage(qr, { shape, foreground, background }) {
  const size = qr.modules.size
  const margin = 4
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size + margin * 2} ${size + margin * 2}" shape-rendering="geometricPrecision">`, `<path fill="${background}" d="M0 0h${size + margin * 2}v${size + margin * 2}H0z"/>`]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!qr.modules.data[y * size + x]) continue
      const finder = (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7)
      if (shape === 'dots' && !finder) parts.push(`<circle cx="${x + margin + 0.5}" cy="${y + margin + 0.5}" r="0.43" fill="${foreground}"/>`)
      else parts.push(`<rect x="${x + margin}" y="${y + margin}" width="1" height="1"${shape === 'rounded' && !finder ? ' rx="0.25"' : ''} fill="${foreground}"/>`)
    }
  }
  parts.push('</svg>')
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(parts.join(''))}`
}

/** Decorative artwork stays outside the QR image and its quiet zone. */
function treeArtwork(season) {
  const colors = {
    spring: ['#ec9da5', '#f5c6c8', '#d87383', '#f9e5dd'],
    summer: ['#4e8b5b', '#8dbd76', '#34764c', '#c9dd9f'],
    autumn: ['#cc843f', '#edbf68', '#a75f37', '#f4d99a'],
  }[season] || ['#ec9da5', '#f5c6c8', '#d87383', '#f9e5dd']
  const leaves = Array.from({ length: 62 }, (_, index) => {
    const angle = index * 2.39996
    const radius = Math.sqrt((index + 1) / 62)
    const x = 150 + Math.cos(angle) * radius * 105
    const y = 53 + Math.sin(angle) * radius * 35
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${index % 5 === 0 ? 8 : 6}" fill="${colors[index % colors.length]}"/>`
  }).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 118" role="img"><path d="M49 108h202" stroke="#dad3c9" stroke-width="2"/><ellipse cx="150" cy="109" rx="48" ry="5" fill="#eee9e2"/><path d="M145 107c3-19 2-35-1-57h12c-3 22-4 39 1 57z" fill="#765448"/><path d="M150 78c-10-14-25-23-43-29m44 18c11-13 25-20 44-25m-44 15c-6-16-6-27-4-36" fill="none" stroke="#765448" stroke-width="5" stroke-linecap="round"/><ellipse cx="150" cy="52" rx="98" ry="36" fill="${colors[3]}"/>${leaves}<path d="M137 107c-9 0-16 3-24 5m48-5c9 0 16 3 24 5" fill="none" stroke="#765448" stroke-width="3" stroke-linecap="round"/></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** Returns false when the browser blocks the print window. */
function printCard({ heading, steps, footer, content, template, season, image }) {
  const popup = window.open('', '_blank', 'width=480,height=640')
  if (!popup) return false
  const doc = popup.document
  doc.title = heading
  doc.body.style.cssText = 'box-sizing:border-box;width:90mm;min-height:110mm;margin:12mm auto;padding:10mm;border:1px solid #d4d4d4;font-family:sans-serif;text-align:center;overflow-wrap:anywhere'
  const add = (tag, text, style) => {
    const node = doc.createElement(tag)
    node.textContent = text
    node.style.cssText = style
    doc.body.append(node)
    return node
  }
  const images = []
  if (template === 'tree') {
    const tree = add('img', '', 'display:block;width:70mm;height:28mm;object-fit:contain;margin:0 auto 4mm')
    tree.alt = ''
    images.push([tree, treeArtwork(season)])
  }
  add('h1', heading, 'font-size:22px;margin:0 0 12px')
  const img = add('img', '', 'width:60mm;height:60mm')
  img.alt = content
  add('p', steps, 'font-size:13px;margin:12px auto;max-width:70mm')
  add('strong', footer, 'font-size:14px')
  images.push([img, image])
  let remaining = images.length
  for (const [node, source] of images) {
    node.onload = () => { if (--remaining === 0) { popup.focus(); popup.print() } }
    node.src = source
  }
  return true
}
