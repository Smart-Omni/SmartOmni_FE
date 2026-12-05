import { useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarDays, Check, ChevronDown, Clock3, KeyRound, Mail, Pencil, Phone, ShieldCheck } from 'lucide-react'
import { useI18n } from '@/shared/i18n'
import { usersApi } from '@/services/api/users'
import { authApi } from '@/services/api/auth'
import { clearApiSession, updateApiProfile } from '@/services/api/session'
import { storefrontImageUrl } from '@/services/api/storefront'
import { Button } from '@/shared/ui/button'
import { StatusBadge } from '@/shared/ui/status-badge'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/ui/dialog'
import { Feedback, OwnerPanel } from '@/features/portal/components/OwnerWorkspaceUI'
import { useApiResource } from './useApiResource'
import { dateTime, useApiAction } from './apiHelpers'
import { ResourceState } from './ShopeeShared'
import form from '@/features/portal/OwnerWorkspace.module.css'
import styles from './ApiProfile.module.css'

export default function ApiProfile({ session, compact = false }) {
  const { t } = useI18n()
  const resource = useApiResource(usersApi.me)
  if (!resource.data) return <OwnerPanel title={t('portal.profile.title')}><ResourceState resource={resource} /></OwnerPanel>
  const content = <ProfileView initialProfile={resource.data} session={session} compact />
  return compact ? content : <section className={styles.standaloneProfile}>
    <header className={styles.profileHeading}><h1>{t('portal.profile.title')}</h1></header>
    {content}
  </section>
}

function ProfileView({ initialProfile, session, compact }) {
  const { t } = useI18n()
  const [profile, setProfile] = useState(initialProfile)
  const [saved, setSaved] = useState(false)
  const name = profile.full_name || profile.fullName || profile.email
  const image = storefrontImageUrl(profile.avatar)
  const tenant = profile.subdomain || session.tenantName
  const overview = [
    [ShieldCheck, t('portal.profile.accountStatus'), profile.status],
    [CalendarDays, t('portal.profile.memberSince'), profile.created_at && dateTime(profile.created_at)],
    [Clock3, t('portal.profile.profileUpdated'), profile.updated_at && dateTime(profile.updated_at)],
  ].filter(([, , value]) => value)

  if (compact) return <MerchantProfileView profile={profile} session={session} name={name} image={image} overview={overview} onSaved={result => { updateApiProfile(result); setProfile(result) }} />
  return <div className={styles.profile}>
    <section className={styles.hero} aria-labelledby="profile-name">
      <div className={styles.cover} aria-hidden="true" />
      <div className={styles.identity}>
        <ProfileAvatar key={image} name={name} image={image} />
        <div className={styles.identityText}>
          <h1 id="profile-name">{name}</h1>
          <p>{session.roleLabel || profile.role}{tenant && <><span aria-hidden="true">·</span>{tenant}</>}</p>
        </div>
        <ProfileEditor profile={profile} onSaved={result => {
          updateApiProfile(result)
          setProfile(result)
          setSaved(true)
        }} onOpen={() => setSaved(false)} />
      </div>
      {saved && <div className={styles.saved}><Feedback value={{ message: t('portal.profile.profileSaved') }} /></div>}
    </section>
    <div className={styles.columns}>
      <OwnerPanel title={t('portal.profile.personalInfo')}>
        <dl className={styles.contact}>
          <div><Mail size={17} aria-hidden="true" /><div><dt>{t('portal.profile.emailAddress')}</dt><dd>{profile.email}</dd></div></div>
          <div><Phone size={17} aria-hidden="true" /><div><dt>{t('portal.profile.phone')}</dt><dd>{profile.phone || t('portal.profile.addPhoneNumber')}</dd></div></div>
        </dl>
      </OwnerPanel>
      <OwnerPanel title={t('portal.profile.accountOverview')}>
        {overview.length > 0 && <dl className={styles.overview}>
          {overview.map(([Icon, label, value]) => <div key={label}>
            <Icon size={17} aria-hidden="true" />
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>)}
        </dl>}
        <div className={styles.security}>
          <KeyRound size={18} aria-hidden="true" />
          <h3>{t('portal.profile.passwordHeading')}</h3>
          <ChangePassword compact={compact} />
        </div>
      </OwnerPanel>
    </div>
  </div>
}

function MerchantProfileView({ profile, session, name, image, overview, onSaved }) {
  const { t, pick } = useI18n()
  const action = useApiAction()
  const domain = session.tenantDomain || profile.subdomain
  const role = session.roleLabel || t(`common.roles.${session.role}`)
  return <div className={styles.merchantProfile}>
    <aside className={styles.profileSummary} aria-label={t('portal.profile.accountOverview')}>
      <div className={styles.profileBanner} aria-hidden="true"><img src="/images/profile-cover.webp" alt="" /></div>
      <div className={styles.summaryIdentity}><ProfileAvatar key={image} name={name} image={image} /><div>
        <h2>{name}</h2>
        <p className={styles.roleLabel}><span>{role}</span>{domain && <span className={styles.domainLabel}>{domain}</span>}</p>
      </div></div>
      <dl className={styles.summaryContact}>
        <div><dt><Mail size={14} aria-hidden="true" />{t('portal.profile.emailAddress')}</dt><dd>{profile.email}</dd></div>
        <div><dt><Phone size={14} aria-hidden="true" />{t('portal.profile.phone')}</dt><dd>{profile.phone || t('portal.profile.addPhoneNumber')}</dd></div>
      </dl>
      {overview.length > 0 && <section className={styles.accountDetails}>
        <h3>{t('portal.profile.accountOverview')}</h3>
        <dl className={styles.summaryOverview}>
          {profile.status && <div><dt>{pick('Tình trạng tài khoản', 'Account status')}</dt><dd><StatusBadge status={profile.status}>{profile.status}</StatusBadge></dd></div>}
          {overview.filter(([Icon]) => Icon !== ShieldCheck).map(([, label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      </section>}
    </aside>
    <div className={styles.profileContent}>
      <section className={styles.inlineEditor} aria-labelledby="personal-info-heading">
        <h2 id="personal-info-heading">{t('portal.profile.personalInfo')}</h2>
        <ProfileForm profile={profile} action={action} onSaved={onSaved} inline />
      </section>
    </div>
  </div>
}

function ProfileAvatar({ image, name }) {
  const [failed, setFailed] = useState(false)
  const initials = String(name || '').trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join('').toUpperCase()
  return <span className={styles.avatar} aria-hidden="true">
    {image && !failed ? <img src={image} alt="" onError={() => setFailed(true)} referrerPolicy="no-referrer" /> : initials}
  </span>
}

function ProfileEditor({ profile, onOpen, onSaved }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const action = useApiAction()
  return <Dialog open={open} onOpenChange={value => {
    if (action.busy) return
    if (value) onOpen()
    setOpen(value)
  }}>
    <DialogTrigger asChild>
      <Button className={styles.editButton} variant="outline"><Pencil size={15} />{t('portal.profile.editProfile')}</Button>
    </DialogTrigger>
    <DialogContent className={form.dialog} showCloseButton={!action.busy}>
      <DialogTitle>{t('portal.profile.editProfile')}</DialogTitle>
      <DialogDescription>{t('portal.profile.editProfileDescription')}</DialogDescription>
      {open && <ProfileForm profile={profile} action={action} onSaved={result => { onSaved(result); setOpen(false) }} close={() => setOpen(false)} />}
    </DialogContent>
  </Dialog>
}

function ProfileForm({ profile, action, onSaved, close, inline = false }) {
  const { t } = useI18n()
  const formId = useId()
  const [draft, setDraft] = useState({ full_name: profile.full_name || profile.fullName || '', phone: profile.phone || '', avatar: profile.avatar || '' })
  const change = event => setDraft({ ...draft, [event.target.name]: event.target.value })
  const [attempted, setAttempted] = useState(false)
  function save(event) {
    event.preventDefault()
    setAttempted(true)
    const contactOnly = event.nativeEvent.submitter?.value === 'contact'
    const body = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, value.trim()]))
    action.run(() => contactOnly ? usersApi.patchMe({ phone: body.phone, avatar: body.avatar }) : usersApi.updateMe(body), t('portal.profile.profileSaved'), result => {
      if (inline) setDraft({ full_name: result.full_name || result.fullName || '', phone: result.phone || '', avatar: result.avatar || '' })
      onSaved(result)
    })
  }
  const actions = <div className={inline ? styles.profileActions : form.actions}>
    {inline && <Button type="submit" form={formId} variant="outline" value="contact" disabled={action.busy}>{t('portal.profile.saveContactOnly')}</Button>}
    <Button type="submit" form={formId} disabled={action.busy}>{action.busy ? t('portal.profile.saving') : t('portal.profile.saveProfile')}</Button>
    {!inline && <>
      <Button type="submit" form={formId} variant="outline" value="contact">{t('portal.profile.saveContactOnly')}</Button>
      <Button type="button" variant="ghost" onClick={close}>{t('portal.profile.cancel')}</Button>
    </>}
  </div>
  return <div className={inline ? styles.inlineForm : form.form}>
    <form id={formId} className={form.form} onSubmit={save}>
      <fieldset disabled={action.busy} className={`${form.form} ${styles.fields}`}>
        <label className={form.field}>{t('portal.profile.fullName')}<input name="full_name" maxLength={100} value={draft.full_name} onChange={change} autoComplete="name" /></label>
        <label className={form.field}>{t('portal.profile.phone')}<input name="phone" type="tel" maxLength={50} value={draft.phone} onChange={change} autoComplete="tel" /></label>
        <label className={form.field}>{t('portal.profile.avatarUrl')}<input name="avatar" type="url" maxLength={500} value={draft.avatar} onChange={change} /></label>
        {!inline && actions}
      </fieldset>
      {attempted && <Feedback value={action.feedback} />}
    </form>
    {inline && <>{actions}<ChangePassword compact disabled={action.busy} /></>}
  </div>
}

function ChangePassword({ compact, disabled }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState(false)
  const action = useApiAction()
  const navigate = useNavigate()

  function signIn() {
    clearApiSession()
    navigate('/auth/login', { replace: true })
  }

  if (compact) return <details className={styles.passwordDisclosure} open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary onClick={event => { if (action.busy || disabled) event.preventDefault() }} aria-disabled={action.busy || disabled || undefined}>
      <span><KeyRound size={16} aria-hidden="true" />{t('portal.profile.changePassword')}</span><ChevronDown size={15} aria-hidden="true" />
    </summary>
    {open && <div className={styles.passwordBody}>
      {done ? <><p role="status">{t('portal.profile.passwordChangedDescription')}</p><Button type="button" onClick={signIn}>{t('portal.profile.signInAgain')}</Button></>
        : <PasswordForm action={action} onSaved={() => setDone(true)} compact />}
    </div>}
  </details>

  return <Dialog open={open} onOpenChange={value => { if (!action.busy) setOpen(value) }}>
    <DialogTrigger asChild><Button type="button" variant="outline" disabled={disabled}>{done ? t('portal.profile.finishPasswordChange') : t('portal.profile.changePassword')}</Button></DialogTrigger>
    <DialogContent className={`${form.dialog} ${compact ? styles.settingsDialog : ''}`} showCloseButton={!action.busy}>
      <DialogTitle>{done ? t('portal.profile.passwordChangedTitle') : t('portal.profile.changePassword')}</DialogTitle>
      <DialogDescription>{done ? t('portal.profile.passwordChangedDescription') : t('portal.profile.changePasswordDescription')}</DialogDescription>
      {done
        ? <div className={form.actions}><Button onClick={signIn}>{t('portal.profile.signInAgain')}</Button></div>
        : open && <PasswordForm action={action} onSaved={() => setDone(true)} />}
    </DialogContent>
  </Dialog>
}

function PasswordForm({ action, onSaved, compact = false }) {
  const { t } = useI18n()
  const [draft, setDraft] = useState({ current_password: '', new_password: '', confirm_password: '' })
  const [attempted, setAttempted] = useState(false)
  function submit(event) {
    event.preventDefault()
    setAttempted(true)
    action.run(async () => {
      if (draft.new_password !== draft.confirm_password) throw new Error(t('portal.profile.passwordsDoNotMatch'))
      await authApi.changePassword(draft)
    }, t('portal.profile.passwordChangedFeedback'), onSaved)
  }
  return <form className={`${form.form} ${compact ? styles.passwordForm : ''}`} onSubmit={submit}>
    {[
      ['current_password', t('portal.profile.currentPassword')], ['new_password', t('portal.profile.newPassword')], ['confirm_password', t('portal.profile.confirmNewPassword')],
    ].map(([name, label]) => <label key={name} className={form.field}>{label}
      <input required type="password" minLength={name === 'current_password' ? undefined : 6} maxLength={100}
        autoComplete={name === 'current_password' ? 'current-password' : 'new-password'}
        value={draft[name]} disabled={action.busy} onChange={event => setDraft({ ...draft, [name]: event.target.value })} />
    </label>)}
    <div className={form.actions}><Button type="submit" variant={compact ? 'ghost' : 'default'} className={compact ? styles.passwordConfirm : undefined} disabled={action.busy} aria-label={action.busy ? t('portal.profile.changing') : t('portal.profile.changePassword')} title={t('portal.profile.changePassword')}>{compact ? <Check size={20} aria-hidden="true" /> : action.busy ? t('portal.profile.changing') : t('portal.profile.changePassword')}</Button></div>
    {attempted && <Feedback value={action.feedback} />}
  </form>
}
