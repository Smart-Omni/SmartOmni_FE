import { useSearchParams } from 'react-router-dom'
import { Store } from 'lucide-react'
import { useI18n } from '@/shared/i18n'
import ApiStoreSettings from '@/features/portal/ApiStoreSettings'
import ApiProfile from './ApiProfile'
import styles from './MerchantAccountSettings.module.css'

export default function MerchantAccountSettings({ session }) {
  const { t, pick } = useI18n()
  const [params, setParams] = useSearchParams()
  const selected = params.get('tab') === 'store' ? 'store' : 'profile'
  const canEditStore = session.role === 'TENANT_OWNER' && Boolean(session.tenantId)
  function select(tab) {
    setParams(previous => {
      const next = new URLSearchParams(previous)
      if (tab === 'profile') next.delete('tab')
      else next.set('tab', tab)
      return next
    })
  }
  return <div className={styles.page}>
    <header className={styles.heading}><h1>{t('portal.nav.items.accountSettings')}</h1></header>
    <div className={styles.tabs} role="tablist" aria-label={t('portal.nav.items.accountSettings')}>
      {[
        ['profile', pick('Hồ sơ cá nhân', 'Personal profile')],
        ['store', pick('Cửa hàng', 'Store')],
      ].map(([key, label]) => <button key={key} type="button" role="tab" id={`account-${key}-tab`}
        aria-selected={selected === key} aria-controls={`account-${key}-panel`} tabIndex={selected === key ? 0 : -1}
        onClick={() => select(key)} onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
          event.preventDefault()
          const next = event.key === 'Home' ? 'profile' : event.key === 'End' ? 'store' : selected === 'profile' ? 'store' : 'profile'
          select(next)
          document.getElementById(`account-${next}-tab`)?.focus()
        }}>{label}</button>)}
    </div>
    <div role="tabpanel" id={`account-${selected}-panel`} aria-labelledby={`account-${selected}-tab`}>
      {selected === 'profile' ? <ApiProfile session={session} compact /> : canEditStore ? <ApiStoreSettings embedded /> : <section className={styles.readOnly}>
        <Store size={22} aria-hidden="true" />
        <div><h2>{session.tenantName || pick('Cửa hàng', 'Store')}</h2>
          {session.tenantDomain && <p>{session.tenantDomain}</p>}
          <p>{session.tenantId ? t('portal.access.ownerStorefrontMessage') : t('portal.access.workspaceUnavailableMessage')}</p>
        </div>
      </section>}
    </div>
  </div>
}
