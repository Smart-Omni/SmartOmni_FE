import { useState } from 'react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui/dialog'
import { useI18n } from '@/shared/i18n'
import { orderApi, requireId } from '@/services/api/operations'
import { Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

export default function ManualOrderForm({ close, onCreated }) {
  const { t } = useI18n()
  const [lines, setLines] = useState([0])
  const [nextLine, setNextLine] = useState(1)
  const action = useApiAction()

  function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    action.run(async () => {
      const items = lines.map(line => {
        const id = requireId(fields.get(`sku-${line}`), t('orders.manual.skuId'))
        const quantity = Number(fields.get(`quantity-${line}`))
        const unitPrice = Number(fields.get(`price-${line}`))
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 2147483647 || !Number.isFinite(unitPrice) || unitPrice < 0) {
          throw new Error(t('orders.manual.invalidItemError'))
        }
        return { sku_id: Number.isSafeInteger(Number(id)) ? Number(id) : id, quantity, unit_price: unitPrice }
      })
      const body = { platform: fields.get('platform'), items }
      for (const name of ['platform_order_id', 'customer_name', 'customer_phone', 'shipping_address', 'shipping_method']) {
        const value = fields.get(name).trim()
        if (value) body[name] = value
      }
      const order = await orderApi.create(body)
      if (order?.id == null) throw new Error(t('orders.manual.missingOrderIdError'))
      return order
    }, t('orders.manual.createdSuccess'), onCreated)
  }

  return <Dialog open onOpenChange={open => { if (!open && !action.busy) close() }}>
    <DialogContent className={`${styles.dialog} ${styles.marketplaceDialog}`}>
      <DialogTitle>{t('orders.manual.title')}</DialogTitle>
      <DialogDescription>{t('orders.manual.description')}</DialogDescription>
      <form className={styles.form} onSubmit={submit}>
        <fieldset disabled={action.busy} className={styles.fieldColumns}>
          <legend>{t('orders.manual.orderDetails')}</legend>
          <label className={styles.field}>{t('orders.manual.marketplace')}<select name="platform"><option value="SHOPEE">{t('orders.common.shopee')}</option><option value="TIKTOK_SHOP">{t('orders.common.tiktokShop')}</option></select></label>
          <label className={styles.field}>{t('orders.manual.marketplaceOrderRef')}<input name="platform_order_id" /></label>
          <label className={styles.field}>{t('orders.manual.customerName')}<input name="customer_name" /></label>
          <label className={styles.field}>{t('orders.manual.customerPhone')}<input name="customer_phone" type="tel" /></label>
          <label className={styles.field}>{t('orders.manual.shippingAddress')}<input name="shipping_address" /></label>
          <label className={styles.field}>{t('orders.manual.shippingMethod')}<input name="shipping_method" /></label>
        </fieldset>
        {lines.map((line, index) => <fieldset key={line} disabled={action.busy} className={styles.fieldColumns}>
          <legend>{t('orders.manual.itemLegend', { index: index + 1 })}</legend>
          <label className={styles.field}>{t('orders.manual.skuId')}<input name={`sku-${line}`} inputMode="numeric" required /></label>
          <label className={styles.field}>{t('orders.manual.quantity')}<input name={`quantity-${line}`} type="number" min="1" max="2147483647" step="1" required /></label>
          <label className={styles.field}>{t('orders.manual.unitPriceVnd')}<input name={`price-${line}`} type="number" min="0" step="0.01" required /></label>
          {lines.length > 1 && <Button type="button" variant="secondary" onClick={() => setLines(lines.filter(value => value !== line))}>{t('orders.manual.removeItem', { index: index + 1 })}</Button>}
        </fieldset>)}
        <div className={styles.actions}>
          <Button type="button" variant="outline" disabled={action.busy} onClick={() => {
            setLines([...lines, nextLine])
            setNextLine(nextLine + 1)
          }}>{t('orders.manual.addItem')}</Button>
          <Button type="submit" disabled={action.busy}>{action.busy ? t('orders.manual.creating') : t('orders.manual.createOrder')}</Button>
        </div>
        <Feedback value={action.feedback} />
      </form>
    </DialogContent>
  </Dialog>
}
