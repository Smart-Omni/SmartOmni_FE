import { useState } from 'react'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { storefrontApi, storefrontUrl, tenantDisplayHost } from '@/services/api/storefront'
import { useApiResource } from '@/features/integration/useApiResource'
import { ResourceState } from '@/features/integration/ShopeeShared'
import { useApiAction } from '@/features/integration/apiHelpers'
import workspace from './OwnerWorkspace.module.css'
import styles from './StoreSettings.module.css'

const fields = [
  ['storeName', 'portal.storeSettings.fields.storeName', 'text', 100],
  ['logoUrl', 'portal.storeSettings.fields.logoUrl', 'url', 2000],
  ['bannerUrl', 'portal.storeSettings.fields.bannerUrl', 'url', 2000],
  ['primaryColor', 'portal.storeSettings.fields.primaryColor', 'text', 7],
  ['supportPhone', 'portal.storeSettings.fields.supportPhone', 'tel', 40],
  ['address', 'portal.storeSettings.fields.address', 'textarea', 1000],
]

export default function ApiStoreSettings() {
  const { t } = useI18n()
  const resource = useApiResource(storefrontApi.currentTenant)
  return <div className={styles.page}><div className={styles.heading}><div><h1>{t('portal.storeSettings.title')}</h1><p>{t('portal.storeSettings.subtitle')}</p></div>{resource.data?.subdomain && <Button asChild variant="outline"><a href={storefrontUrl(resource.data.subdomain)} target="_blank" rel="noreferrer">{t('portal.storeSettings.previewStorefront')}</a></Button>}</div><ResourceState resource={resource} />{resource.data && <ApiSettingsForm key={JSON.stringify(resource.data.storefront)} tenant={resource.data} />}<p className={styles.notice}>{t('portal.storeSettings.memoryNotice')}</p></div>
}

function ApiSettingsForm({ tenant }) {
  const { t } = useI18n()
  const initial = Object.fromEntries(fields.map(([name]) => [name, tenant.storefront?.[name] || (name === 'storeName' ? tenant.companyName : '') || '']))
  const [draft, setDraft] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const action = useApiAction()
  function submit(event) {
    event.preventDefault()
    const submitted = { ...draft, storeName: draft.storeName.trim() }
    action.run(() => storefrontApi.update(submitted), t('portal.storeSettings.savedMessage'), () => setSaved(submitted))
  }
  return <section className={styles.panel}><h2>{t('portal.storeSettings.panelTitle')}</h2><p>{t('portal.storeSettings.storeAddressLine', { subdomain: tenantDisplayHost(tenant.subdomain) })}</p><form className={styles.form} onSubmit={submit}><div className={workspace.fieldColumns}>{fields.map(([name, labelKey, type, maxLength]) => <label className={styles.field} key={name}>{t(labelKey)}{type === 'textarea' ? <textarea name={name} value={draft[name]} maxLength={maxLength} disabled={action.busy} onChange={event => setDraft({ ...draft, [name]: event.target.value })} /> : <input name={name} type={type} value={draft[name]} required={name === 'storeName'} maxLength={maxLength} pattern={name === 'primaryColor' ? '#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})' : undefined} placeholder={name === 'primaryColor' ? '#234738' : undefined} disabled={action.busy} onChange={event => setDraft({ ...draft, [name]: event.target.value })} />}</label>)}</div><div className={styles.actions}><Button type="submit" disabled={action.busy}>{action.busy ? t('portal.storeSettings.saving') : t('portal.storeSettings.saveChanges')}</Button><Button type="button" variant="secondary" disabled={action.busy} onClick={() => setDraft(saved)}>{t('portal.storeSettings.discardChanges')}</Button></div>{action.feedback && <p role={action.feedback.error ? 'alert' : 'status'} className={`${styles.notice} ${action.feedback.error ? styles.error : ''}`}>{action.feedback.message}</p>}</form></section>
}
