import { AlertCircle, Link2, LockKeyhole } from 'lucide-react'
import css from './workspace-state.module.css'

export function WorkspaceState({ kind = 'error', title, description, children, label }) {
  const Icon = kind === 'connection' ? Link2 : kind === 'upgrade' ? LockKeyhole : AlertCircle
  return <section className={css.state} data-workspace-state={kind} role={kind === 'error' ? 'alert' : 'region'} aria-label={label || title}>
    <Icon className={css.icon} size={28} strokeWidth={1.6} aria-hidden="true" />
    <h2>{title}</h2>
    {description && <p>{description}</p>}
    {children && <div className={css.actions}>{children}</div>}
  </section>
}
