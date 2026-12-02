import { useState } from 'react'
import { orderApi, returnApi } from '@/services/api/operations'
import { Button } from '@/shared/ui/button'
import { useI18n } from '@/shared/i18n'
import { Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

export function InternalOrderActions({ order, reload }) {
  const { t } = useI18n()
  const action = useApiAction()
  const [intent, setIntent] = useState('')
  const [input, setInput] = useState('')
  const [returnId, setReturnId] = useState(null)
  if (!order) return null
  const statusDisplay = order.status ? (t(`orders.statusCodes.${order.status}`) === `orders.statusCodes.${order.status}` ? order.status : t(`orders.statusCodes.${order.status}`)) : ''
  const actions = {
    status: { message: t('orders.internalActions.readyToShipDone'), submit: () => orderApi.updateStatus(order.id, 'TO_SHIP') },
    tracking: {
      message: t('orders.internalActions.trackingUpdated'),
      submit: async () => {
        const result = await orderApi.updateTracking({ platform: order.platform, platform_order_id: order.platformOrderId, tracking_number: input.trim() })
        if (!result) throw new Error(t('orders.internalActions.trackingOrderNotFound'))
      },
    },
    return: { message: t('orders.internalActions.returnCreated'), submit: () => returnApi.create(order.id, input.trim()) },
  }
  function select(type) {
    setIntent(type)
    setInput(type === 'tracking' ? order.trackingNumber || '' : '')
  }
  function submit(event) {
    event.preventDefault()
    if (intent !== 'status' && !input.trim()) return
    const current = actions[intent]
    action.run(current.submit, current.message, result => {
      setIntent('')
      if (intent === 'return') setReturnId(result?.id)
      if (intent !== 'return') reload()
    })
  }

  return <>
    {order.status && <p>{t('orders.internalActions.statusLabel', { status: statusDisplay })}</p>}
    <div className={styles.actions}>
      {order.status === 'PENDING' && <Button variant="outline" onClick={() => select('status')} disabled={action.busy}>{t('orders.internalActions.markReadyToShip')}</Button>}
      {order.platform && order.platformOrderId && <Button variant="outline" onClick={() => select('tracking')} disabled={action.busy}>{t('orders.internalActions.updateTracking')}</Button>}
      {!returnId && ['SHIPPED', 'DELIVERING', 'COMPLETED'].includes(order.status) && <Button variant="outline" onClick={() => select('return')} disabled={action.busy}>{t('orders.internalActions.createReturnRequest')}</Button>}
    </div>
    {intent && <form className={styles.form} onSubmit={submit}>
      {intent === 'status' ? <p>{t('orders.internalActions.confirmReadyToShip')}</p> :
        <label className={styles.field}>{intent === 'return' ? t('orders.internalActions.returnReason') : t('orders.internalActions.trackingNumber')}
          <input required value={input} disabled={action.busy} onChange={event => setInput(event.target.value)} />
        </label>}
      <div className={styles.actions}>
        <Button type="button" variant="secondary" disabled={action.busy} onClick={() => setIntent('')}>{t('orders.common.back')}</Button>
        <Button type="submit" disabled={action.busy}>{action.busy ? t('orders.common.saving') : t('orders.common.confirm')}</Button>
      </div>
    </form>}
    <Feedback value={action.feedback} />
  </>
}
