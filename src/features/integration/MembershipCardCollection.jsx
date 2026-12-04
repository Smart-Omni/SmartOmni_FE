import { useState } from 'react'
import { Check, Pencil, RotateCcw } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/shared/ui/dialog'
import { useI18n } from '@/shared/i18n'
import { MembershipCard } from './MembershipCard'
import { CARD_NAMES, CARD_COLORS } from './membershipDesigns'
import css from './MembershipCardCollection.module.css'

export function MembershipCardCollection({ designs, onSave }) {
  const { pick } = useI18n()
  const [editing, setEditing] = useState(null)
  const [draft, setDraft] = useState({ label: '', color: '' })
  const [error, setError] = useState('')
  function edit(name) {
    setDraft({ label: name, color: '', ...designs[name] })
    setError('')
    setEditing(name)
  }
  function submit(event) {
    event.preventDefault()
    try {
      onSave({ ...designs, [editing]: { ...draft, label: draft.label.trim() || editing } })
      setEditing(null)
    } catch { setError(pick('Không thể lưu trên trình duyệt này. Vui lòng thử lại.', 'Unable to save in this browser. Please try again.')) }
  }
  return <section className={css.collection} aria-label={pick('Bộ sưu tập thẻ hạng', 'Membership card collection')}>
    <header><h3>{pick('Bộ sưu tập thẻ', 'Card collection')}</h3><span>{pick('Chọn thẻ để tùy chỉnh', 'Select a card to customize')}</span></header>
    <div className={css.cards}>{CARD_NAMES.map(name => <div className={css.item} key={name}>
      <button className={css.cardButton} type="button" aria-label={pick(`Tùy chỉnh thẻ ${name}`, `Customize ${name} card`)} onClick={() => edit(name)}>
        <MembershipCard name={name} appearance={designs[name]} />
      </button>
      <div className={css.caption}><span>{name}</span><button className={css.pencil} type="button" aria-label={pick(`Chỉnh sửa thẻ ${name}`, `Edit ${name} card`)} onClick={() => edit(name)}><Pencil size={14} aria-hidden="true" /></button></div>
    </div>)}</div>
    <Dialog open={Boolean(editing)} onOpenChange={open => { if (!open) setEditing(null) }}>
      <DialogContent className={css.editor}>
        <DialogTitle className={css.title}>{pick('Tùy chỉnh thẻ', 'Customize card')} · {editing}</DialogTitle>
        <DialogDescription className={css.description}>{pick('Thiết kế được lưu trên trình duyệt này.', 'Designs are saved in this browser.')}</DialogDescription>
        <div className={css.preview} aria-live="polite"><MembershipCard name={editing} appearance={draft} /></div>
        <form onSubmit={submit} className={css.form}>
          <label className={css.nameField}>{pick('Tên hiển thị trên thẻ', 'Card display name')}<input value={draft.label} maxLength={32} required onChange={event => setDraft(current => ({ ...current, label: event.target.value }))} /></label>
          <fieldset className={css.palette}><legend>{pick('Màu thẻ', 'Card color')}</legend><div>{CARD_COLORS.map(color => <label key={color.id} className={css.swatch} style={{ '--swatch': color.start }} title={pick(...color.label)}>
            <input type="radio" name="card-color" aria-label={pick(...color.label)} value={color.id} checked={draft.color === color.id} onChange={() => setDraft(current => ({ ...current, color: color.id }))} />
            <span aria-hidden="true" />
          </label>)}</div></fieldset>
          {error && <p className={css.error} role="alert">{error}</p>}
          <div className={css.actions}><Button type="button" variant="ghost" size="sm" onClick={() => setDraft({ label: editing, color: '' })}><RotateCcw size={14} aria-hidden="true" />{pick('Mẫu mặc định', 'Reset design')}</Button><Button type="submit" size="sm"><Check size={15} aria-hidden="true" />{pick('Lưu thiết kế', 'Save design')}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  </section>
}
