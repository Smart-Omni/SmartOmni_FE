import { useRef, useState } from 'react'
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, Store, Users, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import { AuthLayout } from '../components/AuthLayout'
import { Button } from '@/shared/ui/button'
import formStyles from '../components/AuthForm.module.css'
import styles from './RegisterPage.module.css'

const roles = [
  { id: 'customer', icon: UserRound },
  { id: 'owner', icon: Store },
  { id: 'manager', icon: Users },
]

export function RegisterPage() {
  const { t } = useI18n()
  const [selected, setSelected] = useState(0)
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const gesture = useRef(null)
  const choose = index => setSelected(Math.max(0, Math.min(roles.length - 1, index)))
  function startDrag(event) {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('a, button')) return
    gesture.current = { id: event.pointerId, x: event.clientX }
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
  }
  function moveDrag(event) {
    if (gesture.current?.id !== event.pointerId) return
    const distance = event.clientX - gesture.current.x
    const atEdge = (selected === 0 && distance > 0) || (selected === roles.length - 1 && distance < 0)
    setOffset(distance * (atEdge ? 0.2 : 1))
  }
  function endDrag(event, cancelled = false) {
    if (gesture.current?.id !== event.pointerId) return
    const distance = event.clientX - gesture.current.x
    const threshold = Math.min(60, event.currentTarget.clientWidth * 0.2)
    if (!cancelled && Math.abs(distance) >= threshold) choose(selected + (distance < 0 ? 1 : -1))
    gesture.current = null
    setOffset(0)
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }
  function keyDown(event) {
    if (event.target !== event.currentTarget) return
    const target = { ArrowLeft: selected - 1, ArrowRight: selected + 1, Home: 0, End: roles.length - 1 }[event.key]
    if (target === undefined) return
    event.preventDefault()
    choose(target)
  }
  return <AuthLayout showBackLink={false}
    footerStart={<Link to="/" className={styles.back}><ArrowLeft size={15} aria-hidden="true" />{t('auth.common.backToSmartOmni')}</Link>}
    footer={<>{t('auth.common.alreadyHaveAccount')} <Link to="/auth/login">{t('auth.common.signIn')}</Link></>}><div className={formStyles.container}>
    <div className={formStyles.intro}>
      <p className={formStyles.eyebrow}>{t('auth.register.eyebrow')}</p>
      <h1>{t('auth.register.title')}</h1>
      <p className={formStyles.subtitle}>{t('auth.register.subtitle')}</p>
    </div>
    <div className={styles.roles} role="region" aria-roledescription="carousel" aria-label={t('auth.register.carouselAria')}>
      <div className={styles.viewport} tabIndex={0} aria-label={t('auth.register.viewportAria')} onKeyDown={keyDown} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={event => endDrag(event, true)} onLostPointerCapture={event => endDrag(event, true)}>
      <div className={`${styles.track} ${dragging ? styles.dragging : ''}`} style={{ transform: `translateX(calc(${-selected * 100}% - ${selected * 16}px + ${offset}px))` }}>
      {roles.map(({ id, icon: Icon }, index) => <section key={id} className={styles.card} role="group" aria-roledescription="slide" aria-label={t('auth.register.slideAria', { current: index + 1, total: roles.length })} aria-hidden={selected !== index} inert={selected !== index}>
          <span className={styles.icon}><Icon size={22} aria-hidden="true" /></span>
          <div className={styles.roleCopy}><h2>{t(`auth.register.roles.${id}.title`)}</h2><p>{t(`auth.register.roles.${id}.description`)}</p></div>
        <Button asChild className={styles.continue}><Link draggable={false} to={`/auth/register/${id}`}>{t(`auth.register.roles.${id}.action`)}<ArrowUpRight aria-hidden="true" /></Link></Button>
      </section>)}
      </div></div>
      <div className={styles.controls}>
        <Button type="button" variant="outline" size="icon" aria-label={t('auth.register.previousRole')} disabled={selected === 0} onClick={() => choose(selected - 1)}><ChevronLeft aria-hidden="true" /></Button>
        <div className={styles.indicators} aria-label={t('auth.register.chooseRoleAria')}>{roles.map(({ id }, index) => <button key={id} type="button" aria-label={t('auth.register.selectRoleAria', { label: t(`auth.register.roles.${id}.label`) })} aria-pressed={selected === index} className={styles.indicator} onClick={() => choose(index)}><span /></button>)}</div>
        <Button type="button" variant="outline" size="icon" aria-label={t('auth.register.nextRole')} disabled={selected === roles.length - 1} onClick={() => choose(selected + 1)}><ChevronRight aria-hidden="true" /></Button>
      </div>
      <p className={styles.position} role="status" aria-live="polite">{t('auth.register.position', { label: t(`auth.register.roles.${roles[selected].id}.label`), current: selected + 1, total: roles.length })}</p>
    </div>
  </div></AuthLayout>
}
