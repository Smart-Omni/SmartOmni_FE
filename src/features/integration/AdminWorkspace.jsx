import { NavLink } from 'react-router-dom'
import { useI18n } from '@/shared/i18n'
import css from './AdminWorkspace.module.css'

export default function AdminWorkspace({ groups, path, children }) {
  const { t } = useI18n()
  const group = groups.find(([, , items]) => items.some(([url]) => url === path))
  if (!group) return children
  const [label, , items] = group
  return <section className={css.workspace}>
    <header className={css.header}><h1>{t(label)}</h1>
      <nav className={css.tabs} aria-label={t(label)}>{items.map(([url, key]) => <NavLink key={url} to={url}>{t(key)}</NavLink>)}</nav>
    </header>
    <div className={css.content}>{children}</div>
  </section>
}
