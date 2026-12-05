import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { Check, CircleAlert, CircleCheck, Copy, MapPin, Phone, Pipette, Store, X } from 'lucide-react'
import { useI18n } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { urlToQrDataUrl } from '@/shared/lib/qr-code'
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

const brandColors = ['#234738', '#171717', '#2563eb', '#7c3aed', '#db2777', '#ea580c']

export default function ApiStoreSettings({ embedded = false }) {
  const { t } = useI18n()
  const resource = useApiResource(storefrontApi.currentTenant)
  if (embedded) return <div className={`${styles.page} ${styles.embedded}`}>
    <ResourceState resource={resource} />
    {resource.data && <ApiSettingsForm key={JSON.stringify(resource.data.storefront)} tenant={resource.data} embedded />}
  </div>
  return <div className={styles.page}><div className={styles.heading}><div><h1>{t('portal.storeSettings.title')}</h1><p>{t('portal.storeSettings.subtitle')}</p></div>{resource.data?.subdomain && <Button asChild variant="outline"><Link to={`/merchant/store-preview/${encodeURIComponent(resource.data.subdomain)}`}>{t('portal.storeSettings.previewStorefront')}</Link></Button>}</div><ResourceState resource={resource} />{resource.data && <ApiSettingsForm key={JSON.stringify(resource.data.storefront)} tenant={resource.data} />}<p className={styles.notice}>{t('portal.storeSettings.memoryNotice')}</p></div>
}

function ApiSettingsForm({ tenant, embedded }) {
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
  const renderField = ([name, labelKey, type, maxLength]) => embedded && name === 'primaryColor'
    ? <BrandColorPicker key={name} value={draft.primaryColor} disabled={action.busy} onChange={value => setDraft({ ...draft, primaryColor: value })} />
    : <label className={`${styles.field} ${name === 'address' ? styles.addressField : ''}`} key={name}>{t(labelKey)}{type === 'textarea'
    ? <textarea name={name} value={draft[name]} maxLength={maxLength} disabled={action.busy} onChange={event => setDraft({ ...draft, [name]: event.target.value })} />
    : <input name={name} type={type} value={draft[name]} required={name === 'storeName'} maxLength={maxLength} pattern={name === 'primaryColor' ? '#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})' : undefined} placeholder={name === 'primaryColor' ? '#234738' : undefined} disabled={action.busy} onChange={event => setDraft({ ...draft, [name]: event.target.value })} />}</label>
  const content = <section className={styles.panel}>
    {!embedded && <><h2>{t('portal.storeSettings.panelTitle')}</h2><p>{t('portal.storeSettings.storeAddressLine', { subdomain: tenantDisplayHost(tenant.subdomain) })}</p></>}
    <form className={styles.form} onSubmit={submit}>
      {embedded ? <div className={styles.settingsGroups}>
        {[
          ['portal.storeSettings.contactHeading', ['storeName', 'supportPhone', 'address']],
          ['portal.storeSettings.brandHeading', ['logoUrl', 'bannerUrl', 'primaryColor']],
        ].map(([heading, names]) => <fieldset key={heading} className={styles.settingsGroup}><legend>{t(heading)}</legend><div className={styles.settingsFields}>{names.map(name => renderField(fields.find(field => field[0] === name)))}</div></fieldset>)}
      </div> : <div className={workspace.fieldColumns}>{fields.map(renderField)}</div>}
      <div className={styles.actions}>
        <Button type="button" variant="ghost" disabled={action.busy} onClick={() => setDraft(saved)}>{t('portal.storeSettings.discardChanges')}</Button>
        <Button type="submit" disabled={action.busy}>{action.busy ? t('portal.storeSettings.saving') : t('portal.storeSettings.saveChanges')}</Button>
      </div>
      {action.feedback && <StoreSaveNotice feedback={action.feedback} />}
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
      <StoreBranding color={draft.primaryColor} subdomain={tenant.subdomain} />
    </aside>
    <div className={profileStyles.profileContent}>{content}</div>
  </div> : content
}

function StoreSaveNotice({ feedback }) {
  const { t } = useI18n()
  const [dismissed, setDismissed] = useState(null)
  useEffect(() => {
    if (feedback.error) return
    const timer = setTimeout(() => setDismissed(feedback), 4000)
    return () => clearTimeout(timer)
  }, [feedback])
  if (dismissed === feedback) return null
  const Icon = feedback.error ? CircleAlert : CircleCheck
  return createPortal(<div className={styles.saveNotice} data-tone={feedback.error ? 'error' : 'success'} role={feedback.error ? 'alert' : 'status'}>
    <Icon size={17} aria-hidden="true" />
    <span>{feedback.error ? feedback.message : t('portal.storeSettings.savedMessage')}</span>
    <button type="button" className={styles.closeNotice} aria-label={t('common.actions.close')} onClick={() => setDismissed(feedback)}><X size={14} aria-hidden="true" /></button>
  </div>, document.body)
}

function BrandColorPicker({ value, disabled, onChange }) {
  const { t } = useI18n()
  const color = /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value) ? value.toLowerCase() : '#171717'
  const pickerColor = color.length === 4 ? '#' + [...color.slice(1)].map(char => char + char).join('') : color
  return <fieldset className={styles.colorPicker} disabled={disabled}>
    <legend>{t('portal.storeSettings.fields.primaryColor')}</legend>
    <div className={styles.colorChoices}>
      {brandColors.map(option => <button key={option} type="button" className={styles.colorOption} style={{ '--swatch-color': option }} aria-label={t('portal.storeSettings.pickColor', { color: option })} aria-pressed={Boolean(value) && pickerColor === option} onClick={() => onChange(option)}>{value && pickerColor === option && <Check size={12} aria-hidden="true" />}</button>)}
      <label className={styles.customColor} title={t('portal.storeSettings.customColor')}><Pipette size={14} aria-hidden="true" /><input type="color" value={pickerColor} aria-label={t('portal.storeSettings.customColor')} onChange={event => onChange(event.target.value)} /></label>
      <output className={styles.colorValue} aria-live="polite">{value || '—'}</output>
    </div>
  </fieldset>
}

function StoreBranding({ color, subdomain }) {
  const { t } = useI18n()
  const [copyResult, setCopyResult] = useState('')
  const link = subdomain ? storefrontUrl(subdomain) : ''
  async function copyWebsite() {
    setCopyResult('copying')
    try { await navigator.clipboard.writeText(link); setCopyResult('copiedWebsite') }
    catch { setCopyResult('copyWebsiteFailed') }
  }
  return <section className={profileStyles.accountDetails}>
    <div className={`${styles.brandOverview} ${!link ? styles.withoutQr : ''}`}><div>
    <h3>{t('portal.storeSettings.brandHeading')}</h3>
    <dl className={styles.brandSummary}>
      <div><dt>{t('portal.storeSettings.fields.primaryColor')}</dt><dd><span className={styles.colorSwatch} style={{ backgroundColor: /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(color) ? color : 'var(--color-muted)' }} aria-hidden="true" />{color || '—'}</dd></div>
      {link && <div><dt>{t('portal.storeSettings.website')}</dt><dd className={styles.websiteRow}>
        <a href={link} title={link} target="_blank" rel="noreferrer">{tenantDisplayHost(subdomain)}</a>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={t('portal.storeSettings.copyWebsite')} title={t('portal.storeSettings.copyWebsite')} disabled={copyResult === 'copying'} onClick={copyWebsite}>{copyResult === 'copiedWebsite' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}</Button>
      </dd></div>}
    </dl></div>{link && <div className={styles.storeAccess}>
      <StoreQr key={link} link={link} />
    </div>}</div>
    {link && <Link className={styles.storePreviewLink} to={`/merchant/store-preview/${encodeURIComponent(subdomain)}`}><Store size={16} aria-hidden="true" /><span>{t('portal.storeSettings.viewStore')}</span></Link>}
    {['copiedWebsite', 'copyWebsiteFailed'].includes(copyResult) && <p className={`${styles.websiteFeedback} ${copyResult === 'copyWebsiteFailed' ? styles.error : ''}`} role={copyResult === 'copyWebsiteFailed' ? 'alert' : 'status'}>{t('portal.storeSettings.' + copyResult)}</p>}
  </section>
}

function StoreQr({ link }) {
  const { t } = useI18n()
  const [image, setImage] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    urlToQrDataUrl(link).then(value => { if (active) setImage(value) })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [link])
  return <figure className={styles.storeQr}>
    <div className={styles.qrImage}>{image ? <img src={image} width="256" height="256" alt={t('portal.storeSettings.qrAlt')} /> : <span role={failed ? 'alert' : 'status'}>{t(failed ? 'portal.storeSettings.qrError' : 'common.loadingPage')}</span>}</div>
    {image && <figcaption>{t('portal.storeSettings.qrHint')}</figcaption>}
  </figure>
}

function StoreArtwork({ value, banner = false }) {
  const [failed, setFailed] = useState(false)
  const image = storefrontImageUrl(value)
  if (image && !failed) return <img src={image} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
  return banner ? <img src="/images/profile-cover.webp" alt="" /> : <Store size={25} aria-hidden="true" />
}
