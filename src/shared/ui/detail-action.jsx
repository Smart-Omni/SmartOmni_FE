import { Eye } from 'lucide-react'
import { Button } from './button'
import css from './detail-action.module.css'

export function DetailAction({ label, onClick }) {
  return <Button type="button" variant="ghost" size="icon-sm" className={css.action} aria-label={label} title={label} onClick={onClick}><Eye size={17} strokeWidth={1.6} aria-hidden="true" /></Button>
}
