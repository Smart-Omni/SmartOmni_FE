import { useCallback, useRef, useState } from 'react'
import { Button } from '@/shared/ui/button'
import { useI18n } from '@/shared/i18n'
import { inventoryApi, requireId } from '@/services/api/operations'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { ResourceState } from './ShopeeShared'
import { useApiResource } from './useApiResource'
import { newIdempotencyKey, useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

const maximumStock = 2147483647
const stockOperationKeys = ['adjust', 'deduct', 'restock']

export default function ApiInventory() {
  const { t } = useI18n()
  const [skuId, setSkuId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [operation, setOperation] = useState('adjust')
  const [pending, setPending] = useState(null)
  const [error, setError] = useState('')
  const quantityInput = useRef(null)
  const action = useApiAction()
  const [page, setPage] = useState(0)
  const loader = useCallback(signal => inventoryApi.list({ page, size: 20 }, signal), [page])
  const resource = useApiResource(loader)
  const rows = resource.data?.content || []
  const minimum = operation === 'adjust' ? 0 : 1

  function clearReview() {
    setPending(null)
    setError('')
  }

  function review(event) {
    event.preventDefault()
    try {
      const id = requireId(skuId, t('catalog.inventory.skuIdLabel'))
      const amount = Number(quantity)
      if (!/^\d+$/.test(quantity) || amount < minimum || amount > maximumStock) throw new Error(t('catalog.inventory.errors.invalidWholeQuantity', { min: minimum }))
      if (operation !== 'adjust') {
        const row = rows.find(item => String(item.skuId) === id)
        if (!row) throw new Error(t('catalog.inventory.errors.selectSkuToCheck'))
        if (operation === 'deduct' && amount > row.availableQuantity) throw new Error(t('catalog.inventory.errors.exceedsAvailable'))
        if (operation === 'restock' && amount > maximumStock - row.quantityOnHand) throw new Error(t('catalog.inventory.errors.exceedsMaxStock'))
      }
      setError('')
      setPending({
        skuId: id, quantity: amount, operation,
        idempotencyKey: operation === 'restock' ? newIdempotencyKey() : undefined,
      })
    } catch (failure) { setError(failure.message) }
  }

  function refreshStock() {
    clearReview()
    resource.reload()
  }

  function confirm() {
    const { skuId, quantity, operation, idempotencyKey } = pending
    return action.run(async () => {
      try {
        return await inventoryApi[operation](skuId, quantity, idempotencyKey)
      } catch (failure) {
        if (operation === 'deduct' && (!failure.status || failure.status >= 500)) {
          refreshStock()
          throw new Error(t('catalog.inventory.errors.deductUnconfirmed'), { cause: failure })
        }
        throw failure
      }
    }, t('catalog.inventory.messages.adjustmentAccepted', { skuId, quantity }), refreshStock)
  }

  return <>
    <OwnerPanel title={t('catalog.inventory.balancesTitle')}>
      <div className={styles.actions}><Button variant="outline" disabled={action.busy} onClick={refreshStock}>{t('catalog.inventory.refreshStock')}</Button></div>
      <ResourceState resource={resource} />
      {rows.length > 0 && <DataTable
        label={t('catalog.inventory.balancesTitle')}
        headings={[
          t('catalog.inventory.headings.productSku'),
          t('catalog.inventory.headings.onHand'),
          t('catalog.inventory.headings.reserved'),
          t('catalog.inventory.headings.available'),
          t('catalog.inventory.headings.actions'),
        ]}
      >
        {rows.map(row => <tr key={row.skuId}>
          <td>{row.productName || '—'}<p>{row.skuCode || row.skuId}</p></td>
          <td>{row.quantityOnHand ?? '—'}</td><td>{row.reservedQuantity ?? '—'}</td><td>{row.availableQuantity ?? '—'}</td>
          <td><Button variant="outline" disabled={action.busy} onClick={() => {
            setSkuId(String(row.skuId))
            setQuantity(operation === 'adjust' ? String(row.quantityOnHand ?? '') : '')
            clearReview()
            quantityInput.current?.focus()
          }}>{t('catalog.inventory.selectSku')}</Button></td>
        </tr>)}
      </DataTable>}
      {resource.data && !rows.length && <p>{t('catalog.inventory.emptyPage')}</p>}
      {(page > 0 || resource.data?.totalPages > 1) && <div className={`${styles.actions} ${styles.pagination}`}>
        <Button variant="secondary" disabled={action.busy || resource.loading || page === 0} onClick={() => { clearReview(); setPage(page - 1) }}>{t('catalog.inventory.previousPage')}</Button>
        <span>{resource.data?.totalPages > 0
          ? t('catalog.inventory.pageOfTotal', { page: page + 1, total: resource.data.totalPages })
          : t('catalog.inventory.pageOnly', { page: page + 1 })}</span>
        <Button variant="secondary" disabled={action.busy || resource.loading || page + 1 >= (resource.data?.totalPages || 0)} onClick={() => { clearReview(); setPage(page + 1) }}>{t('catalog.inventory.nextPage')}</Button>
      </div>}
    </OwnerPanel>
    <OwnerPanel title={t('catalog.inventory.adjustTitle')}>
      <form className={styles.form} onSubmit={review}>
        <label className={styles.field}>{t('catalog.inventory.operationLabel')}
          <select value={operation} disabled={action.busy} onChange={event => {
            setOperation(event.target.value)
            setQuantity('')
            clearReview()
          }}>
            {stockOperationKeys.map(value => <option key={value} value={value}>{t(`catalog.inventory.operations.${value}.label`)}</option>)}
          </select>
        </label>
        <div className={styles.fieldColumns}>
          <label className={styles.field}>{t('catalog.inventory.skuIdLabel')}
            <input required inputMode="numeric" disabled={action.busy} value={skuId} onChange={event => { setSkuId(event.target.value); clearReview() }} />
          </label>
          <label className={styles.field}>{t(`catalog.inventory.operations.${operation}.quantityLabel`)}
            <input ref={quantityInput} required type="number" min={minimum} max={maximumStock} step="1" disabled={action.busy} value={quantity} onChange={event => { setQuantity(event.target.value); clearReview() }} />
          </label>
        </div>
        <p className={styles.note}>{operation === 'adjust' ? t('catalog.inventory.notes.adjust') : t('catalog.inventory.notes.manualChange')}</p>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <div className={styles.actions}><Button type="submit" disabled={action.busy || Boolean(pending) || (operation !== 'adjust' && resource.loading)}>{t('catalog.inventory.actions.reviewAdjustment')}</Button></div>
      </form>
      {pending && <div className={styles.message}>
        <p>
          {t(`catalog.inventory.operations.${pending.operation}.confirmPrefix`, { skuId: pending.skuId })}
          <strong>{pending.quantity}</strong>
          {t(`catalog.inventory.operations.${pending.operation}.confirmSuffix`, { skuId: pending.skuId })}
          {' '}{t('catalog.inventory.notes.marketplaceSyncWarning')}
        </p>
        <div className={styles.actions}>
          <Button variant="secondary" disabled={action.busy} onClick={clearReview}>{t('catalog.inventory.actions.keepCurrentStock')}</Button>
          <Button disabled={action.busy} onClick={confirm}>{action.busy ? t('catalog.inventory.actions.saving') : t(`catalog.inventory.operations.${pending.operation}.confirmation`)}</Button>
        </div>
      </div>}
      <Feedback value={action.feedback} />
    </OwnerPanel>
  </>
}
