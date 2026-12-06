import underline from '@/shared/ui/underline-fields.module.css'
import { Plus, RefreshCw, Square, X } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/shared/ui/dialog'
import { StatusBadge } from '@/shared/ui/status-badge'
import { useCallback, useState } from 'react'
import { useI18n } from '@/shared/i18n'
import { shopeeApi } from '@/services/api/shopee'
import { Button } from '@/shared/ui/button'
import { Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime, money, useApiAction } from './apiHelpers'
import { VoucherWorkspace, VoucherToolbar, VoucherFooter } from './VoucherWorkspace'
import { useVoucherTable, voucherStatusLabel } from './useVoucherTable'
import WorkspaceFilter from './WorkspaceFilter'
import styles from './VoucherWorkspace.module.css'

const STATUS_OPTIONS = [
  ['all', 'channels.shopeeVouchers.statuses.all'],
  ['ongoing', 'channels.shopeeVouchers.statuses.ongoing'],
  ['upcoming', 'channels.shopeeVouchers.statuses.upcoming'],
  ['expired', 'channels.shopeeVouchers.statuses.expired'],
]

function defaultLocalTime(offsetMs = 0) {
  const d = new Date(Date.now() + offsetMs)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export default function ShopeeVouchers() {
  const { t, pick } = useI18n()
  const [status, setStatus] = useState('all')
  const [creating, setCreating] = useState(false)
  const [rewardType, setRewardType] = useState('2')
  const [visibility, setVisibility] = useState('public')
  const [validation, setValidation] = useState('')
  const loader = useCallback(signal => shopeeApi.vouchers({ status }, signal), [status])
  const resource = useApiResource(loader)
  const action = useApiAction()
  const rows = resource.data || []
  const table = useVoucherTable(rows, row => `${row.voucherName || ''} ${row.voucherCode || ''}`)

  function handleCreate(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const voucherName = String(fields.get('voucherName') || '').trim()
    const voucherCode = String(fields.get('voucherCode') || '').trim().toUpperCase()
    const startTime = new Date(String(fields.get('startTime') || ''))
    const endTime = new Date(String(fields.get('endTime') || ''))
    if (!voucherName) {
      setValidation(t('channels.shopeeVouchers.validation.nameRequired'))
      return
    }
    if (!/^[A-Z0-9]{1,5}$/.test(voucherCode)) {
      setValidation(t('channels.shopeeVouchers.validation.codeInvalid'))
      return
    }
    if (!(endTime > startTime)) {
      setValidation(t('channels.shopeeVouchers.validation.endAfterStart'))
      return
    }
    const minBasketRaw = String(fields.get('minBasketPrice') || '').trim()
    const maxPriceRaw = String(fields.get('maxPrice') || '').trim()
    setValidation('')
    const body = {
      voucherName,
      voucherCode,
      rewardType: Number(rewardType),
      ...(rewardType === '2'
        ? {
            percentage: Number(fields.get('percentage')),
            ...(maxPriceRaw !== '' ? { maxPrice: Number(maxPriceRaw) } : {}),
          }
        : { discountAmount: Number(fields.get('discountAmount')) }),
      ...(minBasketRaw !== '' ? { minBasketPrice: Number(minBasketRaw) } : {}),
      usageQuantity: Number(fields.get('usageQuantity')),
      visibility: String(fields.get('visibility') || 'public'),
      startTime: startTime.toISOString(),
      endTime: endTime.toISOString(),
    }
    void action.run(
      () => shopeeApi.createVoucher(body),
      created => t('channels.shopeeVouchers.createdFeedback', { code: created.voucherCode }),
      () => {
        setCreating(false)
        resource.reload()
      },
    )
  }

  return <>
    <VoucherWorkspace title={t('channels.shopeeVouchers.title')} actions={<>
      <Button className={styles.refresh} variant="outline" size="icon-sm" aria-label={t('channels.shopeeVouchers.refresh')} title={t('channels.shopeeVouchers.refresh')} disabled={resource.loading || action.busy} onClick={resource.reload}><RefreshCw size={16} aria-hidden="true" /></Button>
      <Button disabled={creating || action.busy} onClick={() => { setValidation(''); setCreating(true) }}><Plus size={16} aria-hidden="true" />{t('channels.shopeeVouchers.newVoucher')}</Button>
    </>} metrics={[
      { label: pick('Voucher trong danh sách', 'Listed vouchers'), value: resource.loading ? '—' : rows.length },
      { label: t('channels.shopeeVouchers.statuses.ongoing'), value: resource.loading ? '—' : rows.filter(row => row.status === 'ONGOING').length },
      { label: pick('Lượt sử dụng', 'Total uses'), value: resource.loading ? '—' : rows.reduce((sum, row) => sum + Number(row.currentUsage || 0), 0) },
    ]}>
      <VoucherToolbar table={table} label={pick('Tìm tên hoặc mã voucher...', 'Search voucher name or code...')}>
        <WorkspaceFilter label={t('channels.shopeeVouchers.filterStatusAria')} value={status} onChange={value => { setStatus(value); table.setPage(1) }} options={STATUS_OPTIONS.map(([value, labelKey]) => ({ value, label: t(labelKey) }))} />
      </VoucherToolbar>
      <div className={styles.resource}><Feedback value={action.feedback} /><ResourceState resource={resource} /></div>
      {resource.data && !resource.loading && !resource.error && <>
        <div className={styles.tableWrap}><table className={styles.table} aria-label={t('channels.shopeeVouchers.tableLabel')}>
          <thead><tr>{['voucher', 'type', 'discountLimits', 'usage', 'expires', 'status', 'action'].map(key => <th key={key} className={key === 'action' ? styles.actionCell : undefined} scope="col">{t('channels.shopeeVouchers.headings.' + key)}</th>)}</tr></thead>
          <tbody>
          {table.visible.map(row => {
            const discountText = row.rewardType === 2 && row.percentage
              ? `${row.percentage}%${row.maxPrice ? t('channels.shopeeVouchers.maxCap', { amount: money(row.maxPrice) }) : ''}`
              : money(row.discountAmount || 0)
            const typeText = row.smartomniLoyalty ? t('channels.shopeeVouchers.types.loyaltyPrivate') : row.privateVoucher ? t('channels.shopeeVouchers.types.privateCode') : t('channels.shopeeVouchers.types.public')
            return <tr key={row.voucherId}>
              <th scope="row">{row.voucherName}<p><code>{row.voucherCode}</code></p></th>
              <td>{typeText}</td>
              <td>
                {discountText}
                {Number(row.minBasketPrice || 0) > 0 && <p>{t('channels.shopeeVouchers.minSpend', { amount: money(row.minBasketPrice) })}</p>}
              </td>
              <td>{row.currentUsage ?? 0} / {row.usageQuantity ?? 1}</td>
              <td>{dateTime(row.endTime)}</td>
              <td><StatusBadge status={row.status}>{voucherStatusLabel(row.status, t)}</StatusBadge></td>
              <td className={styles.actionCell}>
                {row.status === 'ONGOING' ? (
                  <Button className={styles.endAction} variant="ghost" size="icon-sm" aria-label={t('channels.shopeeVouchers.endAction')} title={t('channels.shopeeVouchers.endAction')} disabled={action.busy}
                    onClick={() => action.run(
                      () => shopeeApi.endVoucher(row.voucherId),
                      () => t('channels.shopeeVouchers.endedFeedback', { code: row.voucherCode }),
                      resource.reload,
                    )}><Square size={15} aria-hidden="true" /></Button>
                ) : '—'}
              </td>
            </tr>
          })}
          {!table.visible.length && <tr><td colSpan={7} className={styles.empty}>{rows.length ? pick('Không có voucher phù hợp.', 'No matching vouchers.') : t('channels.shopeeVouchers.empty')}</td></tr>}
          </tbody></table></div>
        <VoucherFooter table={table} label={pick('Phân trang voucher Shopee', 'Shopee voucher pagination')} />
      </>}
    </VoucherWorkspace>
    <Dialog open={creating} onOpenChange={open => { if (!action.busy) setCreating(open) }}><DialogContent className={`${styles.editor} ${underline.fields}`} showCloseButton={false}>
      <header className={styles.editorHeader}><DialogTitle asChild><h2>{t('channels.shopeeVouchers.createTitle')}</h2></DialogTitle><Button className={styles.close} type="button" variant="ghost" size="icon-sm" disabled={action.busy} aria-label={pick('Đóng form voucher', 'Close voucher form')} onClick={() => setCreating(false)}><X size={18} aria-hidden="true" /></Button><DialogDescription className="sr-only">{t('channels.shopeeVouchers.title')}</DialogDescription></header>
        <form className={styles.form} onSubmit={handleCreate}>
          <label>{t('channels.shopeeVouchers.voucherNameLabel')}<input name="voucherName" maxLength={100} required placeholder={t('channels.shopeeVouchers.voucherNamePlaceholder')} /></label>
          <label>{t('channels.shopeeVouchers.voucherCodeLabel')}<input name="voucherCode" maxLength={5} required placeholder={t('channels.shopeeVouchers.voucherCodePlaceholder')} /></label>
          <label>
            {t('channels.shopeeVouchers.discountTypeLabel')}
            <WorkspaceFilter label={t('channels.shopeeVouchers.discountTypeLabel')} value={rewardType} onChange={setRewardType} className={styles.control} popupClassName={styles.popup} options={[
              { value: '2', label: t('channels.shopeeVouchers.discountTypePercent') }, { value: '1', label: t('channels.shopeeVouchers.discountTypeFixed') },
            ]} />
          </label>
          {rewardType === '2' ? <>
            <label>{t('channels.shopeeVouchers.discountPercentLabel')}<input name="percentage" type="number" min="1" max="100" step="1" required defaultValue="10" /></label>
            <label>{t('channels.shopeeVouchers.maxDiscountLabel')}<input name="maxPrice" type="number" min="0" step="1000" placeholder={t('channels.shopeeVouchers.maxDiscountPlaceholder')} /></label>
          </> : (
            <label>{t('channels.shopeeVouchers.discountAmountLabel')}<input name="discountAmount" type="number" min="1000" step="1000" required defaultValue="20000" /></label>
          )}
          <label>{t('channels.shopeeVouchers.minSpendLabel')}<input name="minBasketPrice" type="number" min="0" step="1000" placeholder={t('channels.shopeeVouchers.minSpendPlaceholder')} /></label>
          <label>{t('channels.shopeeVouchers.usageQuantityLabel')}<input name="usageQuantity" type="number" min="1" step="1" required defaultValue="50" /></label>
          <label>
            {t('channels.shopeeVouchers.visibilityLabel')}
            <WorkspaceFilter name="visibility" label={t('channels.shopeeVouchers.visibilityLabel')} value={visibility} onChange={setVisibility} className={styles.control} popupClassName={styles.popup} options={[
              { value: 'public', label: t('channels.shopeeVouchers.visibilityPublic') }, { value: 'private', label: t('channels.shopeeVouchers.visibilityPrivate') },
            ]} />
          </label>
          <label>{t('channels.shopeeVouchers.startsLabel')}<input name="startTime" type="datetime-local" required defaultValue={defaultLocalTime(0)} /></label>
          <label>{t('channels.shopeeVouchers.endsLabel')}<input name="endTime" type="datetime-local" required defaultValue={defaultLocalTime(30 * 24 * 3600 * 1000)} /></label>
          <Feedback value={validation ? { error: true, message: validation } : action.feedback} />
          <div className={styles.formActions}>
            <Button type="submit" disabled={action.busy}>{action.busy ? t('channels.shopeeVouchers.creating') : t('channels.shopeeVouchers.createVoucher')}</Button>
          </div>
        </form>
    </DialogContent></Dialog>
  </>
}
