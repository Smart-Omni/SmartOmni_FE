import { useState } from 'react'
import { Check, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/shared/ui/dialog'
import { useI18n } from '@/shared/i18n'
import { MembershipCard } from './MembershipCard'
import { CARD_NAMES, CARD_COLORS, CARD_ICONS, CARD_ICON_COMPONENTS, cardIds } from './membershipDesigns'
import css from './MembershipCardCollection.module.css'

export function MembershipCardCollection({ designs, onSave }) {
  const { pick } = useI18n()
  const [editing, setEditing] = useState(null)
  const [draft, setDraft] = useState({ label: '', color: '', icon: '' })
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  function edit(name) {
    setCreating(false)
    setDraft({ label: name, color: '', icon: '', ...designs[name] })
    setError('')
    setEditing(name)
  }
  function create() {
    setCreating(true)
    setEditing(`custom-${crypto.randomUUID()}`)
    setDraft({ label: '', color: 'black', icon: 'Shield' })
    setError('')
  }
  function remove() {
    const next = { ...designs }
    delete next[editing]
    next._links = Object.fromEntries(Object.entries(next._links || {}).filter(([, id]) => id !== editing))
    try { onSave(next); setEditing(null) }
    catch { setError(pick('Không thể xóa thẻ. Vui lòng thử lại.', 'Unable to delete this card. Please try again.')) }
  }
  function submit(event) {
    event.preventDefault()
    const label = draft.label.trim()
    if (!label) { setError(pick('Vui lòng nhập tên thẻ.', 'Please enter a card name.')); return }
    if (cardIds(designs).some(id => id !== editing && (designs[id]?.label || id).toLowerCase() === label.toLowerCase())) {
      setError(pick('Tên thẻ đã tồn tại.', 'A card with this name already exists.')); return
    }
    try {
      onSave({ ...designs, [editing]: { ...draft, label: draft.label.trim() || editing } })
      setEditing(null)
    } catch { setError(pick('Không thể lưu trên trình duyệt này. Vui lòng thử lại.', 'Unable to save in this browser. Please try again.')) }
  }
  return <section className={css.collection} aria-label={pick('Bộ sưu tập thẻ hạng', 'Membership card collection')}>
    <header><h3>{pick('Bộ sưu tập thẻ', 'Card collection')}</h3><Button type="button" variant="ghost" size="sm" onClick={create}><Plus size={14} aria-hidden="true" />{pick('Tạo thẻ', 'Create card')}</Button></header>
    <div className={css.cards}>{cardIds(designs).map(name => <div className={css.item} key={name}>
      <button className={css.cardButton} type="button" aria-label={pick(`Tùy chỉnh thẻ ${(CARD_NAMES.includes(name) ? name : designs[name]?.label || name)}`, `Customize ${CARD_NAMES.includes(name) ? name : designs[name]?.label || name} card`)} onClick={() => edit(name)}>
        <MembershipCard name={name} appearance={designs[name]} />
      </button>
      <div className={css.caption}><span>{designs[name]?.label || name}</span><button className={css.pencil} type="button" aria-label={pick(`Chỉnh sửa thẻ ${(CARD_NAMES.includes(name) ? name : designs[name]?.label || name)}`, `Edit ${CARD_NAMES.includes(name) ? name : designs[name]?.label || name} card`)} onClick={() => edit(name)}><Pencil size={14} aria-hidden="true" /></button></div>
    </div>)}</div>
    <Dialog open={Boolean(editing)} onOpenChange={open => { if (!open) setEditing(null) }}>
      <DialogContent className={css.editor}>
        <DialogTitle className={css.title}>{creating ? pick('Tạo thẻ mới', 'Create a card') : pick('Tùy chỉnh thẻ', 'Customize card')}</DialogTitle>
        <DialogDescription className={css.description}>{pick('Thiết kế được lưu trên trình duyệt này.', 'Designs are saved in this browser.')}</DialogDescription>
        <div className={css.preview} aria-live="polite"><MembershipCard name={creating ? 'Member' : editing} appearance={draft} /></div>
        <form onSubmit={submit} className={css.form}>
          <label className={css.nameField}>{pick('Tên hiển thị trên thẻ', 'Card display name')}<input value={draft.label} maxLength={32} required onChange={event => setDraft(current => ({ ...current, label: event.target.value }))} /></label>
          <fieldset className={css.palette}><legend>{pick('Màu thẻ', 'Card color')}</legend><div>{CARD_COLORS.map(color => <label key={color.id} className={css.swatch} style={{ '--swatch': color.start }} title={pick(...color.label)}>
            <input type="radio" name="card-color" aria-label={pick(...color.label)} value={color.id} checked={draft.color === color.id} onChange={() => setDraft(current => ({ ...current, color: color.id }))} />
            <span aria-hidden="true" />
          </label>)}</div></fieldset>
          <fieldset className={css.iconPicker}><legend>{pick('Biểu tượng', 'Icon')}</legend><div>{CARD_ICONS.map(name => {
            const Icon = CARD_ICON_COMPONENTS[name]
            return <button key={name} type="button" aria-label={name} title={name} aria-pressed={draft.icon === name} onClick={() => setDraft(current => ({ ...current, icon: name }))}><Icon size={20} strokeWidth={1.4} aria-hidden="true" /></button>
          })}</div></fieldset>
          {error && <p className={css.error} role="alert">{error}</p>}
          <div className={css.actions}>{!creating && !CARD_NAMES.includes(editing) ? <Button type="button" variant="ghost" size="sm" className={css.deleteButton} onClick={remove}><Trash2 size={14} aria-hidden="true" />{pick('Xóa thẻ', 'Delete card')}</Button> : <Button type="button" variant="ghost" size="sm" onClick={() => setDraft({ label: creating ? '' : editing, color: creating ? 'black' : '', icon: creating ? 'Shield' : '' })}><RotateCcw size={14} aria-hidden="true" />{pick('Mẫu mặc định', 'Reset design')}</Button>}<Button type="submit" size="sm"><Check size={15} aria-hidden="true" />{creating ? pick('Tạo thẻ', 'Create card') : pick('Lưu thiết kế', 'Save design')}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  </section>
}
