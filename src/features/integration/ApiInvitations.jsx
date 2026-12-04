import { StatusBadge } from '@/shared/ui/status-badge'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { invitationsApi } from '@/services/api/users'
import { Button } from '@/shared/ui/button'
import { ConfirmationDialog } from './ConfirmationDialog'
import { DataTable, Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { ResourceState } from './ShopeeShared'
import { dateTime, useApiAction } from './apiHelpers'
import styles from '@/features/portal/OwnerWorkspace.module.css'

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

  return <OwnerPanel title={manage ? t('portal.invitations.sentTitle') : t('portal.invitations.receivedTitle')}>
    {manage && <form className={styles.form} onSubmit={send}>
      <label className={styles.field}>{t('portal.invitations.managerEmail')}<input type="email" required value={email} disabled={action.busy} onChange={event => setEmail(event.target.value)} /></label>
      <p>{t('portal.invitations.managerEmailHint')}</p>
      <div className={styles.actions}><Button type="submit" disabled={action.busy}>{t('portal.invitations.sendInvitation')}</Button></div>
    </form>}
    <Feedback value={action.feedback} />
    <ResourceState resource={resource} />
    {resource.data && (invitations.length ? <DataTable label={manage ? t('portal.invitations.sentTableLabel') : t('portal.invitations.receivedTableLabel')} headings={[manage ? t('portal.invitations.headings.email') : t('portal.invitations.headings.workspace'), t('portal.invitations.headings.status'), t('portal.invitations.headings.expires'), t('portal.invitations.headings.actions')]}>
      {invitations.map(invitation => {
        const pending = invitation.status === 'PENDING' && (!invitation.expiresAt || Date.parse(invitation.expiresAt) > now)
        return <tr key={invitation.id}>
          <td>{manage ? invitation.invitedEmail : invitation.companyName || invitation.subdomain}</td>
          <td><StatusBadge status={invitation.status}>{invitation.status}</StatusBadge></td><td>{dateTime(invitation.expiresAt)}</td>
          <td>{pending && <div className={styles.actions}>{(manage ? ['revoke'] : ['accept', 'decline']).map(type =>
            <Button key={type} variant="outline" onClick={() => setDecision({ type, invitation })}>{t('portal.invitations.actionInvitation', { verb: verbs[type] })}</Button>
          )}</div>}</td>
        </tr>
      })}
    </DataTable> : <><p>{t('portal.invitations.noInvitations')}</p>{!manage && <p>{t('portal.invitations.awaitingInvitation')}</p>}</>)}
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
  </OwnerPanel>
}
