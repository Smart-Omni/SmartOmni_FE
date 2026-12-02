import { useState } from 'react'
import { Button } from '@/shared/ui/button'
import { useI18n } from '@/shared/i18n'
import { orderApi } from '@/services/api/operations'
import { Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { money, useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

export default function ApiOrderLookup() {
  const { t } = useI18n()
  const [platform, setPlatform] = useState('SHOPEE')
  const [orderId, setOrderId] = useState('')
  const [result, setResult] = useState(null)
  const action = useApiAction()
  function submit(event) {
    event.preventDefault(); setResult(null)
    action.run(() => orderApi.track(platform, orderId.trim()), result => result ? t('orders.lookup.found') : t('orders.lookup.notFound'), setResult)
  }
  return <OwnerPanel title={t('orders.lookup.title')}><p>{t('orders.lookup.description')}</p><form className={styles.form} onSubmit={submit}><label className={styles.field}>{t('orders.lookup.marketplace')}<select value={platform} onChange={event => { setPlatform(event.target.value); setResult(null) }} disabled={action.busy}><option value="SHOPEE">{t('orders.common.shopee')}</option><option value="TIKTOK_SHOP">{t('orders.common.tiktokShop')}</option></select></label><label className={styles.field}>{t('orders.lookup.orderRef')}<input required value={orderId} onChange={event => { setOrderId(event.target.value); setResult(null) }} disabled={action.busy} /></label><div className={styles.actions}><Button type="submit" disabled={action.busy}>{action.busy ? t('orders.lookup.lookingUp') : t('orders.lookup.lookUpOrder')}</Button></div><Feedback value={action.feedback} /></form>{result && <dl className={styles.details}>{[['order', t('orders.lookup.fieldOrder'), result.platformOrderId || result.orderSn], ['marketplace', t('orders.lookup.fieldMarketplace'), result.platform], ['status', t('orders.lookup.fieldStatus'), result.status], ['customer', t('orders.lookup.fieldCustomer'), result.customerName], ['tracking', t('orders.lookup.fieldTracking'), result.trackingNumber], ['total', t('orders.lookup.fieldTotal'), result.totalAmount == null ? '—' : money(result.totalAmount)]].map(([key, label, value]) => <div key={key}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>}</OwnerPanel>
}
