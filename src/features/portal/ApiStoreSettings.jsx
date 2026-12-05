import { useEffect, useId, useState } from 'react'
import { ArrowUpRight, Check, Copy, Link2, MapPin, Phone, QrCode, Store } from 'lucide-react'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/ui/dialog'
import { storefrontApi, storefrontImageUrl, storefrontUrl, tenantDisplayHost } from '@/services/api/storefront'
import { useApiResource } from '@/features/integration/useApiResource'
import { ResourceState } from '@/features/integration/ShopeeShared'
import { useApiAction } from '@/features/integration/apiHelpers'
import workspace from './OwnerWorkspace.module.css'
import styles from './StoreSettings.module.css'
import profileStyles from '@/features/integration/ApiProfile.module.css'

const fields = [
  ['storeName', 'portal.storeSettings.fields.storeName', 'text', 100],
  ['logoUrl', 'portal.storeSettings.fields.logoUrl', 'url', 2000],
  ['bannerUrl', 'portal.storeSettings.fields.bannerUrl', 'url', 2000],
  ['primaryColor', 'portal.storeSettings.fields.primaryColor', 'text', 7],
  ['supportPhone', 'portal.storeSettings.fields.supportPhone', 'tel', 40],
  ['address', 'portal.storeSettings.fields.address', 'textarea', 1000],
]

export default function ApiStoreSettings({ embedded = false }) {
  const { t } = useI18n()
  const resource = useApiResource(storefrontApi.currentTenant)
  if (embedded) return <div className={`${styles.page} ${styles.embedded}`}>
    <ResourceState resource={resource} />
    {resource.data && <ApiSettingsForm key={JSON.stringify(resource.data.storefront)} tenant={resource.data} embedded />}
  </div>
  return <div className={styles.page}><div className={styles.heading}><div><h1>{t('portal.storeSettings.title')}</h1><p>{t('portal.storeSettings.subtitle')}</p></div>{resource.data?.subdomain && <Button asChild variant="outline"><a href={storefrontUrl(resource.data.subdomain)} target="_blank" rel="noreferrer"><Store size={16} aria-hidden="true" />{t('portal.storeSettings.previewStorefront')}</a></Button>}</div><ResourceState resource={resource} />{resource.data && <ApiSettingsForm key={JSON.stringify(resource.data.storefront)} tenant={resource.data} />}<p className={styles.notice}>{t('portal.storeSettings.memoryNotice')}</p></div>
}

function ApiSettingsForm({ tenant, embedded }) {
  const { t } = useI18n()
  const colorId = useId()
  const initial = Object.fromEntries(fields.map(([name]) => [name, tenant.storefront?.[name] || (name === 'storeName' ? tenant.companyName : '') || '']))
  const [draft, setDraft] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const color = /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(draft.primaryColor) ? draft.primaryColor : '#171717'
  const pickerColor = color.length === 4 ? '#' + [...color.slice(1)].map(char => char + char).join('') : color
  const action = useApiAction()
  function submit(event) {
    event.preventDefault()
    const submitted = { ...draft, storeName: draft.storeName.trim() }
    action.run(() => storefrontApi.update(submitted), t('portal.storeSettings.savedMessage'), () => setSaved(submitted))
  }
  const renderField = ([name, labelKey, type, maxLength]) => embedded && name === 'primaryColor' ? <div className={`${styles.field} ${styles.colorField}`} key={name}>
    <label htmlFor={colorId}>{t(labelKey)}</label><div className={styles.colorControl}>
      <input type="color" value={pickerColor} disabled={action.busy} aria-label={t('portal.storeSettings.chooseColor')} onChange={event => setDraft({ ...draft, primaryColor: event.target.value })} />
      <input id={colorId} name={name} value={draft[name]} maxLength={maxLength} pattern="#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})" placeholder="#234738" disabled={action.busy} onChange={event => setDraft({ ...draft, primaryColor: event.target.value })} />
    </div>
  </div> : <label className={`${styles.field} ${name === 'address' ? styles.addressField : ''}`} key={name}>{t(labelKey)}{type === 'textarea'
    ? <textarea name={name} value={draft[name]} maxLength={maxLength} disabled={action.busy} onChange={event => setDraft({ ...draft, [name]: event.target.value })} />
    : <input name={name} type={type} value={draft[name]} required={name === 'storeName'} maxLength={maxLength} pattern={name === 'primaryColor' ? '#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})' : undefined} placeholder={name === 'primaryColor' ? '#234738' : undefined} disabled={action.busy} onChange={event => setDraft({ ...draft, [name]: event.target.value })} />}</label>
  const content = <section className={styles.panel}>
    {!embedded && <><h2>{t('portal.storeSettings.panelTitle')}</h2><p>{t('portal.storeSettings.storeAddressLine', { subdomain: tenantDisplayHost(tenant.subdomain) })}</p></>}
    <form className={styles.form} onSubmit={submit}>
      {embedded ? <div className={styles.settingsGroups}>
        {[
          ['portal.storeSettings.contactHeading', ['storeName', 'supportPhone', 'address']],
          ['portal.storeSettings.brandHeading', ['logoUrl', 'bannerUrl', 'primaryColor']],
        ].map(([heading, names]) => <fieldset key={heading} className={styles.settingsGroup}><legend>{t(heading)}</legend><div className={styles.settingsFields}>{names.map(name => {
          const field = renderField(fields.find(field => field[0] === name))
          return ['logoUrl', 'bannerUrl'].includes(name) ? <div key={name} className={styles.brandAsset}><span className={`${styles.assetPreview} ${name === 'bannerUrl' ? styles.bannerAsset : ''}`} aria-hidden="true"><StoreArtwork key={draft[name]} value={draft[name]} banner={name === 'bannerUrl'} /></span>{field}</div> : field
        })}</div></fieldset>)}
      </div> : <div className={workspace.fieldColumns}>{fields.map(renderField)}</div>}
      <div className={styles.actions}>
        <Button type="button" variant="ghost" disabled={action.busy} onClick={() => setDraft(saved)}>{t('portal.storeSettings.discardChanges')}</Button>
        <Button type="submit" disabled={action.busy}>{action.busy ? t('portal.storeSettings.saving') : t('portal.storeSettings.saveChanges')}</Button>
      </div>
      {action.feedback && <p role={action.feedback.error ? 'alert' : 'status'} className={`${styles.notice} ${action.feedback.error ? styles.error : ''}`}>{action.feedback.message}</p>}
      {embedded && <details className={styles.storageNote}><summary>{t('portal.storeSettings.note')}</summary><p>{t('portal.storeSettings.memoryNotice')}</p></details>}
    </form>
  </section>
  return embedded ? <div className={profileStyles.merchantProfile}>
    <aside className={profileStyles.profileSummary} aria-label={t('portal.storeSettings.previewStorefront')}>
      <div className={profileStyles.profileBanner} aria-hidden="true"><StoreArtwork key={draft.bannerUrl} value={draft.bannerUrl} banner /></div>
      <div className={profileStyles.summaryIdentity}>
        <span className={profileStyles.avatar} aria-hidden="true"><StoreArtwork key={draft.logoUrl} value={draft.logoUrl} /></span>
        <div><h2>{draft.storeName || tenant.companyName}</h2><p className={styles.storeDomain}>{tenantDisplayHost(tenant.subdomain)}</p></div>
      </div>
      <dl className={profileStyles.summaryContact}>
        <div><dt><Phone size={14} aria-hidden="true" />{t('portal.storeSettings.fields.supportPhone')}</dt><dd>{draft.supportPhone || '—'}</dd></div>
        <div><dt><MapPin size={14} aria-hidden="true" />{t('portal.storeSettings.fields.address')}</dt><dd>{draft.address || '—'}</dd></div>
      </dl>
      {tenant.subdomain && <StoreLink subdomain={tenant.subdomain} />}
    </aside>
    <div className={profileStyles.profileContent}>{content}</div>
  </div> : content
}

function StoreLink({ subdomain }) {
  const { t } = useI18n()
  const [copyState, setCopyState] = useState('')
  const [showQr, setShowQr] = useState(false)
  const link = storefrontUrl(subdomain)
  async function copy() {
    setCopyState('copying')
    try { await navigator.clipboard.writeText(link); setCopyState('copiedLink') }
    catch { setCopyState('copyLinkFailed') }
  }
  return <Dialog open={showQr} onOpenChange={setShowQr}><section className={profileStyles.accountDetails}>
    <h3>{t('portal.storeSettings.storeLink')}</h3>
    <div className={styles.storeLinkRow}>
      <Link2 size={16} aria-hidden="true" /><a href={link} target="_blank" rel="noreferrer" title={link}>{tenantDisplayHost(subdomain)}</a>
      <Button type="button" variant="ghost" size="icon-sm" disabled={copyState === 'copying'} aria-label={t('portal.storeSettings.copyLink')} title={t('portal.storeSettings.copyLink')} onClick={copy}>{copyState === 'copiedLink' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}</Button>
      <DialogTrigger asChild><Button type="button" variant="ghost" size="icon-sm" aria-label={t('portal.storeSettings.showQr')} title={t('portal.storeSettings.showQr')}><QrCode size={17} aria-hidden="true" /></Button></DialogTrigger>
    </div>
    {['copiedLink', 'copyLinkFailed'].includes(copyState) && <p className={`${styles.linkFeedback} ${copyState === 'copyLinkFailed' ? styles.error : ''}`} role={copyState === 'copyLinkFailed' ? 'alert' : 'status'}>{t('portal.storeSettings.' + copyState)}</p>}
    <Button asChild variant="outline" className={styles.storePreviewLink}><a href={link} target="_blank" rel="noreferrer"><Store size={16} aria-hidden="true" />{t('portal.storeSettings.previewStorefront')}<ArrowUpRight size={14} aria-hidden="true" /></a></Button>
      <DialogContent className={styles.storeQrDialog}>
        <DialogTitle>{t('portal.storeSettings.qrTitle')}</DialogTitle>
        <DialogDescription>{t('portal.storeSettings.qrHint')}</DialogDescription>
        {showQr && <StoreQr link={link} />}
        <a className={styles.qrLink} href={link} target="_blank" rel="noreferrer">{link}</a>
      </DialogContent>
  </section></Dialog>
}

function StoreQr({ link }) {
  const { t } = useI18n()
  const [image, setImage] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    import('qrcode').then(module => module.default.toDataURL(link, { width: 256, margin: 4, errorCorrectionLevel: 'M' }))
      .then(value => { if (active) setImage(value) })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [link])
  return <div className={styles.qrFrame}>
    {image ? <img src={image} width="256" height="256" alt={t('portal.storeSettings.qrTitle')} /> : <p role={failed ? 'alert' : 'status'}>{t(failed ? 'portal.storeSettings.qrError' : 'common.loadingPage')}</p>}
  </div>
}

function StoreArtwork({ value, banner = false }) {
  const [failed, setFailed] = useState(false)
  const image = storefrontImageUrl(value)
  if (image && !failed) return <img src={image} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
  return banner ? <img src="/images/profile-cover.webp" alt="" /> : <Store size={25} aria-hidden="true" />
}
