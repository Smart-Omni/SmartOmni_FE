import { StatusBadge } from '@/shared/ui/status-badge'
import { Inbox, Mail, RefreshCw, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { invitationsApi } from '@/services/api/users'
import { Button } from '@/shared/ui/button'
import { ConfirmationDialog } from './ConfirmationDialog'
import { DataTable, Feedback } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime, useApiAction } from './apiHelpers'
import styles from './ApiInvitations.module.css'

export default function ApiInvitations({ manage }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const resource = useApiResource(manage ? invitationsApi.sent : invitationsApi.received)
  const action = useApiAction()
  const [email, setEmail] = useState('')
  const [decision, setDecision] = useState(null)
  const [now, setNow] = useState(() => Date.now())
  const invitations = resource.data || []
  const verbs = {
    accept: t('portal.invitations.verbs.accept'),
    decline: t('portal.invitations.verbs.decline'),
    revoke: t('portal.invitations.verbs.revoke'),
  }
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])

  function send(event) {
    event.preventDefault()
    action.run(() => invitationsApi.send(email.trim().toLowerCase()), t('portal.invitations.invitationSent'), () => {
      setEmail('')
      resource.reload()
    })
  }

  function decide() {
    const { type, invitation } = decision
    return invitationsApi[type](invitation.id)
  }

  return <section className={styles.page}>
    <header className={styles.header}>
      <h1>{manage ? t('portal.invitations.sentTitle') : t('portal.invitations.receivedTitle')}</h1>
      <Button variant="outline" onClick={resource.reload} disabled={resource.loading || action.busy}><RefreshCw size={16} aria-hidden="true" />{t('common.actions.refresh')}</Button>
    </header>
    {manage && <form className={styles.form} onSubmit={send}>
      <div className={styles.formIntro}><Mail size={20} aria-hidden="true" /><div><h2>{t('portal.invitations.sendInvitation')}</h2><p id="invite-email-hint">{t('portal.invitations.managerEmailHint')}</p></div></div>
      <label className={styles.field}>{t('portal.invitations.managerEmail')}<input type="email" autoComplete="email" maxLength={254} aria-describedby="invite-email-hint" required value={email} disabled={action.busy} onChange={event => setEmail(event.target.value)} /></label>
      <Button type="submit" disabled={action.busy}><Send size={16} aria-hidden="true" />{t('portal.invitations.sendInvitation')}</Button>
    </form>}
    {action.feedback && <div className={styles.feedback}><Feedback value={action.feedback} /></div>}
    <section className={styles.list} aria-labelledby="invitations-list-title">
    <div className={styles.listHeading}><h2 id="invitations-list-title">{manage ? t('portal.invitations.sentTableLabel') : t('portal.invitations.receivedTableLabel')}</h2>{resource.data && <span>{invitations.length}</span>}</div>
    <ResourceState resource={resource} />
    {resource.data && (invitations.length ? <DataTable label={manage ? t('portal.invitations.sentTableLabel') : t('portal.invitations.receivedTableLabel')} headings={[manage ? t('portal.invitations.headings.email') : t('portal.invitations.headings.workspace'), t('portal.invitations.headings.status'), t('portal.invitations.headings.expires'), t('portal.invitations.headings.actions')]}>
      {invitations.map(invitation => {
        const pending = invitation.status === 'PENDING' && (!invitation.expiresAt || Date.parse(invitation.expiresAt) > now)
        const status = invitation.status === 'PENDING' && !pending ? 'EXPIRED' : invitation.status
        return <tr key={invitation.id}>
          <td>{manage ? invitation.invitedEmail : invitation.companyName || invitation.subdomain}</td>
          <td><StatusBadge status={status}>{['PENDING', 'ACCEPTED', 'CANCELLED', 'REVOKED', 'DECLINED', 'EXPIRED'].includes(status) ? t(`portal.invitations.statuses.${status}`) : t(`common.statuses.${status}`)}</StatusBadge></td><td>{dateTime(invitation.expiresAt)}</td>
          <td>{pending && <div className={styles.actions}>{(manage ? ['revoke'] : ['accept', 'decline']).map(type =>
            <Button key={type} variant="outline" disabled={action.busy} onClick={() => setDecision({ type, invitation })}>{t('portal.invitations.actionInvitation', { verb: verbs[type] })}</Button>
          )}</div>}</td>
        </tr>
      })}
    </DataTable> : <div className={styles.empty}><Inbox size={28} strokeWidth={1.5} aria-hidden="true" /><h3>{t('portal.invitations.noInvitations')}</h3><p>{t(manage ? 'portal.invitations.managerEmailHint' : 'portal.invitations.awaitingInvitation')}</p></div>)}
    </section>
    {decision && <ConfirmationDialog
      title={t('portal.invitations.actionInvitation', { verb: verbs[decision.type] })}
      description={manage ? decision.invitation.invitedEmail : decision.invitation.companyName || decision.invitation.subdomain}
      submit={decide} close={() => setDecision(null)}
      done={() => {
        if (decision.type === 'accept') navigate('/merchant/shops', { replace: true })
        setDecision(null)
        resource.reload()
      }}
    />}
  </section>
}
