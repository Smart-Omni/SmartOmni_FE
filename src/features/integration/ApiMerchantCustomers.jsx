import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, Check, Pipette, Printer, QrCode, RefreshCw } from 'lucide-react'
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
const qrColorPresets = {
  foreground: ['#171717', '#234738', '#1e3a8a', '#7c3aed', '#db2777', '#ea580c'],
  background: ['#ffffff', '#f8fafc', '#fef3c7', '#ecfdf5', '#fce7f3', '#171717'],
  accent: ['#9a6b4c', '#234738', '#171717', '#2563eb', '#db2777', '#ea580c'],
}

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
    shape: 'square',
    foreground: '#171717',
    background: '#ffffff',
    accent: '#9a6b4c',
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
    if (!printCard({ ...card, image, tag: pick('THẺ THÀNH VIÊN', 'MEMBERSHIP CARD'), scan: pick('QUÉT MÃ', 'SCAN ME') })) setPrintFailed(true)
  }

  return <Dialog open onOpenChange={value => { if (!value) close() }}>
    <DialogContent className={own.dialog}>
      <div className={own.dialogHeader}>
        <DialogTitle>{pick('Thiết kế thẻ QR gói hàng', 'Design package QR card')}</DialogTitle>
        <DialogDescription>{pick('Chỉnh thẻ, xem trước rồi in. Thiết kế chỉ dùng cho lần in này.', 'Edit, preview, and print. This design is used for this print only.')}</DialogDescription>
      </div>
      <div className={own.editorLayout}>
        <div className={own.controls}>
          <div className={own.controlsIntro}>{pick('TÙY CHỈNH THẺ', 'CUSTOMIZE CARD')}</div>
          <section className={own.controlSection}>
            <h3><span>01</span>{pick('Nội dung card visit', 'Business card content')}</h3>
            <label>{pick('Tên cửa hàng', 'Shop name')}<input maxLength={50} value={card.footer} onChange={event => setField('footer', event.target.value)} /></label>
            <label>{pick('Tiêu đề', 'Heading')}<input maxLength={60} value={card.heading} onChange={event => setField('heading', event.target.value)} /></label>
            <label>{pick('Lời mời ngắn', 'Short invitation')}<textarea rows={2} maxLength={120} value={card.steps} onChange={event => setField('steps', event.target.value)} /></label>
          </section>
          <section className={own.controlSection}>
            <h3><span>02</span>{pick('Nội dung mã QR', 'QR content')}</h3>
            <label>{pick('Nội dung khi quét', 'Scanned content')}<textarea rows={3} maxLength={1000} value={card.content} onChange={event => setField('content', event.target.value)} /></label>
            <p className={own.hint}>{pick('Mặc định là liên kết đăng ký thành viên của cửa hàng. Có thể thay bằng liên kết hoặc văn bản khác.', 'Defaults to your shop’s membership sign-up link. You can enter another link or text.')}</p>
          </section>
          <section className={own.controlSection}>
            <h3><span>03</span>{pick('Hình dáng ô mã', 'QR module shape')}</h3>
            <fieldset className={own.shapeField}>
              <legend className="sr-only">{pick('Hình dáng', 'Shape')}</legend>
              <div className={own.shapeOptions}>{[
                ['square', pick('Vuông', 'Square')],
                ['rounded', pick('Bo góc', 'Rounded')],
                ['dots', pick('Chấm tròn', 'Dots')],
                ['diamond', pick('Kim cương', 'Diamond')],
                ['heart', pick('Trái tim', 'Heart')],
                ['clover', pick('Cỏ 4 lá', 'Four-leaf clover')],
              ].map(([value, label]) => <button className={own.shapeChoice} key={value} type="button" aria-pressed={card.shape === value} onClick={() => setField('shape', value)}><QrShapeIcon shape={value} /><span>{label}</span></button>)}</div>
            </fieldset>
            <p className={own.hint}>{pick('Các góc định vị vẫn giữ dạng vuông để máy quét dễ nhận diện.', 'Finder corners stay square for reliable scanning.')}</p>
          </section>
          <section className={own.controlSection}>
            <h3><span>04</span>{pick('Bảng màu', 'Colors')}</h3>
            <QrColorPicker label={pick('Màu mã', 'Code color')} value={card.foreground} presets={qrColorPresets.foreground} onChange={value => setField('foreground', value)} pick={pick} />
            <QrColorPicker label={pick('Màu nền QR', 'QR background')} value={card.background} presets={qrColorPresets.background} onChange={value => setField('background', value)} pick={pick} />
            <QrColorPicker label={pick('Màu điểm nhấn trên thẻ', 'Card accent')} value={card.accent} presets={qrColorPresets.accent} onChange={value => setField('accent', value)} pick={pick} />
            <p className={own.hint}>{pick('Để dễ quét, nên dùng mã màu tối trên nền sáng.', 'For reliable scanning, use a dark code on a light background.')}</p>
          </section>
        </div>
        <div className={own.previewArea}>
          <span className={own.previewLabel}>{pick('Xem trước card visit · 90 × 54 mm', 'Business card preview · 90 × 54 mm')}</span>
          <div className={own.visitCard} style={{ '--visit-accent': card.accent }}>
            <div className={own.visitCopy}>
              <span className={own.visitBrand}>{card.footer}</span>
              <div className={own.visitMessage}><strong>{card.heading}</strong><p>{card.steps}</p></div>
              <span className={own.visitTag}>{pick('THẺ THÀNH VIÊN', 'MEMBERSHIP CARD')}</span>
            </div>
            <div className={own.visitCode}>
              <div className={own.visitQr}>{image ? <img src={image} alt={pick('Mã QR xem trước', 'QR code preview')} /> : <p role="status">{loadFailed ? pick('Không tạo được mã QR.', 'Could not create QR code.') : card.content.trim() ? pick('Đang tạo mã QR…', 'Creating QR code…') : pick('Nhập nội dung để tạo mã QR.', 'Enter content to create a QR code.')}</p>}</div>
              <span>{pick('QUÉT MÃ', 'SCAN ME')}</span>
            </div>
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

function QrShapeIcon({ shape }) {
  const common = { fill: 'currentColor' }
  return <svg viewBox="0 0 24 24" width="25" height="25" aria-hidden="true">
    {shape === 'square' && <rect x="4" y="4" width="16" height="16" {...common} />}
    {shape === 'rounded' && <rect x="4" y="4" width="16" height="16" rx="5" {...common} />}
    {shape === 'dots' && <circle cx="12" cy="12" r="8" {...common} />}
    {shape === 'diamond' && <path d="M12 2 22 12 12 22 2 12Z" {...common} />}
    {shape === 'heart' && <path d="M12 21C9 18.5 2 14.2 2 8.6 2 3.8 8 2 12 6.7 16 2 22 3.8 22 8.6 22 14.2 15 18.5 12 21Z" {...common} />}
    {shape === 'clover' && <><circle cx="8.5" cy="8.5" r="4.6" {...common} /><circle cx="15.5" cy="8.5" r="4.6" {...common} /><circle cx="8.5" cy="15.5" r="4.6" {...common} /><circle cx="15.5" cy="15.5" r="4.6" {...common} /><circle cx="12" cy="12" r="3" {...common} /></>}
  </svg>
}

function QrColorPicker({ label, value, presets, onChange, pick }) {
  const light = hex => {
    const [red, green, blue] = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16))
    return red * .299 + green * .587 + blue * .114 > 160
  }
  return <fieldset className={own.colorPicker}>
    <legend>{label}</legend>
    <div className={own.colorChoices}>
      {presets.map(option => <button key={option} type="button" className={own.colorOption} style={{ '--swatch-color': option, color: light(option) ? '#171717' : '#ffffff' }} aria-label={`${label}: ${option}`} aria-pressed={value.toLowerCase() === option} onClick={() => onChange(option)}>{value.toLowerCase() === option && <Check size={12} aria-hidden="true" />}</button>)}
      <label className={own.customColor} title={pick('Chọn màu tùy chỉnh', 'Pick a custom color')}><Pipette size={14} aria-hidden="true" /><input type="color" value={value} aria-label={`${label} · ${pick('tùy chỉnh', 'custom')}`} onChange={event => onChange(event.target.value)} /></label>
      <output className={own.colorValue} aria-live="polite">{value.toUpperCase()}</output>
    </div>
  </fieldset>
}

function qrImage(qr, { shape, foreground, background }) {
  const size = qr.modules.size
  const margin = 4
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size + margin * 2} ${size + margin * 2}" shape-rendering="geometricPrecision">`, `<path fill="${background}" d="M0 0h${size + margin * 2}v${size + margin * 2}H0z"/>`]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!qr.modules.data[y * size + x]) continue
      const finder = (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7)
      const left = x + margin
      const top = y + margin
      if (finder || shape === 'square') parts.push(`<rect x="${left}" y="${top}" width="1" height="1" fill="${foreground}"/>`)
      else if (shape === 'rounded') parts.push(`<rect x="${left}" y="${top}" width="1" height="1" rx="0.25" fill="${foreground}"/>`)
      else if (shape === 'dots') parts.push(`<circle cx="${left + .5}" cy="${top + .5}" r="0.43" fill="${foreground}"/>`)
      else if (shape === 'diamond') parts.push(`<path d="M${left + .5} ${top + .04} ${left + .96} ${top + .5} ${left + .5} ${top + .96} ${left + .04} ${top + .5}Z" fill="${foreground}"/>`)
      else if (shape === 'heart') parts.push(`<path d="M${left + .5} ${top + .94}C${left + .38} ${top + .82} ${left + .04} ${top + .63} ${left + .04} ${top + .35}C${left + .04} ${top + .08} ${left + .34} ${top + .02} ${left + .5} ${top + .25}C${left + .66} ${top + .02} ${left + .96} ${top + .08} ${left + .96} ${top + .35}C${left + .96} ${top + .63} ${left + .62} ${top + .82} ${left + .5} ${top + .94}Z" fill="${foreground}"/>`)
      else if (shape === 'clover') parts.push(`<g fill="${foreground}"><circle cx="${left + .32}" cy="${top + .32}" r=".23"/><circle cx="${left + .68}" cy="${top + .32}" r=".23"/><circle cx="${left + .32}" cy="${top + .68}" r=".23"/><circle cx="${left + .68}" cy="${top + .68}" r=".23"/><circle cx="${left + .5}" cy="${top + .5}" r=".15"/></g>`)
    }
  }
  parts.push('</svg>')
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(parts.join(''))}`
}

/** Returns false when the browser blocks the print window. */
function printCard({ heading, steps, footer, content, accent, image, tag, scan }) {
  const popup = window.open('', '_blank', 'width=480,height=640')
  if (!popup) return false
  const doc = popup.document
  doc.title = heading
  doc.body.style.cssText = 'margin:0;padding:10mm;font-family:sans-serif'
  const add = (parent, element, text, style) => {
    const node = doc.createElement(element)
    node.textContent = text
    node.style.cssText = style
    parent.append(node)
    return node
  }
  const card = add(doc.body, 'div', '', `box-sizing:border-box;display:grid;grid-template-columns:1fr 35mm;width:90mm;height:54mm;overflow:hidden;border:1px solid #d8d3cc;border-top:2mm solid ${accent};background:#fffdf9;color:#171717`)
  const copy = add(card, 'div', '', 'box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;min-width:0;padding:5mm;overflow-wrap:anywhere')
  add(copy, 'strong', footer, 'font-size:9pt;letter-spacing:.03em')
  const message = add(copy, 'div', '', '')
  add(message, 'h1', heading, 'margin:0 0 2mm;font-size:13pt;line-height:1.2')
  add(message, 'p', steps, 'margin:0;font-size:7.5pt;line-height:1.4')
  add(copy, 'small', tag, `font-size:6pt;letter-spacing:.13em;color:${accent};font-weight:700`)
  const code = add(card, 'div', '', 'box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1mm;padding:3mm;border-left:1px solid #e5e0d8;background:#f8f5ef')
  const img = add(code, 'img', '', 'display:block;width:29mm;height:29mm')
  img.alt = content
  add(code, 'small', scan, `font-size:6pt;letter-spacing:.13em;color:${accent};font-weight:700`)
  img.onload = () => { popup.focus(); popup.print() }
  img.src = image
  return true
}
