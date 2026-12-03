import { StatusBadge } from '@/shared/ui/status-badge'
import { useCallback, useState } from 'react'
import { useI18n } from '@/shared/i18n'
import { shopeeApi } from '@/services/api/shopee'
import { Button } from '@/shared/ui/button'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime, money, useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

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
  const { t } = useI18n()
  const [status, setStatus] = useState('all')
  const [creating, setCreating] = useState(false)
  const [rewardType, setRewardType] = useState('2')
  const [validation, setValidation] = useState('')
  const loader = useCallback(signal => shopeeApi.vouchers({ status }, signal), [status])
  const resource = useApiResource(loader)
  const action = useApiAction()
  const rows = resource.data || []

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
    <OwnerPanel title={t('channels.shopeeVouchers.title')}>
      <div className={styles.actions}>
        <label className={styles.field}>
          {t('channels.shopeeVouchers.statusLabel')}
          <select aria-label={t('channels.shopeeVouchers.filterStatusAria')} value={status} onChange={e => setStatus(e.target.value)}>
            {STATUS_OPTIONS.map(([val, labelKey]) => <option key={val} value={val}>{t(labelKey)}</option>)}
          </select>
        </label>
        <Button variant="outline" disabled={resource.loading || action.busy} onClick={resource.reload}>
          {resource.loading ? t('channels.shopeeVouchers.loading') : t('channels.shopeeVouchers.refresh')}
        </Button>
        <Button disabled={creating || action.busy} onClick={() => { setValidation(''); setCreating(true) }}>
          {t('channels.shopeeVouchers.newVoucher')}
        </Button>
      </div>
      <Feedback value={action.feedback} />
      <ResourceState resource={resource} />
      {resource.data && (rows.length ? (
        <DataTable label={t('channels.shopeeVouchers.tableLabel')} headings={[
          t('channels.shopeeVouchers.headings.voucher'),
          t('channels.shopeeVouchers.headings.type'),
          t('channels.shopeeVouchers.headings.discountLimits'),
          t('channels.shopeeVouchers.headings.usage'),
          t('channels.shopeeVouchers.headings.expires'),
          t('channels.shopeeVouchers.headings.status'),
          t('channels.shopeeVouchers.headings.action'),
        ]}>
          {rows.map(row => {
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
              <td><StatusBadge status={row.status}>{row.status}</StatusBadge></td>
              <td>
                {row.status === 'ONGOING' ? (
                  <Button variant="outline" size="sm" disabled={action.busy}
                    onClick={() => action.run(
                      () => shopeeApi.endVoucher(row.voucherId),
                      () => t('channels.shopeeVouchers.endedFeedback', { code: row.voucherCode }),
                      resource.reload,
                    )}>{t('channels.shopeeVouchers.endAction')}</Button>
                ) : '—'}
              </td>
            </tr>
          })}
        </DataTable>
      ) : <p>{t('channels.shopeeVouchers.empty')}</p>)}
    </OwnerPanel>

    {creating && (
      <OwnerPanel title={t('channels.shopeeVouchers.createTitle')}>
        <form className={styles.form} onSubmit={handleCreate}>
          <label className={styles.field}>{t('channels.shopeeVouchers.voucherNameLabel')}<input name="voucherName" maxLength={100} required placeholder={t('channels.shopeeVouchers.voucherNamePlaceholder')} /></label>
          <label className={styles.field}>{t('channels.shopeeVouchers.voucherCodeLabel')}<input name="voucherCode" maxLength={5} required placeholder={t('channels.shopeeVouchers.voucherCodePlaceholder')} /></label>
          <label className={styles.field}>
            {t('channels.shopeeVouchers.discountTypeLabel')}
            <select value={rewardType} onChange={e => setRewardType(e.target.value)}>
              <option value="2">{t('channels.shopeeVouchers.discountTypePercent')}</option>
              <option value="1">{t('channels.shopeeVouchers.discountTypeFixed')}</option>
            </select>
          </label>
          {rewardType === '2' ? <>
            <label className={styles.field}>{t('channels.shopeeVouchers.discountPercentLabel')}<input name="percentage" type="number" min="1" max="100" step="1" required defaultValue="10" /></label>
            <label className={styles.field}>{t('channels.shopeeVouchers.maxDiscountLabel')}<input name="maxPrice" type="number" min="0" step="1000" placeholder={t('channels.shopeeVouchers.maxDiscountPlaceholder')} /></label>
          </> : (
            <label className={styles.field}>{t('channels.shopeeVouchers.discountAmountLabel')}<input name="discountAmount" type="number" min="1000" step="1000" required defaultValue="20000" /></label>
          )}
          <label className={styles.field}>{t('channels.shopeeVouchers.minSpendLabel')}<input name="minBasketPrice" type="number" min="0" step="1000" placeholder={t('channels.shopeeVouchers.minSpendPlaceholder')} /></label>
          <label className={styles.field}>{t('channels.shopeeVouchers.usageQuantityLabel')}<input name="usageQuantity" type="number" min="1" step="1" required defaultValue="50" /></label>
          <label className={styles.field}>
            {t('channels.shopeeVouchers.visibilityLabel')}
            <select name="visibility" defaultValue="public">
              <option value="public">{t('channels.shopeeVouchers.visibilityPublic')}</option>
              <option value="private">{t('channels.shopeeVouchers.visibilityPrivate')}</option>
            </select>
          </label>
          <label className={styles.field}>{t('channels.shopeeVouchers.startsLabel')}<input name="startTime" type="datetime-local" required defaultValue={defaultLocalTime(0)} /></label>
          <label className={styles.field}>{t('channels.shopeeVouchers.endsLabel')}<input name="endTime" type="datetime-local" required defaultValue={defaultLocalTime(30 * 24 * 3600 * 1000)} /></label>
          <Feedback value={validation ? { error: true, message: validation } : action.feedback} />
          <div className={styles.actions}>
            <Button type="submit" disabled={action.busy}>{action.busy ? t('channels.shopeeVouchers.creating') : t('channels.shopeeVouchers.createVoucher')}</Button>
            <Button type="button" variant="outline" disabled={action.busy} onClick={() => setCreating(false)}>{t('channels.shopeeVouchers.cancel')}</Button>
          </div>
        </form>
      </OwnerPanel>
    )}
  </>
}
