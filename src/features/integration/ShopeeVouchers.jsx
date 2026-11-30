import { useCallback, useState } from 'react'
import { shopeeApi } from '@/services/api/shopee'
import { Button } from '@/shared/ui/button'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime, money, useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

const STATUS_OPTIONS = [
  ['all', 'All statuses'],
  ['ongoing', 'Ongoing'],
  ['upcoming', 'Upcoming'],
  ['expired', 'Expired'],
]

function defaultLocalTime(offsetMs = 0) {
  const d = new Date(Date.now() + offsetMs)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export default function ShopeeVouchers() {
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
      setValidation('Enter a voucher name.')
      return
    }
    if (!/^[A-Z0-9]{1,5}$/.test(voucherCode)) {
      setValidation('Voucher code must be 1–5 letters or numbers (A–Z, 0–9).')
      return
    }
    if (!(endTime > startTime)) {
      setValidation('End time must be after start time.')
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
      created => `Shopee voucher ${created.voucherCode} created.`,
      () => {
        setCreating(false)
        resource.reload()
      },
    )
  }

  return <>
    <OwnerPanel title="Shopee vouchers">
      <div className={styles.actions}>
        <label className={styles.field}>
          Status
          <select aria-label="Filter voucher status" value={status} onChange={e => setStatus(e.target.value)}>
            {STATUS_OPTIONS.map(([val, label]) => <option key={val} value={val}>{label}</option>)}
          </select>
        </label>
        <Button variant="outline" disabled={resource.loading || action.busy} onClick={resource.reload}>
          {resource.loading ? 'Loading…' : 'Refresh'}
        </Button>
        <Button disabled={creating || action.busy} onClick={() => { setValidation(''); setCreating(true) }}>
          New Shopee voucher
        </Button>
      </div>
      <Feedback value={action.feedback} />
      <ResourceState resource={resource} />
      {resource.data && (rows.length ? (
        <DataTable label="Shopee vouchers" headings={['Voucher', 'Type', 'Discount & limits', 'Usage', 'Expires', 'Status', 'Action']}>
          {rows.map(row => {
            const discountText = row.rewardType === 2 && row.percentage
              ? `${row.percentage}%${row.maxPrice ? ` (max ${money(row.maxPrice)})` : ''}`
              : money(row.discountAmount || 0)
            const typeText = row.smartomniLoyalty ? 'Loyalty (Private)' : row.privateVoucher ? 'Private code' : 'Public'
            return <tr key={row.voucherId}>
              <th scope="row">{row.voucherName}<p><code>{row.voucherCode}</code></p></th>
              <td>{typeText}</td>
              <td>
                {discountText}
                {Number(row.minBasketPrice || 0) > 0 && <p>Min spend {money(row.minBasketPrice)}</p>}
              </td>
              <td>{row.currentUsage ?? 0} / {row.usageQuantity ?? 1}</td>
              <td>{dateTime(row.endTime)}</td>
              <td>{row.status}</td>
              <td>
                {row.status === 'ONGOING' ? (
                  <Button variant="outline" size="sm" disabled={action.busy}
                    onClick={() => action.run(
                      () => shopeeApi.endVoucher(row.voucherId),
                      () => `Ended voucher ${row.voucherCode}.`,
                      resource.reload,
                    )}>End</Button>
                ) : '—'}
              </td>
            </tr>
          })}
        </DataTable>
      ) : <p>No Shopee vouchers found.</p>)}
    </OwnerPanel>

    {creating && (
      <OwnerPanel title="Create Shopee voucher">
        <form className={styles.form} onSubmit={handleCreate}>
          <label className={styles.field}>Voucher name<input name="voucherName" maxLength={100} required placeholder="e.g. Weekend VIP 15%" /></label>
          <label className={styles.field}>Voucher code (1–5 alphanumeric)<input name="voucherCode" maxLength={5} required placeholder="e.g. VIP15" /></label>
          <label className={styles.field}>
            Discount type
            <select value={rewardType} onChange={e => setRewardType(e.target.value)}>
              <option value="2">Percentage off (%)</option>
              <option value="1">Fixed amount off (VND)</option>
            </select>
          </label>
          {rewardType === '2' ? <>
            <label className={styles.field}>Discount (%)<input name="percentage" type="number" min="1" max="100" step="1" required defaultValue="10" /></label>
            <label className={styles.field}>Max discount (VND, optional)<input name="maxPrice" type="number" min="0" step="1000" placeholder="Uncapped" /></label>
          </> : (
            <label className={styles.field}>Discount amount (VND)<input name="discountAmount" type="number" min="1000" step="1000" required defaultValue="20000" /></label>
          )}
          <label className={styles.field}>Min spend (VND, optional)<input name="minBasketPrice" type="number" min="0" step="1000" placeholder="0 (no minimum)" /></label>
          <label className={styles.field}>Usage quantity<input name="usageQuantity" type="number" min="1" step="1" required defaultValue="50" /></label>
          <label className={styles.field}>
            Visibility
            <select name="visibility" defaultValue="public">
              <option value="public">Public (shown on shop page)</option>
              <option value="private">Private (share by code only)</option>
            </select>
          </label>
          <label className={styles.field}>Starts (local time)<input name="startTime" type="datetime-local" required defaultValue={defaultLocalTime(0)} /></label>
          <label className={styles.field}>Ends (local time)<input name="endTime" type="datetime-local" required defaultValue={defaultLocalTime(30 * 24 * 3600 * 1000)} /></label>
          <Feedback value={validation ? { error: true, message: validation } : action.feedback} />
          <div className={styles.actions}>
            <Button type="submit" disabled={action.busy}>{action.busy ? 'Creating…' : 'Create voucher'}</Button>
            <Button type="button" variant="outline" disabled={action.busy} onClick={() => setCreating(false)}>Cancel</Button>
          </div>
        </form>
      </OwnerPanel>
    )}
  </>
}
