import { useCallback, useEffect, useState } from 'react'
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

/** Card the shop puts in marketplace packages; the QR opens this shop's customer sign-up page. */
function PackageQrDialog({ subdomain, close }) {
  const { pick } = useI18n()
  const [image, setImage] = useState(null)
  const [failed, setFailed] = useState(false)
  const url = storefrontUrl(subdomain, '/auth/register/customer')
  const host = tenantDisplayHost(subdomain)
  const heading = pick('Quét mã để tích điểm', 'Scan to earn points')
  const steps = pick('Đăng ký, xác minh email rồi nhập mã đơn hàng để nhận điểm đổi voucher.', 'Sign up, verify your email, then enter your order ID to earn points for vouchers.')

  useEffect(() => {
    let active = true
    import('qrcode').then(module => (module.default || module).toDataURL(url, { width: 480, margin: 1 }))
      .then(value => { if (active) setImage(value) }, () => { if (active) setFailed(true) })
    return () => { active = false }
  }, [url])

  function print() {
    if (!printCard({ heading, steps, host, url, image })) setFailed(true)
  }

  return <Dialog open onOpenChange={value => { if (!value) close() }}>
    <DialogContent className={own.dialog}>
      <DialogTitle>{pick('Thẻ QR gói hàng', 'Package QR card')}</DialogTitle>
      <DialogDescription>{pick('In thẻ này và bỏ vào gói hàng bán trên sàn để mời khách đăng ký thành viên của cửa hàng.', 'Print this card and put it in marketplace packages to invite buyers to join your shop.')}</DialogDescription>
      <div className={own.card}>
        <strong>{heading}</strong>
        {image ? <img src={image} alt={url} /> : !failed && <p role="status">{pick('Đang tạo mã QR…', 'Creating QR code…')}</p>}
        <p>{steps}</p>
        <b>{host}</b>
      </div>
      {failed && <p role="alert" className={own.note}>{pick('Không in được thẻ. Hãy cho phép cửa sổ bật lên rồi thử lại.', 'Could not print the card. Allow pop-ups and try again.')}</p>}
      <Button onClick={print} disabled={!image}><Printer size={16} aria-hidden="true" />{pick('In thẻ QR', 'Print QR card')}</Button>
    </DialogContent>
  </Dialog>
}

/** Returns false when the browser blocks the print window. */
function printCard({ heading, steps, host, url, image }) {
  const popup = window.open('', '_blank', 'width=480,height=640')
  if (!popup) return false
  const doc = popup.document
  doc.title = heading
  doc.body.style.cssText = 'margin:24px;font-family:sans-serif;text-align:center'
  const add = (tag, text, style) => {
    const node = doc.createElement(tag)
    node.textContent = text
    node.style.cssText = style
    doc.body.append(node)
    return node
  }
  add('h1', heading, 'font-size:22px;margin:0 0 12px')
  const img = add('img', '', 'width:60mm;height:60mm')
  img.alt = url
  add('p', steps, 'font-size:13px;margin:12px auto;max-width:70mm')
  add('strong', host, 'font-size:14px')
  img.onload = () => { popup.focus(); popup.print() }
  img.src = image
  return true
}
