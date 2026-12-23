import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, Copy, Download, Lock, Pipette, Printer, QrCode, RefreshCw, RotateCcw, RotateCw, Save, Users } from 'lucide-react'
import { MarketplaceLogo } from '@/shared/components/MarketplaceLogo'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { StatusBadge } from '@/shared/ui/status-badge'
import { useI18n } from '@/shared/i18n'
import { exportCsv } from '@/features/platform/lib/exportCsv'
import { Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { loyaltyApi } from '@/services/api/loyalty'
import { channelLabel, storefrontUrl, tenantDisplayHost } from '@/services/api/storefront'
import { ResourceState } from './ShopeeShared'
import { CARD_ICON_COMPONENTS, CARD_ICONS } from './membershipDesigns'
import { VoucherFooter, VoucherToolbar, VoucherWorkspace } from './VoucherWorkspace'
import WorkspaceFilter from './WorkspaceFilter'
import { dateTime, money, useApiAction } from './apiHelpers'
import { useApiResource } from './useApiResource'
import { voucherStatusLabel } from './useVoucherTable'
import css from './VoucherWorkspace.module.css'
import own from './ApiMerchantCustomers.module.css'

const platformLabel = platform => ['shopee', 'tiktok_shop'].includes(platform) ? channelLabel(platform) : platform || '—'
const platformLogoKey = platform => platform === 'tiktok_shop' ? 'tiktok' : platform === 'shopee' ? 'shopee' : null

function customerInitials(name, fallback = '') {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return String(fallback || '?').slice(0, 2).toUpperCase()
}

function tierTone(tier) {
  const key = String(tier || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  if (key.includes('diamond') || key.includes('kim cuong')) return 'diamond'
  if (key.includes('platinum') || key.includes('bach kim') || key.includes('elite')) return 'platinum'
  if (key.includes('gold') || key.includes('vang')) return 'gold'
  if (key.includes('bronze') || key.includes('dong')) return 'bronze'
  return 'silver'
}
const qrColorPresets = {
  foreground: ['#171717', '#234738', '#1e3a8a', '#7c3aed', '#db2777', '#ea580c'],
  background: ['#ffffff', '#f8fafc', '#fef3c7', '#ecfdf5', '#fce7f3', '#171717'],
  accent: ['#234738', '#171717', '#2563eb', '#7c3aed', '#db2777', '#ea580c'],
  textColor: ['#17372e', '#171717', '#1e3a8a', '#7c3aed', '#be123c', '#9a3412'],
}
const qrShapes = ['square', 'rounded', 'dots', 'diamond', 'heart', 'clover']
const qrStorageKey = subdomain => `smartomni.package-qr-card.v1:${String(subdomain || '').trim().toLowerCase()}`

function readSavedPackageQr(subdomain, defaults) {
  try {
    const raw = localStorage.getItem(qrStorageKey(subdomain))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const hex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : null
    const text = (value, max) => typeof value === 'string' ? value.slice(0, max) : null
    return {
      card: {
        heading: text(parsed.heading, 60) ?? defaults.heading,
        steps: text(parsed.steps, 120) ?? defaults.steps,
        footer: text(parsed.footer, 50) ?? defaults.footer,
        content: text(parsed.content, 1000) ?? defaults.content,
        shape: qrShapes.includes(parsed.shape) ? parsed.shape : defaults.shape,
        foreground: hex(parsed.foreground) ?? defaults.foreground,
        background: hex(parsed.background) ?? defaults.background,
        accent: hex(parsed.accent) ?? defaults.accent,
        textColor: hex(parsed.textColor) ?? defaults.textColor,
      },
      icon: CARD_ICONS.includes(parsed.icon) ? parsed.icon : 'Shield',
    }
  } catch {
    return null
  }
}

const EXPORT_PAGE_SIZE = 100 // The backend caps page size at 100.

/** Every member of the shop, whatever the on-screen search and filter are. */
async function fetchAllCustomers() {
  const customers = new Map()
  for (let page = 0, totalPages = 1; page < totalPages; page++) {
    const result = await loyaltyApi.customers({ earned: false, page, size: EXPORT_PAGE_SIZE })
    result.content.forEach(row => customers.set(row.customerId, row))
    totalPages = result.totalPages
  }
  return [...customers.values()]
}

// Spreadsheets turn "+84912…" and codes such as "0012345678" or "1234E56789" into numbers; keep them as text.
const csvPhone = phone => phone?.replace(/^\+84/, '(+84) ')
const csvCode = code => /^\d+(E\d+)?$/i.test(code || '') ? `'${code}` : code
const csvDate = value => value ? new Date(value).toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }) : ''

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
  const exporting = useApiAction()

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
  const exportAll = () => exporting.run(async () => {
    const customers = await fetchAllCustomers()
    exportCsv(`${pick('khach-hang', 'customers')}-${csvDate(Date.now()).slice(0, 10)}.csv`, [
      [
        pick('Mã thành viên', 'Member code'), pick('Họ tên', 'Full name'), 'Email', pick('Số điện thoại', 'Phone'),
        pick('Đồng ý chia sẻ liên hệ', 'Shares contact details'), pick('Hạng', 'Tier'), pick('Điểm', 'Points'),
        pick('Số đơn', 'Orders'), pick('Tổng chi tiêu (VND)', 'Total spent (VND)'),
        pick('Ngày tham gia', 'Joined'), pick('Tích điểm gần nhất', 'Last earned'),
      ],
      ...customers.map(row => [
        csvCode(row.memberCode), row.fullName, row.email, csvPhone(row.phone),
        row.contactConsent ? pick('Có', 'Yes') : pick('Không', 'No'), row.tier, row.totalPoints,
        row.claimedOrders, row.totalSpent, csvDate(row.joinedAt), csvDate(row.lastClaimedAt),
      ]),
    ])
    return customers.length
  }, count => pick(`Đã xuất ${count.toLocaleString(locale)} khách hàng.`, `Exported ${count.toLocaleString(locale)} customers.`))
  return <VoucherWorkspace title={pick('Khách hàng', 'Customers')} actions={<>
    {session.tenantDomain && <Button variant="outline" onClick={() => setPrinting(true)}><QrCode size={16} aria-hidden="true" />{pick('Thẻ QR gói hàng', 'Package QR card')}</Button>}
    <Button variant="outline" disabled={exporting.busy} onClick={exportAll}><Download size={16} aria-hidden="true" />{exporting.busy ? pick('Đang xuất...', 'Exporting...') : pick('Xuất CSV', 'Export CSV')}</Button>
    <Button className={css.refresh} variant="outline" size="icon-sm" aria-label={pick('Làm mới danh sách', 'Refresh list')} title={pick('Làm mới danh sách', 'Refresh list')} disabled={resource.loading} onClick={resource.reload}><RefreshCw size={16} aria-hidden="true" /></Button>
  </>} metrics={[
    { label: pick('Tổng thành viên', 'Total members'), value: number(data?.summary.members) },
    { label: pick('Đã tích điểm', 'Earned points'), value: number(data?.summary.earned) },
    { label: pick('Đồng ý chia sẻ liên hệ', 'Share contact details'), value: number(data?.summary.consented) },
  ]}>
    {exporting.feedback && <div className={css.resource}><Feedback value={exporting.feedback} /></div>}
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
  const [copiedCode, setCopiedCode] = useState(false)
  const [copiedVoucherId, setCopiedVoucherId] = useState(null)
  const copyTimerRef = useRef(null)
  const voucherCopyTimerRef = useRef(null)
  useEffect(() => () => {
    clearTimeout(copyTimerRef.current)
    clearTimeout(voucherCopyTimerRef.current)
  }, [])

  const number = value => customer ? Number(value || 0).toLocaleString(locale) : '—'
  const orders = resource.data?.orders || []
  const vouchers = resource.data?.vouchers || []
  const spendByPlatform = [...(resource.data?.spendByPlatform || [])].sort((a, b) => Number(b.amount || 0) - Number(a.amount || 0))
  const totalPlatformSpend = spendByPlatform.reduce((sum, item) => sum + Number(item.amount || 0), 0)
  const avgOrderValue = customer && Number(customer.claimedOrders) > 0
    ? money(Math.round(Number(customer.totalSpent || 0) / Number(customer.claimedOrders)))
    : null

  const copyMemberCode = () => {
    if (!customer?.memberCode || !navigator.clipboard?.writeText) return
    navigator.clipboard.writeText(customer.memberCode).then(() => {
      setCopiedCode(true)
      clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => setCopiedCode(false), 1500)
    }).catch(() => {})
  }

  const copyVoucherCode = (id, code) => {
    if (!code || !navigator.clipboard?.writeText) return
    navigator.clipboard.writeText(code).then(() => {
      setCopiedVoucherId(id)
      clearTimeout(voucherCopyTimerRef.current)
      voucherCopyTimerRef.current = setTimeout(() => setCopiedVoucherId(null), 1500)
    }).catch(() => {})
  }

  return <section className={own.detailWorkspace} aria-label={customer?.fullName || pick('Chi tiết khách hàng', 'Customer detail')}>
    <header className={own.detailHeader}>
      <div className={own.identityBlock}>
        {customer && <span className={own.avatar} aria-hidden="true">{customerInitials(customer.fullName, customer.memberCode)}</span>}
        <div className={own.identityText}>
          <div className={own.titleRow}>
            <h1>{customer?.fullName || customer?.memberCode || pick('Chi tiết khách hàng', 'Customer detail')}</h1>
            {customer?.tier && <span className={own.tierBadge} data-tier={tierTone(customer.tier)}>{customer.tier}</span>}
          </div>
          {customer && <div className={own.identityMeta}>
            <span className={own.metaCodeGroup}>
              <span>{pick('Mã thành viên', 'Member code')}</span>
              <code className={own.memberCode}>{customer.memberCode}</code>
              <button
                type="button"
                className={own.copyBtn}
                onClick={copyMemberCode}
                aria-label={pick('Sao chép mã thành viên', 'Copy member code')}
                title={copiedCode ? pick('Đã sao chép', 'Copied') : pick('Sao chép mã thành viên', 'Copy member code')}
              >
                {copiedCode ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
              </button>
            </span>
          </div>}
        </div>
      </div>
      <button
        type="button"
        className={own.backButton}
        onClick={back}
        aria-label={pick('Danh sách khách hàng', 'Customer list')}
        title={pick('Danh sách khách hàng', 'Customer list')}
      >
        <Users size={17} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </header>

    <div className={css.resource}><ResourceState resource={resource} /></div>

    {customer && <>
      <div className={own.kpiGrid}>
        <div className={own.kpiCard}>
          <span className={own.kpiLabel}>{pick('Điểm tích lũy', 'Points')}</span>
          <strong className={own.kpiValue}>{number(customer.totalPoints)}</strong>
          <span className={own.kpiSub}>{pick('Hạng hiện tại', 'Current tier')}: {customer.tier || '—'}</span>
        </div>
        <div className={own.kpiCard}>
          <span className={own.kpiLabel}>{pick('Tổng chi tiêu', 'Total spent')}</span>
          <strong className={own.kpiValue}>{money(customer.totalSpent)}</strong>
          <span className={own.kpiSub}>{avgOrderValue ? `${pick('Trung bình', 'Avg.')} ${avgOrderValue} / ${pick('đơn', 'order')}` : pick('Chưa phát sinh chi tiêu', 'No spend recorded')}</span>
        </div>
        <div className={own.kpiCard}>
          <span className={own.kpiLabel}>{pick('Đơn đã tích điểm', 'Claimed orders')}</span>
          <strong className={own.kpiValue}>{number(customer.claimedOrders)}</strong>
          <span className={own.kpiSub}>{customer.lastClaimedAt ? `${pick('Gần nhất', 'Latest')}: ${dateTime(customer.lastClaimedAt)}` : pick('Chưa tích điểm đơn nào', 'No claimed orders')}</span>
        </div>
        <div className={own.kpiCard}>
          <span className={own.kpiLabel}>{pick('Voucher đã nhận', 'Vouchers')}</span>
          <strong className={own.kpiValue}>{number(vouchers.length)}</strong>
          <span className={own.kpiSub}>{spendByPlatform.length ? `${spendByPlatform.length} ${pick('sàn phát sinh đơn', spendByPlatform.length === 1 ? 'active marketplace' : 'active marketplaces')}` : pick('Lịch sử đổi thưởng', 'Reward history')}</span>
        </div>
      </div>

      <div className={own.detailGrid}>
        <aside className={own.detailSidebar}>
          <section className={own.panelCard}>
            <header className={own.panelHeader}>
              <h2>{pick('Thông tin khách hàng', 'Customer information')}</h2>
            </header>
            <div className={own.panelBody}>
              {!customer.contactConsent && <div className={own.privacyNote} role="note">
                <Lock size={14} aria-hidden="true" />
                <span>{pick('Khách chưa đồng ý chia sẻ thông tin liên hệ với cửa hàng nên email và số điện thoại được che.', 'This customer has not agreed to share contact details, so email and phone are masked.')}</span>
              </div>}
              <dl className={own.infoList}>
                <div className={own.infoRow}>
                  <dt>Email</dt>
                  <dd className={own.emailCell}>
                    <span className={own.infoPrimary}>{customer.email || '—'}</span>
                    <StatusBadge tone={customer.emailVerified ? 'success' : 'warning'}>{customer.emailVerified ? pick('Đã xác minh', 'Verified') : pick('Chưa xác minh', 'Not verified')}</StatusBadge>
                  </dd>
                </div>
                <div className={own.infoRow}>
                  <dt>{pick('Số điện thoại', 'Phone')}</dt>
                  <dd>
                    <span className={customer.phone ? own.infoPrimary : own.infoMuted}>{customer.phone || '—'}</span>
                    <span className={own.selfDeclared}>{pick('Tự khai', 'Self-declared')}</span>
                  </dd>
                </div>
                <div className={own.infoRow}>
                  <dt>{pick('Chia sẻ liên hệ', 'Contact sharing')}</dt>
                  <dd><span className={own.infoPrimary}>{customer.contactConsent ? pick('Đã đồng ý', 'Consented') : pick('Đang ẩn liên hệ', 'Masked')}</span></dd>
                </div>
                <div className={own.infoRow}>
                  <dt>{pick('Ngày tham gia', 'Joined')}</dt>
                  <dd className={own.tabular}>{dateTime(customer.joinedAt)}</dd>
                </div>
                <div className={own.infoRow}>
                  <dt>{pick('Tích điểm gần nhất', 'Last earned')}</dt>
                  <dd className={own.tabular}>{dateTime(customer.lastClaimedAt)}</dd>
                </div>
              </dl>
            </div>
          </section>

          <section className={own.panelCard}>
            <header className={own.panelHeader}>
              <h2>{pick('Chi tiêu theo sàn', 'Spend by marketplace')}</h2>
            </header>
            <div className={own.panelBody}>
              {spendByPlatform.length ? <div className={own.platformList}>
                {spendByPlatform.map(item => {
                  const amount = Number(item.amount || 0)
                  const share = totalPlatformSpend > 0 ? Math.round((amount / totalPlatformSpend) * 100) : 0
                  const logo = platformLogoKey(item.platform)
                  return <div key={item.platform} className={own.platformItem}>
                    <div className={own.platformTop}>
                      <span className={own.platformIdentity}>
                        {logo && <MarketplaceLogo marketplace={logo} size={20} decorative />}
                        <strong>{platformLabel(item.platform)}</strong>
                        <span className={own.platformOrders}>{number(item.orders)} {pick('đơn', Number(item.orders) === 1 ? 'order' : 'orders')}</span>
                      </span>
                      <span className={own.platformAmount}>
                        <strong>{money(amount)}</strong>
                        <span>{share}%</span>
                      </span>
                    </div>
                    <div className={own.platformTrack} aria-hidden="true">
                      <span className={own.platformFill} style={{ width: `${Math.max(share, amount > 0 ? 4 : 0)}%` }} />
                    </div>
                  </div>
                })}
              </div> : <p className={own.emptyText}>{pick('Chưa có đơn nào.', 'No orders yet.')}</p>}
            </div>
          </section>
        </aside>

        <div className={own.detailMain}>
          <DetailTable
            title={pick('Đơn đã tích điểm', 'Claimed orders')}
            count={orders.length}
            empty={pick('Khách chưa tích điểm đơn nào.', 'No claimed orders yet.')}
            headings={[
              { label: pick('Mã đơn', 'Order ID') },
              { label: pick('Sàn', 'Marketplace') },
              { label: pick('Giá trị', 'Amount'), align: 'right' },
              { label: pick('Điểm', 'Points'), align: 'right' },
              { label: pick('Thời gian', 'Time'), align: 'right' },
            ]}
            rows={orders.map(order => [order.orderId, [
              <code key="id" className={own.orderCode}>{order.platformOrderId}</code>,
              <MarketplaceCell key="platform" platform={order.platform} />,
              <span key="amount" className={own.numCell}>{money(order.amount)}</span>,
              <span key="points" className={own.pointsCell}>+{number(order.points)}</span>,
              <span key="time" className={own.timeCell}>{dateTime(order.claimedAt)}</span>,
            ]])}
          />
          <DetailTable
            title={pick('Voucher đã nhận', 'Vouchers')}
            count={vouchers.length}
            empty={pick('Khách chưa nhận voucher nào.', 'No vouchers yet.')}
            headings={[
              { label: pick('Chiến dịch', 'Campaign') },
              { label: pick('Sàn', 'Marketplace') },
              { label: pick('Mã voucher', 'Voucher code') },
              { label: pick('Trạng thái', 'Status') },
              { label: pick('Thời gian', 'Time'), align: 'right' },
            ]}
            rows={vouchers.map(item => [item.id, [
              item.campaignName,
              <MarketplaceCell key="platform" platform={item.platform} />,
              item.code ? <span key="code" className={own.voucherCodeGroup}>
                <code className={own.voucherCode}>{item.code}</code>
                <button type="button" className={own.copyBtn} onClick={() => copyVoucherCode(item.id, item.code)}
                  aria-label={copiedVoucherId === item.id ? t('loyalty.progress.copied') : t('loyalty.progress.copyCode')}
                  title={copiedVoucherId === item.id ? t('loyalty.progress.copied') : t('loyalty.progress.copyCode')}>
                  {copiedVoucherId === item.id ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                </button>
              </span> : <span key="empty" className={own.infoMuted}>—</span>,
              <StatusBadge key="status" status={item.status}>{voucherStatusLabel(item.status, t)}</StatusBadge>,
              <span key="time" className={own.timeCell}>{dateTime(item.requestedAt)}</span>,
            ]])}
          />
        </div>
      </div>
    </>}
  </section>
}

function MarketplaceCell({ platform }) {
  const logo = platformLogoKey(platform)
  return <span className={own.platformCell}>
    {logo && <MarketplaceLogo marketplace={logo} size={16} decorative />}
    <span>{platformLabel(platform)}</span>
  </span>
}

function DetailTable({ title, count, headings, rows, empty }) {
  return <section className={own.panelCard}>
    <header className={own.panelHeader}>
      <h2>{title}</h2>
      <span className={own.panelCount}>{count}</span>
    </header>
    {rows.length ? <div className={own.tableScroll}><table className={own.detailTable} aria-label={title}>
      <thead>
        <tr>{headings.map(item => <th key={item.label} scope="col" data-align={item.align}>{item.label}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map(([key, [first, ...rest]]) => <tr key={key}>
          <th scope="row">{first}</th>
          {rest.map((cell, index) => <td key={headings[index + 1].label} data-align={headings[index + 1].align}>{cell}</td>)}
        </tr>)}
      </tbody>
    </table></div> : <p className={own.emptyBlock}>{empty}</p>}
  </section>
}

/** Card the shop puts in marketplace packages. Saved designs persist per shop in localStorage. */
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
    accent: '#234738',
    textColor: '#17372e',
  }
  const [initial] = useState(() => readSavedPackageQr(subdomain, defaults))
  const [card, setCard] = useState(() => initial?.card || defaults)
  const [selectedIcon, setSelectedIcon] = useState(() => initial?.icon || 'Shield')
  const [showBack, setShowBack] = useState(false)
  const iconRef = useRef(null)
  const savedTimerRef = useRef(null)
  const [qrLibrary, setQrLibrary] = useState(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [printFailed, setPrintFailed] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const clearSaveFeedback = () => {
    clearTimeout(savedTimerRef.current)
    setSaved(false)
    setSaveFailed(false)
  }
  const setField = (field, value) => {
    clearSaveFeedback()
    setCard(current => ({ ...current, [field]: value }))
  }
  const chooseIcon = name => {
    clearSaveFeedback()
    setSelectedIcon(name)
  }
  const resetCard = () => {
    clearSaveFeedback()
    setCard(defaults)
    setSelectedIcon('Shield')
    setShowBack(false)
  }
  const saveCard = () => {
    try {
      localStorage.setItem(qrStorageKey(subdomain), JSON.stringify({ ...card, icon: selectedIcon }))
      setSaveFailed(false)
      setSaved(true)
      clearTimeout(savedTimerRef.current)
      savedTimerRef.current = setTimeout(() => setSaved(false), 2500)
    } catch {
      setSaved(false)
      setSaveFailed(true)
    }
  }
  const frontInk = isLightColor(card.accent) ? '#17372e' : '#ffffff'
  const FrontIcon = CARD_ICON_COMPONENTS[selectedIcon]

  useEffect(() => () => clearTimeout(savedTimerRef.current), [])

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
    if (!printCard({ ...card, image, icon: iconRef.current?.querySelector('svg'), frontInk, tag: pick('THẺ THÀNH VIÊN', 'MEMBERSHIP CARD') })) setPrintFailed(true)
  }

  return <Dialog open onOpenChange={value => { if (!value) close() }}>
    <DialogContent className={own.dialog}>
      <div className={own.dialogHeader}>
        <DialogTitle>{pick('Thiết kế thẻ QR gói hàng', 'Design package QR card')}</DialogTitle>
        <DialogDescription className="sr-only">{pick('Tùy chỉnh và in thẻ QR.', 'Customize and print the QR card.')}</DialogDescription>
      </div>
      <div className={own.editorLayout}>
        <div className={own.controlsPane}>
          <div className={own.controlsHeader}>
            <span className={own.controlsIntro}>{pick('TÙY CHỈNH THẺ', 'CUSTOMIZE CARD')}</span>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              className={own.resetButton}
              aria-label={pick('Đặt lại mặc định', 'Reset to default')}
              title={pick('Đặt lại mặc định', 'Reset to default')}
              onClick={resetCard}
            >
              <RotateCcw size={15} aria-hidden="true" />
            </Button>
          </div>
          <div className={own.controls}>
          <section className={own.controlSection}>
            <h3><span>01</span>{pick('Nội dung card visit', 'Business card content')}</h3>
            <label>{pick('Tên cửa hàng', 'Shop name')}<input maxLength={50} value={card.footer} onChange={event => setField('footer', event.target.value)} /></label>
            <label>{pick('Tiêu đề', 'Heading')}<input maxLength={60} value={card.heading} onChange={event => setField('heading', event.target.value)} /></label>
            <label>{pick('Lời mời ngắn', 'Short invitation')}<textarea rows={2} maxLength={120} value={card.steps} onChange={event => setField('steps', event.target.value)} /></label>
          </section>
          <section className={own.controlSection}>
            <h3><span>02</span>{pick('Logo mặt trước', 'Front logo')}</h3>
            <span className={own.iconLabel}>{pick('Biểu tượng', 'Symbol')}</span>
            <div className={own.iconOptions} role="group" aria-label={pick('Biểu tượng mặt trước', 'Front symbol')}>
              {CARD_ICONS.map(name => {
                const Icon = CARD_ICON_COMPONENTS[name]
                return <button key={name} type="button" className={own.iconOption} aria-label={name} aria-pressed={selectedIcon === name} onClick={() => chooseIcon(name)}><Icon size={20} strokeWidth={1.6} aria-hidden="true" /></button>
              })}
            </div>
          </section>
          <section className={own.controlSection}>
            <h3><span>03</span>{pick('Nội dung mã QR', 'QR content')}</h3>
            <label>{pick('Nội dung khi quét', 'Scanned content')}<textarea rows={3} maxLength={1000} value={card.content} onChange={event => setField('content', event.target.value)} /></label>
          </section>
          <section className={own.controlSection}>
            <h3><span>04</span>{pick('Hình dáng ô mã', 'QR module shape')}</h3>
            <fieldset className={own.shapeField}>
              <legend className="sr-only">{pick('Hình dáng', 'Shape')}</legend>
              <div className={own.shapeOptions}>{[
                ['square', pick('Vuông', 'Square')],
                ['rounded', pick('Bo góc', 'Rounded')],
                ['dots', pick('Chấm tròn', 'Dots')],
                ['diamond', pick('Kim cương', 'Diamond')],
                ['heart', pick('Trái tim', 'Heart')],
                ['clover', pick('Cỏ 4 lá', 'Four-leaf clover')],
              ].map(([value, label]) => <button className={own.shapeChoice} key={value} type="button" aria-pressed={card.shape === value} onClick={() => setField('shape', value)}><span className={own.shapeGlyph}><QrShapeIcon shape={value} /></span><span className={own.shapeName}>{label}</span><span className={own.shapeCheck}>{card.shape === value && <Check size={15} aria-hidden="true" />}</span></button>)}</div>
            </fieldset>
          </section>
          <section className={own.controlSection}>
            <h3><span>05</span>{pick('Bảng màu', 'Colors')}</h3>
            <QrColorPicker label={pick('Màu mã', 'Code color')} value={card.foreground} presets={qrColorPresets.foreground} onChange={value => setField('foreground', value)} pick={pick} />
            <QrColorPicker label={pick('Màu nền QR', 'QR background')} value={card.background} presets={qrColorPresets.background} onChange={value => setField('background', value)} pick={pick} />
            <QrColorPicker label={pick('Màu điểm nhấn trên thẻ', 'Card accent')} value={card.accent} presets={qrColorPresets.accent} onChange={value => setField('accent', value)} pick={pick} />
            <QrColorPicker label={pick('Màu chữ hiển thị', 'Display text color')} value={card.textColor} presets={qrColorPresets.textColor} onChange={value => setField('textColor', value)} pick={pick} />
          </section>
          </div>
        </div>
        <div className={own.previewArea}>
          <button className={own.visitCard} type="button" style={{ '--visit-accent': card.accent, '--visit-ink': frontInk, '--visit-text': card.textColor }} data-face={showBack ? 'back' : 'front'} onClick={() => setShowBack(value => !value)} aria-label={showBack ? pick('Xem mặt trước thẻ', 'View card front') : pick('Xem mặt sau thẻ', 'View card back')} aria-pressed={showBack}>
            <span className={own.visitCardInner}>
              <span className={`${own.visitFace} ${own.visitFront}`}>
                <span className={own.visitFrontIcon} ref={iconRef}><FrontIcon size={84} strokeWidth={1.1} aria-hidden="true" /></span>
              </span>
              <span className={`${own.visitFace} ${own.visitBack}`}>
                <span className={own.visitBackBrand}>{card.footer}</span>
                <span className={own.visitBackBody}>
                  <span className={own.visitBackCode}>{image ? <img src={image} alt={pick('Mã QR xem trước', 'QR code preview')} /> : <span role="status">{loadFailed ? pick('Không tạo được mã QR.', 'Could not create QR code.') : card.content.trim() ? pick('Đang tạo mã QR…', 'Creating QR code…') : pick('Nhập nội dung để tạo mã QR.', 'Enter content to create a QR code.')}</span>}</span>
                  <span className={own.visitBackCopy}><strong>{card.heading}</strong><span>{card.steps}</span></span>
                </span>
                <span className={own.visitBackTag}>{pick('THẺ THÀNH VIÊN', 'MEMBERSHIP CARD')}</span>
              </span>
            </span>
          </button>
          <span className={own.flipHint}><RotateCw size={14} aria-hidden="true" />{pick('Bấm vào thẻ để lật mặt', 'Click the card to flip')}</span>
          {printFailed && <p role="alert" className={own.note}>{pick('Không mở được bản in. Hãy cho phép cửa sổ bật lên rồi thử lại.', 'Could not open the print view. Allow pop-ups and try again.')}</p>}
          {saveFailed && <p role="alert" className={own.note}>{pick('Không thể lưu thiết kế trên trình duyệt này.', 'Could not save the card design in this browser.')}</p>}
          <div className={own.actions}>
            <Button type="button" variant="outline" className={own.saveButton} onClick={saveCard}>
              {saved ? <Check size={16} aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}
              {saved ? pick('Đã lưu', 'Saved') : pick('Lưu', 'Save')}
            </Button>
            <Button type="button" onClick={print} disabled={!image}><Printer size={16} aria-hidden="true" />{pick('In thẻ QR', 'Print QR card')}</Button>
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
  return <fieldset className={own.colorPicker}>
    <legend>{label}</legend>
    <div className={own.colorChoices}>
      {presets.map(option => <button key={option} type="button" className={own.colorOption} style={{ '--swatch-color': option, color: isLightColor(option) ? '#171717' : '#ffffff' }} aria-label={`${label}: ${option}`} aria-pressed={value.toLowerCase() === option} onClick={() => onChange(option)}>{value.toLowerCase() === option && <Check size={12} aria-hidden="true" />}</button>)}
      <label className={own.customColor} title={pick('Chọn màu tùy chỉnh', 'Pick a custom color')}><Pipette size={14} aria-hidden="true" /><input type="color" value={value} aria-label={`${label} · ${pick('tùy chỉnh', 'custom')}`} onChange={event => onChange(event.target.value)} /></label>
      <output className={own.colorValue} aria-live="polite">{value.toUpperCase()}</output>
    </div>
  </fieldset>
}

function isLightColor(hex) {
  const [red, green, blue] = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16))
  return red * .299 + green * .587 + blue * .114 > 160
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
function printCard({ heading, steps, footer, content, accent, textColor, image, icon, frontInk, tag }) {
  const popup = window.open('', '_blank', 'width=760,height=920')
  if (!popup) return false
  const doc = popup.document
  doc.title = heading
  const styles = doc.createElement('style')
  styles.textContent = [
    '@page{size:A4 portrait;margin:0}',
    'html,body{margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}',
    '@media screen{html,body{min-height:100vh;display:grid;place-items:center;padding:16px;box-sizing:border-box;background:#f3f4f6}.print-sheet{box-shadow:0 8px 28px rgba(15,23,42,.08)}}',
    '@media print{html,body{width:210mm;height:296mm;background:#ffffff;overflow:hidden}}',
    '.print-sheet{box-sizing:border-box;width:210mm;height:296mm;display:flex;flex-direction:column;align-items:center;justify-content:space-evenly;background:#ffffff;overflow:hidden;page-break-after:avoid;break-after:avoid;break-inside:avoid}',
    '.print-card{box-sizing:border-box;width:135mm;height:81mm;flex:none;overflow:hidden;break-inside:avoid}',
  ].join('')
  doc.head.append(styles)
  const add = (parent, element, text, style) => {
    const node = doc.createElement(element)
    node.textContent = text
    node.style.cssText = style
    parent.append(node)
    return node
  }
  const sheet = add(doc.body, 'main', '', '')
  sheet.className = 'print-sheet'
  const front = add(sheet, 'div', '', `display:grid;place-items:center;background:${accent};color:${frontInk}`)
  front.className = 'print-card'
  if (icon) {
    const symbol = doc.importNode(icon, true)
    symbol.setAttribute('width', '23mm')
    symbol.setAttribute('height', '23mm')
    front.append(symbol)
  }
  const back = add(sheet, 'div', '', `display:flex;flex-direction:column;justify-content:space-between;padding:6mm 10.5mm;border:0.3mm solid #e5e2dc;background:#fffdf9;color:${textColor}`)
  back.className = 'print-card'
  add(back, 'strong', footer, 'font-size:15pt;font-weight:600;letter-spacing:.04em;overflow-wrap:anywhere')
  const body = add(back, 'div', '', 'display:flex;align-items:flex-end;justify-content:space-between;gap:8%;min-width:0')
  const qr = add(body, 'img', '', 'display:block;flex:none;width:30mm;height:30mm')
  qr.alt = content
  qr.src = image
  const copy = add(body, 'div', '', 'max-width:62%;text-align:right;overflow-wrap:anywhere')
  add(copy, 'strong', heading, 'display:block;margin-bottom:2.5mm;font-size:13.5pt;line-height:1.2')
  add(copy, 'span', steps, 'display:block;font-size:9pt;line-height:1.4')
  add(back, 'small', tag, `align-self:flex-end;font-size:7pt;letter-spacing:.13em;color:${accent};font-weight:700`)
  const images = [...doc.images]
  Promise.all(images.map(img => img.decode().catch(() => {}))).then(() => { if (!popup.closed) { popup.focus(); popup.print() } })
  return true
}
