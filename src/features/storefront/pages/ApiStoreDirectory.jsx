import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/shared/ui/button'
import { useI18n } from '@/shared/i18n'
import { useDemoSession } from '@/features/auth/hooks/useDemoSession'
import { validSubdomain } from '@/services/api/storefront'
import { StorefrontHeader } from '../components/StorefrontHeader'
import shared from '../Storefront.module.css'
import styles from '@/features/portal/StoreSettings.module.css'

export default function ApiStoreDirectory() {
  const { t } = useI18n()
  const session = useDemoSession()
  const [subdomain, setSubdomain] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()
  function submit(event) {
    event.preventDefault()
    const value = subdomain.trim().toLowerCase()
    if (!validSubdomain(value)) { setError(t('storefront.apiDirectory.invalidSubdomain')); return }
    navigate(`/store/${encodeURIComponent(value)}`)
  }
  return <div className={shared.store}><StorefrontHeader base="/stores" directory live /><main id="main-content" tabIndex={-1} className={shared.main}><div className={styles.page}><div className={styles.heading}><div><h1>{t('storefront.apiDirectory.title')}</h1><p>{t('storefront.apiDirectory.subtitle')}</p></div></div><section id="stores" className={styles.panel}><h2>{t('storefront.apiDirectory.panelTitle')}</h2><form className={styles.form} onSubmit={submit}><label className={styles.field}>{t('storefront.apiDirectory.subdomainLabel')}<input required value={subdomain} onChange={event => { setSubdomain(event.target.value); setError('') }} autoCapitalize="none" spellCheck={false} placeholder={t('storefront.apiDirectory.subdomainPlaceholder')} aria-invalid={Boolean(error)} aria-describedby={error ? 'store-subdomain-error' : undefined} /></label>{error && <p id="store-subdomain-error" role="alert" className={styles.error}>{error}</p>}<div className={styles.actions}><Button type="submit">{t('storefront.apiDirectory.openStorefront')}</Button>{session?.tenantDomain && <Button asChild variant="outline"><Link to={`/store/${session.tenantDomain}`}>{t('storefront.apiDirectory.previewMyStorefront')}</Link></Button>}</div></form></section><p className={styles.notice}>{t('storefront.apiDirectory.notice')}</p></div></main></div>
}
